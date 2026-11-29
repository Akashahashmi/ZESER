import 'dotenv/config';
import crypto from 'node:crypto';
import express, { NextFunction, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { FunctionDeclaration, GoogleGenAI, Type } from '@google/genai';
import { AuthRequest, requireAuth } from './src/middleware/auth.ts';
import { isDatabaseConfigured } from './src/db/index.ts';
import { createOrderForUser, getOrdersForUser, OrderConflictError } from './src/db/users.ts';
import { getCanonicalMenuItemById } from './src/data/demoRestaurants.ts';
import { sanitizeExternalHttpUrl } from './src/utils/safeUrl.ts';
import type { CartItem } from './src/types/zeser.ts';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;

// Security headers (preserving iframe preview & Firebase Auth popup compatibility)
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), geolocation=(self), microphone=(self), payment=(), usb=()'
  );
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

function getAllowedOrigins(req: Request): Set<string> {
  const allowed = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  const forwardedHost = typeof req.headers['x-forwarded-host'] === 'string'
    ? req.headers['x-forwarded-host'].split(',')[0].trim()
    : req.get('host');
  const proto = typeof req.headers['x-forwarded-proto'] === 'string'
    ? req.headers['x-forwarded-proto'].split(',')[0].trim()
    : req.protocol || 'http';
  if (forwardedHost) {
    allowed.add(`${proto}://${forwardedHost}`);
    allowed.add(`https://${forwardedHost}`);
    allowed.add(`http://${forwardedHost}`);
  }
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }
  const extraOrigins = process.env.ALLOWED_ORIGINS?.split(',') || [];
  for (const rawOrigin of extraOrigins) {
    const trimmed = rawOrigin.trim();
    if (!trimmed) continue;
    try {
      allowed.add(new URL(trimmed).origin);
    } catch {
      // ignore invalid origin
    }
  }
  return allowed;
}

// Strict CORS allowlist & JSON Content-Type validation on /api/*
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin) {
    const allowedOrigins = getAllowedOrigins(req);
    if (!allowedOrigins.has(origin)) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '600');
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method === 'POST' && !req.is('application/json')) {
    res.status(415).json({ error: 'Content-Type must be application/json.' });
    return;
  }

  next();
});

// Route-scoped JSON payload limits (6 MB only for audio transcription, 256 KB everywhere else)
const defaultJsonParser = express.json({ limit: '256kb' });
const audioJsonParser = express.json({ limit: '6mb' });
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/speech/transcribe') {
    audioJsonParser(req, res, next);
  } else {
    defaultJsonParser(req, res, next);
  }
});

// Bounded sliding-window rate limiter
function createRateLimiter(options: {
  max: number;
  windowMs: number;
  keyPrefix: string;
}) {
  const hits = new Map<string, number[]>();
  const MAX_TRACKED_KEYS = 2000;

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const identity = (req as AuthRequest).user?.uid || req.ip || 'unknown';
    const key = `${options.keyPrefix}:${identity}`;

    const existing = hits.get(key) || [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= options.max) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
      });
      return;
    }

    recent.push(now);
    if (!hits.has(key) && hits.size >= MAX_TRACKED_KEYS) {
      const oldestKey = hits.keys().next().value;
      if (oldestKey) hits.delete(oldestKey);
    }
    hits.set(key, recent);
    next();
  };
}

const placesRateLimiter = createRateLimiter({ max: 30, windowMs: 60_000, keyPrefix: 'places' });
const assistantRateLimiter = createRateLimiter({ max: 40, windowMs: 60_000, keyPrefix: 'assistant' });
const ttsRateLimiter = createRateLimiter({ max: 45, windowMs: 60_000, keyPrefix: 'tts' });
const transcribeRateLimiter = createRateLimiter({ max: 15, windowMs: 60_000, keyPrefix: 'transcribe' });
const ordersRateLimiter = createRateLimiter({ max: 30, windowMs: 60_000, keyPrefix: 'orders' });

const OSM_USER_AGENT = 'ZESER-Voice-Assistant/1.0 (https://zeser.app; voice-first restaurant discovery)';

// Policy-compliant bounded in-memory caches
interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const overpassCache = new Map<string, CacheEntry<unknown>>();
const nominatimCache = new Map<string, { lat: number; lng: number; label: string }>();
let lastNominatimCallMs = 0;

function setBoundedCache<K, V>(cache: Map<K, V>, key: K, value: V, maxEntries = 300) {
  if (!cache.has(key) && cache.size >= maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, value);
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

const CITY_LOOKUP: Array<{ keywords: string[]; lat: number; lng: number; label: string }> = [
  { keywords: ['indiranagar', 'bengaluru', 'bangalore', 'koramangala', 'jayanagar'], lat: 12.9716, lng: 77.6412, label: 'Indiranagar, Bengaluru' },
  { keywords: ['mumbai', 'bandra', 'andheri', 'colaba', 'powai'], lat: 19.0596, lng: 72.8295, label: 'Bandra West, Mumbai' },
  { keywords: ['delhi', 'new delhi', 'connaught', 'hauz khas', 'saket'], lat: 28.6315, lng: 77.2167, label: 'Connaught Place, New Delhi' },
  { keywords: ['hyderabad', 'jubilee', 'banjara', 'charminar', 'gachibowli'], lat: 17.4326, lng: 78.4071, label: 'Jubilee Hills, Hyderabad' },
  { keywords: ['chennai', 't. nagar', 't nagar', 'mylapore', 'adyar'], lat: 13.0418, lng: 80.2341, label: 'T. Nagar, Chennai' },
  { keywords: ['pune', 'koregaon', 'kothrud', 'baner'], lat: 18.5362, lng: 73.894, label: 'Koregaon Park, Pune' },
  { keywords: ['kolkata', 'park street', 'salt lake'], lat: 22.5535, lng: 88.3532, label: 'Park Street, Kolkata' },
];

const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const TTS_VOICE_NAME = 'Charon';

// Free-plan ElevenLabs premade default voice (Adam: pNInz6obpgDQGcFmaJgB) & model (eleven_flash_v2_5)
const ELEVENLABS_DEFAULT_VOICE_ID = 'pNInz6obpgDQGcFmaJgB';
const ELEVENLABS_DEFAULT_MODEL_ID = 'eleven_flash_v2_5';

function getElevenLabsConfig() {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim() || '';
  const rawVoiceId = process.env.ELEVENLABS_VOICE_ID?.trim() || '';
  const rawModelId = process.env.ELEVENLABS_MODEL_ID?.trim() || '';

  const voiceId = /^[A-Za-z0-9]{10,40}$/.test(rawVoiceId)
    ? rawVoiceId
    : ELEVENLABS_DEFAULT_VOICE_ID;
  const modelId = /^[A-Za-z0-9_]{4,40}$/.test(rawModelId)
    ? rawModelId
    : ELEVENLABS_DEFAULT_MODEL_ID;

  return {
    apiKey,
    hasApiKey: apiKey.length > 0,
    voiceId,
    modelId,
  };
}

interface CachedTtsAudio {
  audioBase64: string;
  mimeType: string;
  voice: string;
  model: string;
}

const ttsAudioCache = new Map<string, CachedTtsAudio>();

function setCachedTtsAudio(key: string, value: CachedTtsAudio) {
  if (ttsAudioCache.size >= 30) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey) ttsAudioCache.delete(oldestKey);
  }
  ttsAudioCache.set(key, value);
}

// Container & platform health check (no secrets or blocking external calls)
app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    service: 'zeser',
    uptimeSeconds: Math.round(process.uptime()),
    databaseConfigured: isDatabaseConfigured(),
  });
});

// Non-secret runtime configuration check
app.get('/api/config', (_req: Request, res: Response) => {
  const eleven = getElevenLabsConfig();
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  res.json({
    hasGeminiKey,
    hasElevenLabsKey: eleven.hasApiKey,
    elevenLabsModel: eleven.modelId,
    elevenLabsVoiceId: eleven.voiceId,
    discoveryProvider: 'OpenStreetMap Overpass API',
    geocodingProvider: 'OpenStreetMap Nominatim (rate-limited & cached)',
    ttsProvider: eleven.hasApiKey ? 'elevenlabs' : hasGeminiKey ? 'gemini_tts' : 'browser_speech',
    ttsModel: eleven.hasApiKey ? eleven.modelId : TTS_MODEL,
    ttsVoice: eleven.hasApiKey ? 'Adam (ElevenLabs Premade)' : hasGeminiKey ? TTS_VOICE_NAME : 'Browser SpeechSynthesis',
  });
});

// Policy-compliant OpenStreetMap Nominatim geocoding (explicit submit only, >= 1.1s throttle, permanent cache, custom User-Agent)
app.post('/api/places/geocode', placesRateLimiter, async (req: Request, res: Response) => {
  const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
  if (!address || address.length > 200) {
    res.status(400).json({ error: 'Please enter a valid locality, landmark, or city.' });
    return;
  }

  const cacheKey = address.toLowerCase();
  const cached = nominatimCache.get(cacheKey);
  if (cached) {
    res.json({ source: 'nominatim_cache', ...cached });
    return;
  }

  // Check instant Indian city lookup first if exact preset match
  const presetMatch = CITY_LOOKUP.find((entry) => entry.label.toLowerCase() === cacheKey);
  if (presetMatch) {
    res.json({
      source: 'preset_india',
      lat: presetMatch.lat,
      lng: presetMatch.lng,
      label: presetMatch.label,
    });
    return;
  }

  // Enforce Nominatim Usage Policy: maximum 1 request per second across entire application
  const now = Date.now();
  const elapsed = now - lastNominatimCallMs;
  if (elapsed < 1100) {
    await new Promise((resolve) => setTimeout(resolve, 1100 - elapsed));
  }
  lastNominatimCallMs = Date.now();

  try {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', address);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', '1');
    url.searchParams.set('countrycodes', 'in');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const response = await fetch(url.toString(), {
      headers: {
        'User-Agent': OSM_USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (response.status === 429) {
      throw new Error('Nominatim rate limit reached (429)');
    }

    if (response.ok) {
      const data = (await response.json()) as Array<{
        lat?: string;
        lon?: string;
        display_name?: string;
      }>;
      const first = data[0];
      if (first?.lat && first?.lon) {
        const result = {
          lat: Number(first.lat),
          lng: Number(first.lon),
          label: first.display_name ? first.display_name.split(',').slice(0, 3).join(', ') : address,
        };
        setBoundedCache(nominatimCache, cacheKey, result, 300);
        res.json({ source: 'nominatim', ...result });
        return;
      }
    }
  } catch (err) {
    console.error('Nominatim lookup fallback:', err);
  }

  // Honest fallback for Indian localities if Nominatim failed or returned no match
  const lower = address.toLowerCase();
  const matched = CITY_LOOKUP.find((entry) => entry.keywords.some((k) => lower.includes(k)));
  if (matched) {
    res.json({
      source: 'demo_locality',
      lat: matched.lat,
      lng: matched.lng,
      label: `${address} (${matched.label} Demo Coordinates)`,
      notice: 'Nominatim could not resolve that exact string; using sample coordinates for this Indian city.',
    });
    return;
  }

  res.status(404).json({
    error: `Could not locate "${address}" in India via OpenStreetMap. Try including the city name (e.g. "Indiranagar, Bengaluru").`,
  });
});

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const OVERPASS_ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

async function queryOverpassWithCache(lat: number, lng: number): Promise<{ elements: OverpassElement[]; cached: boolean }> {
  // Round coordinates to ~500m grid so nearby repeated voice queries hit cache
  const gridKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const cached = overpassCache.get(gridKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { elements: cached.value as OverpassElement[], cached: true };
  }

  // Fast indexed node query (returns lat/lon + tags directly without slow way-geometry scans)
  const ql = `[out:json][timeout:12];(node["amenity"="restaurant"](around:2500,${lat},${lng});node["amenity"="fast_food"](around:2500,${lat},${lng}););out body 50;`;

  let lastError: Error | null = null;
  for (let i = 0; i < OVERPASS_ENDPOINTS.length; i++) {
    const endpoint = OVERPASS_ENDPOINTS[i];
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), i === 0 ? 15000 : 10000);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': OSM_USER_AGENT,
        },
        body: 'data=' + encodeURIComponent(ql),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (response.status === 429) {
        lastError = new Error('Overpass API rate limit (429)');
        continue;
      }
      if (!response.ok) {
        lastError = new Error(`Overpass HTTP ${response.status}`);
        continue;
      }

      const json = (await response.json()) as { elements?: OverpassElement[] };
      const elements = Array.isArray(json.elements) ? json.elements : [];
      setBoundedCache(overpassCache, gridKey, {
        expiresAt: Date.now() + 10 * 60 * 1000,
        value: elements,
      }, 300);
      return { elements, cached: false };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Overpass fetch failed');
    }
  }

  throw lastError || new Error('All Overpass API endpoints failed');
}

function formatOsmCuisine(raw?: string): string {
  if (!raw) return 'Restaurant (OpenStreetMap)';
  return raw
    .split(';')
    .map((part) => part.trim().replace(/_/g, ' '))
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .slice(0, 3)
    .join(' · ');
}

function formatOsmAddress(tags: Record<string, string>): string {
  const parts = [
    tags['addr:housename'],
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'] || tags['addr:neighbourhood'],
    tags['addr:city'],
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Address not tagged in OpenStreetMap';
}

// OpenStreetMap Overpass API Restaurant Discovery (Free & Open Data, Zero Invented Fields)
app.post('/api/places/search', placesRateLimiter, async (req: Request, res: Response) => {
  const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 160) : '';
  const query: string = rawQuery;
  const rawLat = typeof req.body?.lat === 'number' && Number.isFinite(req.body.lat) ? req.body.lat : 12.9716;
  const rawLng = typeof req.body?.lng === 'number' && Number.isFinite(req.body.lng) ? req.body.lng : 77.6412;
  if (rawLat < -90 || rawLat > 90 || rawLng < -180 || rawLng > 180) {
    res.status(400).json({ error: 'Invalid geographic coordinates provided.' });
    return;
  }
  const lat = rawLat;
  const lng = rawLng;
  const vegetarianOnly = Boolean(req.body?.vegetarianOnly);
  const openNowOnly = Boolean(req.body?.openNow);

  try {
    const { elements, cached } = await queryOverpassWithCache(lat, lng);
    const queryLower = query.toLowerCase();
    const stopWords = new Set(['food', 'indian', 'restaurant', 'restaurants', 'places', 'near', 'me', 'find', 'good', 'show', 'nearby']);
    const queryTokens: string[] = queryLower
      .split(/\s+/)
      .map((w: string) => w.replace(/[^a-z0-9]/g, ''))
      .filter((w: string) => w.length > 2 && !stopWords.has(w));

    const candidates = elements
      .filter((el) => el.tags && el.tags.name && (typeof el.lat === 'number' || el.center))
      .map((el) => {
        const tags = el.tags!;
        const pLat = typeof el.lat === 'number' ? el.lat : el.center!.lat;
        const pLng = typeof el.lon === 'number' ? el.lon : el.center!.lon;
        const distanceKm = haversineKm(lat, lng, pLat, pLng);

        const name = tags.name;
        const cuisineRaw = tags.cuisine || '';
        const cuisineFormatted = formatOsmCuisine(cuisineRaw);
        const dietVeg = tags['diet:vegetarian'];
        const isVegTagged = dietVeg === 'yes' || dietVeg === 'only';
        const openingHoursRaw = tags.opening_hours;

        const searchable = `${name} ${cuisineRaw} ${tags.amenity || ''} ${tags.description || ''}`.toLowerCase();
        const tokenHits = queryTokens.filter((tok: string) => searchable.includes(tok));

        // Scoring strictly based on measurable distance & authentic OSM tags (never invented ratings!)
        let score = Math.max(0, 6 - distanceKm) * 2.0;
        score += tokenHits.length * 8.0;
        if (vegetarianOnly && isVegTagged) score += 6.0;
        if (tags.amenity === 'restaurant') score += 1.0;
        if (openingHoursRaw) score += 0.5;

        const criteria: string[] = [`${distanceKm} km away`];
        if (tokenHits.length > 0) criteria.push(`matches "${tokenHits.join(', ')}" in OSM tags`);
        if (isVegTagged) criteria.push('diet:vegetarian tagged');
        if (openingHoursRaw) criteria.push('hours listed');

        return {
          score,
          tokenHitsCount: tokenHits.length,
          isVegTagged,
          hasOpeningHours: Boolean(openingHoursRaw),
          place: {
            id: `osm-${el.type}-${el.id}`,
            placeId: `${el.type}/${el.id}`,
            name,
            cuisine: cuisineFormatted,
            address: formatOsmAddress(tags),
            lat: pLat,
            lng: pLng,
            distanceKm,
            openingHoursRaw,
            openingSummary: openingHoursRaw ? `Hours (OSM): ${openingHoursRaw}` : undefined,
            dietVegetarian: dietVeg,
            servesVegetarianFood: isVegTagged ? true : undefined,
            phone: tags.phone || tags['contact:phone'],
            website: sanitizeExternalHttpUrl(tags.website || tags['contact:website']),
            osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
            rankingCriterion: `Ranked by distance (${distanceKm} km)${
              tokenHits.length > 0 ? ' + OpenStreetMap tag match' : ''
            }. Ratings & live prices are not available in OpenStreetMap.`,
            matchReason: `OpenStreetMap result: ${criteria.join(' · ')}.`,
            source: 'openstreetmap' as const,
            menuSource: 'demo' as const,
          },
        };
      })
      .filter((entry) => {
        if (vegetarianOnly && entry.place.dietVegetarian === 'no') return false;
        if (openNowOnly && !entry.hasOpeningHours) return false;
        return true;
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((entry) => entry.place);

    if (candidates.length === 0) {
      res.json({
        source: 'demo',
        cached,
        notice:
          'OpenStreetMap Overpass returned no named restaurants within 2.5 km of these coordinates. Showing clearly labelled Sample Demo Restaurants.',
        places: [],
      });
      return;
    }

    res.json({
      source: 'openstreetmap',
      cached,
      attribution: '© OpenStreetMap contributors (ODbL)',
      places: candidates,
    });
  } catch (err) {
    console.error('Overpass search error:', err);
    res.json({
      source: 'demo',
      notice:
        'OpenStreetMap Overpass API timed out or reached community rate limits. Showing clearly labelled Sample Demo Restaurants.',
      places: [],
    });
  }
});

// Validated Gemini Tool Declarations (11 real application actions)
const ZESER_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'searchRestaurants',
    description: 'Search nearby restaurants using OpenStreetMap Overpass API or filter current restaurant list.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Dish or cuisine query such as biryani, dosa, thali, or cafe' },
        vegetarianOnly: { type: Type.BOOLEAN, description: 'True if user wants vegetarian food' },
        affordableOnly: { type: Type.BOOLEAN, description: 'True if user asks for budget or affordable options' },
        openNowOnly: { type: Type.BOOLEAN, description: 'True if user asks for places open now or with hours' },
      },
      required: ['query'],
    },
  },
  {
    name: 'compareRestaurants',
    description: 'Compare two or more visible restaurants using available distance and verified tags without inventing missing data.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        restaurantIndices: {
          type: Type.ARRAY,
          items: { type: Type.INTEGER },
          description: '1-based indices like [1, 2] if user specifies which ones to compare',
        },
      },
    },
  },
  {
    name: 'openRestaurant',
    description: 'Open/select a specific restaurant by name or ordinal position (e.g. "the second one" -> index 2).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        restaurantRef: { type: Type.STRING, description: 'Restaurant name or ordinal text' },
        restaurantIndex: { type: Type.INTEGER, description: '1-based index (1 for first, 2 for second, etc.)' },
      },
    },
  },
  {
    name: 'showMenu',
    description: 'Display or filter the menu for a restaurant, optionally narrowing by dish category or search keyword.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        restaurantRef: { type: Type.STRING },
        restaurantIndex: { type: Type.INTEGER },
        category: { type: Type.STRING, description: 'Optional category or dish keyword to filter menu' },
      },
    },
  },
  {
    name: 'addToCart',
    description: 'Add a dish or beverage to the cart with a specified quantity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        itemQuery: { type: Type.STRING, description: 'Dish or drink name, or "last_referenced" if user says "two of those"' },
        quantity: { type: Type.INTEGER, description: 'Number of units to add, defaults to 1' },
        restaurantRef: { type: Type.STRING, description: 'Optional restaurant name or index if specified' },
      },
      required: ['itemQuery'],
    },
  },
  {
    name: 'removeFromCart',
    description: 'Remove an item or beverage from the cart.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        itemQuery: { type: Type.STRING, description: 'Dish or drink name to remove, e.g. Coke, drink, biryani' },
      },
      required: ['itemQuery'],
    },
  },
  {
    name: 'updateCart',
    description: 'Update the quantity of an existing cart item or clear the cart when quantity is 0.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        itemQuery: { type: Type.STRING },
        quantity: { type: Type.INTEGER, description: 'New target quantity (0 removes the item)' },
      },
      required: ['quantity'],
    },
  },
  {
    name: 'calculateTotal',
    description: 'Open cart and read back current subtotal, sample demo charges, and total.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        includeBreakdown: { type: Type.BOOLEAN },
      },
    },
  },
  {
    name: 'beginCheckout',
    description: 'Initiate checkout or booking ("Go to checkout", "Place the order", "Book this"). Opens the explicit order summary confirmation dialog.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fulfillmentMode: { type: Type.STRING, description: 'delivery or pickup' },
      },
    },
  },
  {
    name: 'submitOrder',
    description: 'Finalize the demo order ONLY when the user explicitly confirms inside an active confirmation step.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        confirmed: { type: Type.BOOLEAN, description: 'Must be true only after explicit user confirmation' },
      },
      required: ['confirmed'],
    },
  },
  {
    name: 'getOrderStatus',
    description: 'Check the status of the current cart or most recently confirmed demo order.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        includeDetails: { type: Type.BOOLEAN },
      },
    },
  },
  {
    name: 'navigateSection',
    description: 'Navigate to a section of the website (top, discover, how-it-works, about, cart, or back to discovery list).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        section: { type: Type.STRING, description: 'One of: top, discover, how-it-works, about, cart, back' },
      },
      required: ['section'],
    },
  },
];

function extractOrdinalIndex(text: string): number | undefined {
  const lower = text.toLowerCase();
  if (/\b(first|1st|one)\b/.test(lower) && /\b(one|option|place|restaurant)\b/.test(lower)) return 1;
  if (/\b(second|2nd)\b/.test(lower)) return 2;
  if (/\b(third|3rd)\b/.test(lower)) return 3;
  if (/\b(fourth|4th)\b/.test(lower)) return 4;
  if (/\b(fifth|5th)\b/.test(lower)) return 5;
  return undefined;
}

// Local deterministic NLU fallback when Gemini quota is exhausted or unconfigured
function fallbackUnderstand(
  message: string,
  restaurants: Array<{ id: string; name: string; cuisine: string; distanceKm?: number; openingSummary?: string; source?: string }>,
  cart: Array<{ name: string; quantity: number; priceInr: number }>,
  contextMeta: { isConfirmOpen?: boolean; lastItemName?: string; lastOrderRef?: string }
) {
  const lower = message.toLowerCase().trim();
  const ordinal = extractOrdinalIndex(lower);

  if (/\b(order status|my order|status of|track)\b/.test(lower)) {
    return {
      replyText: contextMeta.lastOrderRef
        ? `Your demo order reference ${contextMeta.lastOrderRef} is recorded locally. Live partner dispatch is not connected.`
        : cart.length > 0
        ? `You have ${cart.reduce((s, c) => s + c.quantity, 0)} item(s) in your cart awaiting checkout confirmation.`
        : 'You have no active or confirmed orders right now.',
      actions: [{ type: 'getOrderStatus' }],
      source: 'fallback' as const,
    };
  }

  if (contextMeta.isConfirmOpen && /\b(cancel|no|go back|stop|never mind)\b/.test(lower)) {
    return {
      replyText: 'Returning to your cart without placing the order.',
      actions: [{ type: 'submitOrder', confirmed: false }],
      source: 'fallback' as const,
    };
  }

  if (contextMeta.isConfirmOpen && /\b(confirm|yes|proceed|go ahead)\b/.test(lower)) {
    return {
      replyText: 'Recording your confirmed demo order summary now.',
      actions: [{ type: 'submitOrder', confirmed: true }],
      source: 'fallback' as const,
    };
  }

  if (/\b(checkout|place.*order|book this|book it|confirm.*order)\b/.test(lower)) {
    return {
      replyText:
        cart.length > 0
          ? 'Opening your complete order summary. Please review the items and fees before confirming.'
          : 'Your cart is empty. Add items from a restaurant menu before checking out.',
      actions: [
        cart.length > 0
          ? { type: 'beginCheckout' }
          : { type: 'clarify', clarifyingQuestion: 'Which dish or restaurant would you like to start with?' },
      ],
      source: 'fallback' as const,
    };
  }

  if (/\b(how it works|about|top|go back|back to restaurants|open cart|show cart)\b/.test(lower)) {
    const section = lower.includes('how it works')
      ? 'how-it-works'
      : lower.includes('about')
      ? 'about'
      : lower.includes('cart')
      ? 'cart'
      : lower.includes('back')
      ? 'back'
      : 'top';
    return {
      replyText:
        section === 'back'
          ? 'Returning to the restaurant discovery list.'
          : `Navigating to ${section.replace(/-/g, ' ')}.`,
      actions: [{ type: 'navigateSection', section }],
      source: 'fallback' as const,
    };
  }

  if (/\b(total|how much|bill|summary)\b/.test(lower)) {
    const subtotal = cart.reduce((acc, item) => acc + item.priceInr * item.quantity, 0);
    return {
      replyText:
        cart.length > 0
          ? `Your item subtotal is ₹${subtotal}. Opening your cart to show demo delivery, GST, and final total.`
          : 'Your cart is currently empty (₹0).',
      actions: [{ type: 'calculateTotal' }],
      source: 'fallback' as const,
    };
  }

  if (/\b(clear|empty)\b/.test(lower) && lower.includes('cart')) {
    return {
      replyText: 'Opening your cart so you can confirm clearing all items.',
      actions: [{ type: 'updateCart', quantity: 0, itemQuery: '__all__' }],
      source: 'fallback' as const,
    };
  }

  if (/\b(remove|delete)\b/.test(lower)) {
    const itemQuery = lower.replace(/\b(remove|delete|the|from my cart|from cart|please)\b/g, ' ').replace(/\s+/g, ' ').trim();
    return {
      replyText: itemQuery ? `Removing ${itemQuery} from your cart.` : 'Which item would you like to remove?',
      actions: [itemQuery ? { type: 'removeFromCart', itemQuery } : { type: 'clarify', clarifyingQuestion: 'Which item should I remove?' }],
      source: 'fallback' as const,
    };
  }

  if (/\b(change|update|set)\b/.test(lower) && /\b(quantity|qty|to)\b/.test(lower)) {
    const numMatch = lower.match(/\b(\d+|one|two|three|four|five|zero)\b/);
    const wordToNum: Record<string, number> = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5 };
    const qty = numMatch ? (wordToNum[numMatch[1]] ?? Number(numMatch[1])) : 1;
    return {
      replyText: `Updating item quantity to ${qty}.`,
      actions: [{ type: 'updateCart', quantity: qty }],
      source: 'fallback' as const,
    };
  }

  if (/\b(add|order|get me)\b/.test(lower)) {
    const wordToNum: Record<string, number> = { one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5 };
    const isPronoun = /\b(those|that|them|it)\b/.test(lower);
    if (isPronoun && contextMeta.lastItemName) {
      const match = lower.match(/\b(one|two|three|four|five|\d+)\b/);
      const quantity = match ? wordToNum[match[1]] || Number(match[1]) || 1 : 1;
      return {
        replyText: `Adding ${quantity} × ${contextMeta.lastItemName} to your cart.`,
        actions: [{ type: 'addToCart', itemQuery: contextMeta.lastItemName, quantity }],
        source: 'fallback' as const,
      };
    }

    const body = lower
      .replace(/\b(add|order|get me|please|to my cart|to cart)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const segments = body
      .split(/\s*(?:,|\band\b|\+)\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);

    const actions = (segments.length > 0 ? segments : [contextMeta.lastItemName || 'biryani']).map((seg) => {
      const qtyMatch = seg.match(/\b(one|two|three|four|five|a|an|\d+)\b/);
      const quantity = qtyMatch ? wordToNum[qtyMatch[1]] || Number(qtyMatch[1]) || 1 : 1;
      const itemQuery = seg
        .replace(/\b(one|two|three|four|five|a|an|of|\d+)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() || contextMeta.lastItemName || 'biryani';
      return { type: 'addToCart', itemQuery, quantity };
    });

    return {
      replyText: `Adding ${actions.map((a) => `${a.quantity} × ${a.itemQuery}`).join(' and ')} to your cart.`,
      actions,
      source: 'fallback' as const,
    };
  }

  if (ordinal && !lower.includes('compare')) {
    return {
      replyText: `Opening option #${ordinal}.`,
      actions: [{ type: 'openRestaurant', restaurantIndex: ordinal }],
      source: 'fallback' as const,
    };
  }

  if (lower.includes('menu')) {
    return {
      replyText: 'Opening the menu.',
      actions: [{ type: 'showMenu' }],
      source: 'fallback' as const,
    };
  }

  if (lower.includes('compare')) {
    const topTwo = restaurants.slice(0, 2);
    if (topTwo.length < 2) {
      return {
        replyText: 'Discover at least two restaurants first so I can compare them.',
        actions: [{ type: 'clarify' }],
        source: 'fallback' as const,
      };
    }
    const [a, b] = topTwo;
    return {
      replyText: `Comparing ${a.name} (${a.distanceKm ? `${a.distanceKm} km` : 'distance N/A'}, ${a.cuisine}) with ${b.name} (${b.distanceKm ? `${b.distanceKm} km` : 'distance N/A'}, ${b.cuisine}). Ratings are not included in OpenStreetMap data.`,
      actions: [{ type: 'compareRestaurants' }],
      source: 'fallback' as const,
    };
  }

  return {
    replyText: `Searching OpenStreetMap restaurants for "${message}".`,
    actions: [
      {
        type: 'searchRestaurants',
        query: message,
        vegetarianOnly: lower.includes('veg'),
        affordableOnly: lower.includes('affordable') || lower.includes('cheap') || lower.includes('budget'),
        openNowOnly: lower.includes('open'),
      },
    ],
    source: 'fallback' as const,
  };
}

const ALLOWED_ASSISTANT_TOOLS = new Set([
  'searchRestaurants',
  'compareRestaurants',
  'openRestaurant',
  'showMenu',
  'addToCart',
  'removeFromCart',
  'updateCart',
  'calculateTotal',
  'beginCheckout',
  'submitOrder',
  'getOrderStatus',
  'navigateSection',
]);

const ALLOWED_NAV_SECTIONS = new Set([
  'top',
  'discover',
  'how-it-works',
  'about',
  'cart',
  'back',
]);

function sanitizeAssistantAction(
  name: string | undefined,
  rawArgs: Record<string, unknown> | undefined,
  isConfirmOpen: boolean
): Record<string, unknown> | null {
  if (!name || !ALLOWED_ASSISTANT_TOOLS.has(name)) return null;
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};

  switch (name) {
    case 'searchRestaurants':
      return {
        type: name,
        query: typeof args.query === 'string' ? args.query.trim().slice(0, 120) : '',
        vegetarianOnly: Boolean(args.vegetarianOnly),
        affordableOnly: Boolean(args.affordableOnly),
        openNowOnly: Boolean(args.openNowOnly),
      };
    case 'compareRestaurants': {
      const indices = Array.isArray(args.restaurantIndices)
        ? args.restaurantIndices
            .map((v) => Number(v))
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= 10)
            .slice(0, 5)
        : undefined;
      return {
        type: name,
        ...(indices && indices.length > 0 ? { restaurantIndices: indices } : {}),
      };
    }
    case 'openRestaurant': {
      const idx = Number(args.restaurantIndex);
      return {
        type: name,
        ...(typeof args.restaurantRef === 'string' && args.restaurantRef.trim()
          ? { restaurantRef: args.restaurantRef.trim().slice(0, 100) }
          : {}),
        ...(Number.isInteger(idx) && idx >= 1 && idx <= 10 ? { restaurantIndex: idx } : {}),
      };
    }
    case 'showMenu': {
      const idx = Number(args.restaurantIndex);
      return {
        type: name,
        ...(typeof args.restaurantRef === 'string' && args.restaurantRef.trim()
          ? { restaurantRef: args.restaurantRef.trim().slice(0, 100) }
          : {}),
        ...(Number.isInteger(idx) && idx >= 1 && idx <= 10 ? { restaurantIndex: idx } : {}),
        ...(typeof args.category === 'string' && args.category.trim()
          ? { category: args.category.trim().slice(0, 60) }
          : {}),
      };
    }
    case 'addToCart': {
      const rawQty = Number(args.quantity);
      const quantity = Number.isInteger(rawQty) ? Math.min(50, Math.max(1, rawQty)) : 1;
      const itemQuery = typeof args.itemQuery === 'string' ? args.itemQuery.trim().slice(0, 100) : '';
      if (!itemQuery) return null;
      return {
        type: name,
        itemQuery,
        quantity,
        ...(typeof args.restaurantRef === 'string' && args.restaurantRef.trim()
          ? { restaurantRef: args.restaurantRef.trim().slice(0, 100) }
          : {}),
      };
    }
    case 'removeFromCart': {
      const itemQuery = typeof args.itemQuery === 'string' ? args.itemQuery.trim().slice(0, 100) : '';
      if (!itemQuery) return null;
      return { type: name, itemQuery };
    }
    case 'updateCart': {
      const rawQty = Number(args.quantity);
      const quantity = Number.isInteger(rawQty) ? Math.min(50, Math.max(0, rawQty)) : 1;
      return {
        type: name,
        quantity,
        ...(typeof args.itemQuery === 'string' && args.itemQuery.trim()
          ? { itemQuery: args.itemQuery.trim().slice(0, 100) }
          : {}),
      };
    }
    case 'calculateTotal':
      return { type: name, includeBreakdown: Boolean(args.includeBreakdown) };
    case 'beginCheckout':
      return {
        type: name,
        ...(args.fulfillmentMode === 'pickup' || args.fulfillmentMode === 'delivery'
          ? { fulfillmentMode: args.fulfillmentMode }
          : {}),
      };
    case 'submitOrder':
      // Enforce confirmation dialog gate: never bypass explicit user confirmation
      if (!isConfirmOpen) {
        return { type: 'beginCheckout' };
      }
      return { type: name, confirmed: args.confirmed === true };
    case 'getOrderStatus':
      return { type: name, includeDetails: Boolean(args.includeDetails) };
    case 'navigateSection': {
      const section = typeof args.section === 'string' ? args.section.trim() : '';
      if (!ALLOWED_NAV_SECTIONS.has(section)) return null;
      return { type: name, section };
    }
    default:
      return null;
  }
}

// Gemini Free-Tier Function Calling Endpoint
app.post('/api/assistant/understand', assistantRateLimiter, async (req: Request, res: Response) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!message) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }
  if (message.length > 600) {
    res.status(400).json({ error: 'Message must be 600 characters or fewer.' });
    return;
  }

  const rawLocation = req.body?.location as { label?: unknown } | undefined;
  const locationLabel =
    typeof rawLocation?.label === 'string' ? rawLocation.label.trim().slice(0, 120) : 'Not set yet';

  const rawRestaurants: unknown[] = Array.isArray(req.body?.restaurants)
    ? (req.body.restaurants as unknown[]).slice(0, 8)
    : [];
  const restaurants = rawRestaurants
    .filter((r: unknown): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    .map((r: Record<string, unknown>) => ({
      id: typeof r.id === 'string' ? r.id.slice(0, 80) : '',
      name: typeof r.name === 'string' ? r.name.slice(0, 120) : '',
      cuisine: typeof r.cuisine === 'string' ? r.cuisine.slice(0, 120) : '',
      distanceKm: typeof r.distanceKm === 'number' && Number.isFinite(r.distanceKm) ? r.distanceKm : undefined,
      openingHoursRaw: typeof r.openingHoursRaw === 'string' ? r.openingHoursRaw.slice(0, 120) : undefined,
      dietVegetarian: typeof r.dietVegetarian === 'string' ? r.dietVegetarian.slice(0, 20) : undefined,
      source: typeof r.source === 'string' ? r.source.slice(0, 40) : undefined,
    }));

  const rawCart: unknown[] = Array.isArray(req.body?.cart)
    ? (req.body.cart as unknown[]).slice(0, 20)
    : [];
  const cart = rawCart
    .filter((c: unknown): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c: Record<string, unknown>) => ({
      name: typeof c.name === 'string' ? c.name.slice(0, 100) : '',
      quantity:
        typeof c.quantity === 'number' && Number.isFinite(c.quantity)
          ? Math.min(50, Math.max(1, Math.round(c.quantity)))
          : 1,
      priceInr:
        typeof c.priceInr === 'number' && Number.isFinite(c.priceInr)
          ? Math.max(0, Math.round(c.priceInr))
          : 0,
    }));

  const rawSelected = req.body?.selectedRestaurant as
    | { name?: unknown; cuisine?: unknown; menu?: unknown }
    | undefined;
  const rawMenu: unknown[] = rawSelected && Array.isArray(rawSelected.menu)
    ? (rawSelected.menu as unknown[]).slice(0, 30)
    : [];
  const selectedRestaurant =
    rawSelected && typeof rawSelected === 'object'
      ? {
          name: typeof rawSelected.name === 'string' ? rawSelected.name.slice(0, 120) : '',
          cuisine: typeof rawSelected.cuisine === 'string' ? rawSelected.cuisine.slice(0, 120) : '',
          menu: rawMenu
            .filter((m: unknown): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
            .map((m: Record<string, unknown>) => ({
              name: typeof m.name === 'string' ? m.name.slice(0, 100) : '',
              category: typeof m.category === 'string' ? m.category.slice(0, 60) : '',
              priceInr:
                typeof m.priceInr === 'number' && Number.isFinite(m.priceInr)
                  ? Math.max(0, Math.round(m.priceInr))
                  : 0,
              isVeg: Boolean(m.isVeg),
            })),
        }
      : undefined;

  const rawHistory: unknown[] = Array.isArray(req.body?.history)
    ? (req.body.history as unknown[]).slice(-8)
    : [];
  const history = rawHistory
    .filter((h: unknown): h is Record<string, unknown> => Boolean(h && typeof h === 'object'))
    .map((h: Record<string, unknown>) => ({
      role: h.role === 'user' ? 'user' : 'assistant',
      text: typeof h.text === 'string' ? h.text.slice(0, 400) : '',
    }));

  const rawContextMeta = (req.body?.contextMeta || {}) as Record<string, unknown>;
  const contextMeta = {
    isConfirmOpen: Boolean(rawContextMeta.isConfirmOpen),
    lastItemName:
      typeof rawContextMeta.lastItemName === 'string'
        ? rawContextMeta.lastItemName.slice(0, 100)
        : undefined,
    lastOrderRef:
      typeof rawContextMeta.lastOrderRef === 'string'
        ? rawContextMeta.lastOrderRef.slice(0, 64)
        : undefined,
  };

  const ai = getGeminiClient();
  if (!ai) {
    res.json({
      ...fallbackUnderstand(message, restaurants, cart, contextMeta),
      notice: 'GEMINI_API_KEY is not configured; using local command parser.',
    });
    return;
  }

  const contextSnapshot = JSON.stringify({
    locationLabel,
    rankedRestaurants: restaurants.slice(0, 5).map((r, idx) => ({
      index: idx + 1,
      id: r.id,
      name: r.name,
      cuisine: r.cuisine,
      distanceKm: r.distanceKm,
      openingHoursRaw: r.openingHoursRaw,
      dietVegetarian: r.dietVegetarian,
      source: r.source,
    })),
    selectedRestaurant: selectedRestaurant
      ? {
          name: selectedRestaurant.name,
          cuisine: selectedRestaurant.cuisine,
          menuItems: selectedRestaurant.menu,
        }
      : null,
    cartItems: cart,
    isOrderConfirmationModalOpen: contextMeta.isConfirmOpen,
    lastReferencedMenuItem: contextMeta.lastItemName || null,
    lastDemoOrderReference: contextMeta.lastOrderRef || null,
    recentConversation: history,
  });

  const systemInstruction = `You are ZESER (Zero-Frictional But Speech-Experience Restaurant System), a warm, calm, friendly Indian male restaurant concierge.
CRITICAL RULES:
1. Execute real application actions via the provided function tools whenever the user asks to search, compare, open a restaurant ("the second one" -> index 2), show or filter a menu, navigate sections, add/remove/update cart items ("add two of those" -> lastReferencedMenuItem), calculate totals, check order status, or begin checkout ("book this" / "place order" -> beginCheckout).
2. NEVER invent ratings, prices, opening hours, or delivery estimates. If data comes from OpenStreetMap without ratings or prices, state that clearly.
3. NEVER call submitOrder unless isOrderConfirmationModalOpen is true AND the user explicitly confirms. For "place the order" or "book this", always call beginCheckout first.
4. Keep replyText relaxed, conversational, and spoken-friendly (1-3 short sentences). NEVER include bracketed emotion tags, stage directions, XML tags, or markdown symbols (no [calm], <pause>, **, etc.) inside replyText.`;

  const candidateModels = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
  let lastErrorMsg = '';

  for (const model of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: `User said: "${message}"\n\nLive App State:\n${contextSnapshot}`,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: ZESER_FUNCTION_DECLARATIONS }],
        },
      });

      const calls = response.functionCalls || [];
      const actions = calls
        .map((fc) =>
          sanitizeAssistantAction(
            fc.name,
            fc.args as Record<string, unknown> | undefined,
            contextMeta.isConfirmOpen
          )
        )
        .filter((a): a is Record<string, unknown> => a !== null);

      let replyText = (response.text || '').replace(/\*\*/g, '').trim();
      if (!replyText && actions.length > 0) {
        const firstType = actions[0].type;
        if (firstType === 'beginCheckout') {
          replyText = 'Opening your order summary for final confirmation.';
        } else if (firstType === 'calculateTotal') {
          const subtotal = cart.reduce((s, c) => s + c.priceInr * c.quantity, 0);
          replyText = `Your current item subtotal is ₹${subtotal}. Opening your cart breakdown.`;
        } else {
          replyText = 'Done.';
        }
      }

      res.json({
        replyText: replyText || 'How can I help with your meal today?',
        actions,
        executedTools: actions.map((a) => String(a.type)),
        modelUsed: model,
        source: 'gemini',
      });
      return;
    } catch (err) {
      lastErrorMsg = err instanceof Error ? err.message : 'Gemini call failed';
      console.warn(`Gemini model ${model} failed:`, lastErrorMsg.slice(0, 140));
    }
  }

  let cleanNotice = 'Gemini API is currently unavailable. Using local command parsing.';
  if (lastErrorMsg.includes('RESOURCE_EXHAUSTED') || lastErrorMsg.includes('429')) {
    cleanNotice =
      'Gemini free-tier quota limit reached (429). Using local command parsing until quota resets or a billing-enabled key is selected.';
  } else if (lastErrorMsg.includes('PERMISSION_DENIED') || lastErrorMsg.includes('API_KEY_INVALID')) {
    cleanNotice = 'Gemini API key could not be verified. Using local command parsing.';
  }

  res.json({
    ...fallbackUnderstand(message, restaurants, cart, contextMeta),
    notice: cleanNotice,
  });
});

function sanitizeSpokenText(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[*_`#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function synthesizeWithElevenLabs(
  cleanText: string,
  tone: 'greeting' | 'helpful' | 'confirm'
): Promise<
  | { ok: true; data: CachedTtsAudio }
  | { ok: false; reason: string; code: string }
> {
  const { apiKey, hasApiKey, voiceId, modelId } = getElevenLabsConfig();
  if (!hasApiKey) {
    return {
      ok: false,
      reason: 'ELEVENLABS_API_KEY is not configured on the server.',
      code: 'ELEVENLABS_NOT_CONFIGURED',
    };
  }

  const cacheKey = `elevenlabs:${voiceId}:${modelId}:${tone}:${cleanText}`;
  const cached = ttsAudioCache.get(cacheKey);
  if (cached) {
    return { ok: true, data: cached };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const endpoint = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(
      voiceId
    )}?output_format=mp3_44100_128`;

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: cleanText,
        model_id: modelId,
        voice_settings: {
          stability: tone === 'confirm' ? 0.62 : 0.55,
          similarity_boost: 0.75,
        },
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!resp.ok) {
      let detail = '';
      try {
        const errJson = (await resp.json()) as {
          detail?: { status?: string; message?: string } | string;
          message?: string;
        };
        if (typeof errJson?.detail === 'string') {
          detail = errJson.detail;
        } else if (errJson?.detail && typeof errJson.detail === 'object') {
          detail = errJson.detail.message || errJson.detail.status || '';
        } else if (errJson?.message) {
          detail = errJson.message;
        }
      } catch {
        // ignore JSON parse failure on error body
      }

      if (resp.status === 401 || resp.status === 403) {
        return {
          ok: false,
          reason: 'ElevenLabs authentication failed. Verify ELEVENLABS_API_KEY in server secrets.',
          code: 'ELEVENLABS_AUTH_ERROR',
        };
      }
      if (resp.status === 402) {
        return {
          ok: false,
          reason:
            detail ||
            'ElevenLabs free plan does not permit this voice via API. Use a premade default voice ID (e.g. Adam).',
          code: 'ELEVENLABS_VOICE_RESTRICTED',
        };
      }
      if (resp.status === 429) {
        return {
          ok: false,
          reason: 'ElevenLabs free-plan character quota or rate limit reached.',
          code: 'ELEVENLABS_QUOTA_OR_RATE_LIMIT',
        };
      }
      return {
        ok: false,
        reason: `ElevenLabs returned HTTP ${resp.status}.`,
        code: 'ELEVENLABS_HTTP_ERROR',
      };
    }

    const arrayBuf = await resp.arrayBuffer();
    if (!arrayBuf || arrayBuf.byteLength === 0) {
      return {
        ok: false,
        reason: 'ElevenLabs returned an empty audio stream.',
        code: 'ELEVENLABS_EMPTY_AUDIO',
      };
    }

    const result: CachedTtsAudio = {
      audioBase64: Buffer.from(arrayBuf).toString('base64'),
      mimeType: resp.headers.get('content-type') || 'audio/mpeg',
      voice: voiceId === ELEVENLABS_DEFAULT_VOICE_ID ? 'Adam (ElevenLabs Premade)' : 'ElevenLabs Premade Voice',
      model: modelId,
    };
    setCachedTtsAudio(cacheKey, result);
    return { ok: true, data: result };
  } catch (err) {
    clearTimeout(timer);
    const msg = err instanceof Error && err.name === 'AbortError'
      ? 'ElevenLabs request timed out.'
      : 'Network error reaching ElevenLabs TTS.';
    return { ok: false, reason: msg, code: 'ELEVENLABS_NETWORK_ERROR' };
  }
}

async function synthesizeWithGeminiCharon(
  cleanText: string,
  tone: 'greeting' | 'helpful' | 'confirm'
): Promise<
  | { ok: true; data: CachedTtsAudio }
  | { ok: false; reason: string; code: string }
> {
  const cacheKey = `gemini:${TTS_VOICE_NAME}:${tone}:${cleanText}`;
  const cached = ttsAudioCache.get(cacheKey);
  if (cached) {
    return { ok: true, data: cached };
  }

  const ai = getGeminiClient();
  if (!ai) {
    return {
      ok: false,
      reason: 'GEMINI_API_KEY is not configured for Gemini Charon fallback.',
      code: 'GEMINI_NOT_CONFIGURED',
    };
  }

  const styleGuide =
    tone === 'greeting'
      ? 'Warm, calm, friendly, relaxed Indian English male restaurant concierge welcoming a guest naturally at medium pitch.'
      : tone === 'confirm'
      ? 'Calm, clear, reassuring male assistant confirming order details at steady conversational pacing.'
      : 'Warm, relaxed, helpful conversational male restaurant assistant with natural pacing and clear pronunciation.';

  try {
    const response = await ai.models.generateContent({
      model: TTS_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: cleanText,
              speechMetadata: {
                style: styleGuide,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: TTS_VOICE_NAME },
          },
        },
      },
    });

    const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    const base64Audio = inlineData?.data;
    if (!base64Audio) {
      return {
        ok: false,
        reason: 'Gemini Charon TTS returned an empty audio payload.',
        code: 'GEMINI_EMPTY_AUDIO',
      };
    }

    const result: CachedTtsAudio = {
      audioBase64: base64Audio,
      mimeType: inlineData?.mimeType || 'audio/wav',
      voice: TTS_VOICE_NAME,
      model: TTS_MODEL,
    };
    setCachedTtsAudio(cacheKey, result);
    return { ok: true, data: result };
  } catch (err) {
    const raw = err instanceof Error ? err.message : 'Gemini TTS synthesis failed';
    if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
      return {
        ok: false,
        reason: 'Gemini free-tier TTS quota reached.',
        code: 'GEMINI_QUOTA_EXCEEDED',
      };
    }
    if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
      return {
        ok: false,
        reason: 'Gemini API key permission error.',
        code: 'GEMINI_API_KEY_ERROR',
      };
    }
    console.warn('Gemini TTS error:', raw.slice(0, 120));
    return {
      ok: false,
      reason: 'Gemini Charon TTS is temporarily unavailable.',
      code: 'GEMINI_TTS_FAILED',
    };
  }
}

// Speech Synthesis Endpoint:
// Primary: ElevenLabs (Free-plan premade voice, single request, cached)
// Server fallback: Existing Gemini Charon TTS (note: Gnani is not present in this repository)
// Final fallback signal: Browser SpeechSynthesis
app.post('/api/speech/tts', ttsRateLimiter, async (req: Request, res: Response) => {
  const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
  const tone = req.body?.tone === 'greeting' || req.body?.tone === 'confirm' ? req.body.tone : 'helpful';
  const preferredProvider =
    req.body?.preferredProvider === 'gemini_tts' ? 'gemini_tts' : 'elevenlabs';
  const cleanText = sanitizeSpokenText(rawText).slice(0, 1200);

  if (!cleanText) {
    res.status(400).json({ error: 'Text is required for speech synthesis.' });
    return;
  }

  let elevenLabsError: string | null = null;
  let elevenLabsCode: string | null = null;

  if (preferredProvider === 'elevenlabs') {
    const elevenRes = await synthesizeWithElevenLabs(cleanText, tone);
    if (elevenRes.ok) {
      res.json({
        provider: 'elevenlabs',
        audioBase64: elevenRes.data.audioBase64,
        mimeType: elevenRes.data.mimeType,
        voice: elevenRes.data.voice,
        model: elevenRes.data.model,
        sanitizedText: cleanText,
      });
      return;
    }
    elevenLabsError = elevenRes.reason;
    elevenLabsCode = elevenRes.code;
  }

  const geminiRes = await synthesizeWithGeminiCharon(cleanText, tone);
  if (geminiRes.ok) {
    res.json({
      provider: 'gemini_tts',
      audioBase64: geminiRes.data.audioBase64,
      mimeType: geminiRes.data.mimeType,
      voice: geminiRes.data.voice,
      model: geminiRes.data.model,
      sanitizedText: cleanText,
      fallbackNotice: elevenLabsError
        ? `${elevenLabsError} Using Gemini Charon server fallback.`
        : undefined,
      fallbackCode: elevenLabsCode || undefined,
    });
    return;
  }

  // Both server TTS providers unavailable: instruct client to use browser SpeechSynthesis gracefully
  const combinedReason = [elevenLabsError, geminiRes.reason].filter(Boolean).join(' ');
  res.json({
    provider: 'browser_speech',
    voice: 'Browser SpeechSynthesis',
    sanitizedText: cleanText,
    fallbackNotice: combinedReason
      ? `${combinedReason} Switched to browser SpeechSynthesis fallback.`
      : 'Server TTS unavailable. Switched to browser SpeechSynthesis fallback.',
    fallbackCode: geminiRes.code,
  });
});

// Optional pre-recorded audio transcription fallback via Gemini 3.5 Transcribe
app.post('/api/speech/transcribe', transcribeRateLimiter, async (req: Request, res: Response) => {
  const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
  const mimeType =
    typeof req.body?.mimeType === 'string' && req.body.mimeType.startsWith('audio/')
      ? req.body.mimeType
      : 'audio/webm';

  if (!audioBase64 || audioBase64.length > 5_500_000) {
    res.status(400).json({ error: 'Invalid or oversized audio payload provided.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY not configured for server audio transcription.' });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: audioBase64,
            },
          },
          { text: 'Transcribe this restaurant discovery or food ordering request accurately in plain English.' },
        ],
      },
    });

    res.json({ transcript: (response.text || '').trim() });
  } catch (err) {
    const raw = err instanceof Error ? err.message : 'Transcription error';
    res.status(500).json({
      error: raw.includes('429')
        ? 'Gemini transcription quota reached. Please use Chrome/Edge Web Speech or type below.'
        : 'Audio transcription unavailable. Please type your request below.',
    });
  }
});

// Protected User Order History Endpoints (Firebase Auth + Cloud SQL via Drizzle)
app.get('/api/orders', requireAuth, ordersRateLimiter, async (req: AuthRequest, res: Response) => {
  const uid = req.user?.uid;
  const email = req.user?.email || '';
  if (!uid) {
    res.status(401).json({ error: 'Unauthorized: Missing user identity' });
    return;
  }

  if (!isDatabaseConfigured()) {
    res.status(503).json({ error: 'Order persistence database is not configured.' });
    return;
  }

  try {
    const userOrders = await getOrdersForUser(uid, email);
    res.json({ orders: userOrders });
  } catch (error) {
    console.error('Failed to load user orders:', error);
    res.status(500).json({ error: 'Could not load orders right now.' });
  }
});

app.post('/api/orders', requireAuth, ordersRateLimiter, async (req: AuthRequest, res: Response) => {
  const uid = req.user?.uid;
  const email = req.user?.email || '';
  if (!uid) {
    res.status(401).json({ error: 'Unauthorized: Missing user identity' });
    return;
  }

  if (!isDatabaseConfigured()) {
    res.status(503).json({ error: 'Order persistence database is not configured.' });
    return;
  }

  const body = req.body as Record<string, unknown> | undefined;
  const rawReferenceId = typeof body?.referenceId === 'string' ? body.referenceId.trim() : '';
  const restaurantId = typeof body?.restaurantId === 'string' ? body.restaurantId.trim().slice(0, 100) : '';
  const restaurantName = typeof body?.restaurantName === 'string' ? body.restaurantName.trim().slice(0, 160) : '';

  const fulfillmentRaw = body?.fulfillmentMode;
  if (
    fulfillmentRaw !== undefined &&
    fulfillmentRaw !== 'delivery' &&
    fulfillmentRaw !== 'pickup'
  ) {
    res.status(400).json({ error: 'Invalid fulfillment mode provided.' });
    return;
  }
  const fulfillmentMode = fulfillmentRaw === 'pickup' ? 'pickup' : 'delivery';

  const rawItems = Array.isArray(body?.items) ? body.items : [];
  if (!restaurantId || !restaurantName || rawItems.length === 0 || rawItems.length > 30) {
    res.status(400).json({ error: 'Invalid order payload provided.' });
    return;
  }

  let referenceId = rawReferenceId;
  if (!referenceId) {
    referenceId = `ZSR-${crypto.randomInt(100000, 999999)}`;
  } else if (!/^ZSR-[A-Z0-9]{6,12}$/.test(referenceId)) {
    res.status(400).json({ error: 'Invalid order reference format.' });
    return;
  }

  // Recompute all item prices, subtotal, demo fees, GST, and status server-side
  const canonicalItems: CartItem[] = [];
  for (const rawEntry of rawItems) {
    if (!rawEntry || typeof rawEntry !== 'object') {
      res.status(400).json({ error: 'Invalid item entry in order.' });
      return;
    }
    const entry = rawEntry as { menuItem?: { id?: unknown }; quantity?: unknown };
    const menuId = typeof entry.menuItem?.id === 'string' ? entry.menuItem.id.trim() : '';
    const canonicalMenuItem = getCanonicalMenuItemById(menuId);
    if (!canonicalMenuItem) {
      res.status(400).json({ error: 'One or more menu items are invalid or unavailable.' });
      return;
    }
    const qty = Number(entry.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      res.status(400).json({ error: 'Invalid item quantity.' });
      return;
    }
    canonicalItems.push({
      menuItem: { ...canonicalMenuItem },
      restaurantId,
      restaurantName,
      quantity: qty,
    });
  }

  const subtotalInr = canonicalItems.reduce(
    (sum, item) => sum + item.menuItem.priceInr * item.quantity,
    0
  );
  const demoDeliveryFeeInr = subtotalInr > 0 && fulfillmentMode === 'delivery' ? 35 : 0;
  const demoTaxesInr = subtotalInr > 0 ? Math.round(subtotalInr * 0.05) : 0;
  const totalInr = subtotalInr + demoDeliveryFeeInr + demoTaxesInr;
  const authoritativeStatus = 'Demo Confirmation Recorded (No Live Partner Dispatch)';

  try {
    const saved = await createOrderForUser(uid, email, {
      referenceId,
      restaurantId,
      restaurantName,
      fulfillmentMode,
      items: canonicalItems,
      subtotalInr,
      demoDeliveryFeeInr,
      demoTaxesInr,
      totalInr,
      status: authoritativeStatus,
    });
    res.status(201).json({ order: saved });
  } catch (error) {
    if (error instanceof OrderConflictError) {
      res.status(409).json({ error: error.message });
      return;
    }
    console.error('Failed to save user order:', error);
    res.status(500).json({ error: 'Could not save order right now.' });
  }
});

// Unknown /api routes return clean JSON 404
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

function registerErrorHandler() {
  // Prevent leaking stack traces or internal details in production.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const expressErr = err as { type?: string; status?: number };
    if (expressErr?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    if (expressErr?.type === 'entity.too.large' || expressErr?.status === 413) {
      res.status(413).json({ error: 'Request payload too large.' });
      return;
    }
    console.error('Unhandled Express error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error.' });
    }
  });
}

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  registerErrorHandler();

  app.listen(PORT, '0.0.0.0', () => {
    const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
    const hasElevenLabs = getElevenLabsConfig().hasApiKey;
    const hasDb = isDatabaseConfigured();
    console.log(
      `ZESER free-first server running on http://0.0.0.0:${PORT} (Gemini: ${hasGemini ? 'configured' : 'unset'}, ElevenLabs: ${hasElevenLabs ? 'configured' : 'unset'}, CloudSQL: ${hasDb ? 'configured' : 'unset'})`
    );
  });
}

// Vercel serves the Vite build as static assets and invokes this Express app
// through api/[...path].ts for /api/* requests. Do not start a persistent listener
// inside a serverless function.
export default app;
if (process.env.VERCEL) {
  registerErrorHandler();
} else {
  startServer();
}
