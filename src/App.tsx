import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AssistantAction,
  AssistantMessage,
  CartItem,
  MenuItem,
  OrderSummary,
  Restaurant,
  TtsProvider,
  UserLocation,
  VoiceState,
} from './types/zeser';
import {
  DEMO_RESTAURANTS,
  buildSampleMenuForCuisine,
} from './data/demoRestaurants';
import { Navbar } from './components/Navbar';
import { HeroScene } from './components/HeroScene';
import { OpeningAnimation } from './components/OpeningAnimation';
import { VoiceAssistant } from './components/VoiceAssistant';
import { PersistentVoiceBar } from './components/PersistentVoiceBar';
import { LocationSelector } from './components/LocationSelector';
import { RestaurantResults } from './components/RestaurantResults';
import { RestaurantDetail } from './components/RestaurantDetail';
import { CartDrawer, calculateOrderTotals } from './components/CartDrawer';
import { OrderConfirmationModal } from './components/OrderConfirmationModal';
import { HowItWorksAndAbout } from './components/HowItWorksAndAbout';
import { useVoiceInput } from './hooks/useVoiceInput';
import {
  CHARON_VOICE_NAME,
  ZESER_GREETING_TEXT,
  sanitizeTextForSpeech,
  selectBrowserFallbackVoice,
} from './utils/speechVoice';
import { useAuth } from './context/AuthContext';

function haversineKmClient(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function rankDemoRestaurants(
  query: string,
  loc: UserLocation | null,
  opts: { vegetarianOnly: boolean; affordableOnly: boolean }
): Restaurant[] {
  const q = query.trim().toLowerCase();
  return DEMO_RESTAURANTS.map((r) => {
    const distanceKm = loc ? haversineKmClient(loc.lat, loc.lng, r.lat, r.lng) : undefined;
    let score = 0;
    if (q && (r.name.toLowerCase().includes(q) || r.cuisine.toLowerCase().includes(q))) {
      score += 5;
    }
    if (
      q &&
      r.menu.some(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q)
      )
    ) {
      score += 4;
    }
    if (opts.affordableOnly && r.priceLevel === 'PRICE_LEVEL_INEXPENSIVE') {
      score += 3;
    }
    if (opts.vegetarianOnly && r.servesVegetarianFood) {
      score += 2;
    }
    if (typeof distanceKm === 'number') {
      score += Math.max(0, 5 - distanceKm);
    }

    const filteredMenu = opts.vegetarianOnly
      ? r.menu.filter((item) => item.isVeg !== false)
      : r.menu;

    return {
      score,
      restaurant: {
        ...r,
        distanceKm,
        menu: filteredMenu,
      },
    };
  })
    .filter(({ restaurant }) => restaurant.menu.length > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ restaurant }) => restaurant);
}

export default function App() {
  // Cinematic opening animation on fresh page load and back-navigation
  const [showIntro, setShowIntro] = useState<boolean>(true);
  const [introExiting, setIntroExiting] = useState<boolean>(false);
  const [introRunId, setIntroRunId] = useState<number>(0);

  const handleIntroExitStart = useCallback(() => {
    setIntroExiting(true);
  }, []);

  const handleIntroComplete = useCallback(() => {
    setIntroExiting(false);
    setShowIntro(false);
  }, []);

  // Ensure initial page load, reload, and bfcache back-navigation start at top and trigger intro cleanly
  useEffect(() => {
    try {
      window.sessionStorage.removeItem('zeser_opening_intro_seen');
    } catch {
      // Ignore restricted sessionStorage
    }
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
        setIntroExiting(false);
        setShowIntro(true);
        setIntroRunId((n) => n + 1);
      }
    };

    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  // Failsafe: never allow the intro overlay to leave the UI hidden or non-interactive
  useEffect(() => {
    if (!showIntro) return;
    const failsafeTimer = window.setTimeout(() => {
      setIntroExiting(false);
      setShowIntro(false);
    }, 4200);
    return () => window.clearTimeout(failsafeTimer);
  }, [showIntro, introRunId]);

  // Location state (never requests GPS on mount)
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [locationPromptVisible, setLocationPromptVisible] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Discovery & menu state
  const [searchQuery, setSearchQuery] = useState('Indian food');
  const [vegetarianOnly, setVegetarianOnly] = useState(false);
  const [affordableOnly, setAffordableOnly] = useState(false);
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [restaurants, setRestaurants] = useState<Restaurant[]>(() =>
    rankDemoRestaurants('Indian food', null, { vegetarianOnly: false, affordableOnly: false })
  );
  const [isSearching, setIsSearching] = useState(false);
  const [dataSourceNotice, setDataSourceNotice] = useState<string | null>(
    'Demo Mode active until you share your location or enter an Indian locality for OpenStreetMap discovery.'
  );
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [menuFilterCategory, setMenuFilterCategory] = useState<string>('All');
  const [menuSearchQuery, setMenuSearchQuery] = useState<string>('');

  // Voice & conversation state (Primary: ElevenLabs Free Plan, Fallbacks: Gemini Charon -> Browser SpeechSynthesis)
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: ZESER_GREETING_TEXT,
    },
  ]);
  const [voiceRepliesEnabled, setVoiceRepliesEnabled] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeTtsProvider, setActiveTtsProvider] = useState<TtsProvider>('none');
  const [hasElevenLabsConfig, setHasElevenLabsConfig] = useState<boolean>(false);
  const [sessionTtsProvider, setSessionTtsProvider] = useState<
    'elevenlabs' | 'gemini_tts' | 'browser_speech'
  >('elevenlabs');
  const [activeVoiceLabel, setActiveVoiceLabel] = useState<string>(
    'Adam (ElevenLabs Free Plan · Fallback Ready)'
  );
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [lastReferencedItemName, setLastReferencedItemName] = useState<string>('');

  // Cart & explicit confirmation state
  const { user, authError, signInWithGoogle, signOutUser, getIdToken } = useAuth();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [fulfillmentMode, setFulfillmentMode] = useState<'delivery' | 'pickup'>('delivery');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderSummary | null>(null);
  const [savedOrders, setSavedOrders] = useState<OrderSummary[]>([]);
  const [ordersNotice, setOrdersNotice] = useState<string | null>(null);

  const voiceInputRef = useRef<HTMLInputElement | null>(null);
  const speechSeqRef = useRef<number>(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const userMutedVoiceRef = useRef<boolean>(false);
  const sessionTtsProviderRef = useRef<'elevenlabs' | 'gemini_tts' | 'browser_speech'>(
    'elevenlabs'
  );
  const inFlightTtsKeyRef = useRef<string | null>(null);
  const clientTtsCacheRef = useRef<
    Map<
      string,
      {
        provider: 'elevenlabs' | 'gemini_tts';
        voiceLabel: string;
        audioBase64: string;
        mimeType: string;
      }
    >
  >(new Map());
  const lastSpokenAttemptRef = useRef<{
    text: string;
    tone: 'greeting' | 'helpful' | 'confirm';
  } | null>(null);

  const cleanupAudioElement = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/config')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          cfg: {
            hasElevenLabsKey?: boolean;
            ttsProvider?: 'elevenlabs' | 'gemini_tts' | 'browser_speech';
            ttsVoice?: string;
          } | null
        ) => {
          if (!active || !cfg) return;
          const hasEleven = Boolean(cfg.hasElevenLabsKey);
          setHasElevenLabsConfig(hasEleven);
          const initialProvider =
            cfg.ttsProvider === 'elevenlabs' ||
            cfg.ttsProvider === 'gemini_tts' ||
            cfg.ttsProvider === 'browser_speech'
              ? cfg.ttsProvider
              : 'elevenlabs';
          sessionTtsProviderRef.current = initialProvider;
          setSessionTtsProvider(initialProvider);

          if (initialProvider === 'elevenlabs') {
            setActiveVoiceLabel(`${cfg.ttsVoice || 'Adam (ElevenLabs Premade)'} · Free Plan`);
          } else if (initialProvider === 'gemini_tts') {
            setActiveVoiceLabel('Charon (Gemini TTS Fallback)');
          } else {
            setActiveVoiceLabel('Browser SpeechSynthesis Fallback');
          }
        }
      )
      .catch(() => {
        // Keep safe initial defaults if /api/config is unreachable during boot
      });

    return () => {
      active = false;
      cleanupAudioElement();
    };
  }, [cleanupAudioElement]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setSavedOrders([]);
      setOrdersNotice(null);
      return;
    }

    (async () => {
      try {
        const token = await getIdToken();
        if (!token || !active) return;
        const resp = await fetch('/api/orders', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!active) return;
        if (resp.ok) {
          const data = (await resp.json()) as { orders?: OrderSummary[] };
          setSavedOrders(Array.isArray(data.orders) ? data.orders : []);
          setOrdersNotice(null);
        } else {
          setOrdersNotice('Past orders could not be loaded right now.');
        }
      } catch {
        if (active) {
          setOrdersNotice('Past orders could not be loaded right now.');
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [user, getIdToken]);

  const stopSpeaking = useCallback(() => {
    speechSeqRef.current += 1;
    cleanupAudioElement();
    setIsSpeaking(false);
    setActiveTtsProvider('none');
  }, [cleanupAudioElement]);

  const playBase64Audio = useCallback(
    async (
      audioBase64: string,
      mimeType: string,
      seqId: number,
      provider: 'elevenlabs' | 'gemini_tts',
      voiceLabel: string
    ): Promise<{ provider: TtsProvider; voiceLabel?: string }> => {
      let audioSrc = `data:${mimeType};base64,${audioBase64}`;
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const byteChars = atob(audioBase64);
        const byteNums = new Uint8Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) {
          byteNums[i] = byteChars.charCodeAt(i);
        }
        const blob = new Blob([byteNums], { type: mimeType });
        const objectUrl = URL.createObjectURL(blob);
        audioUrlRef.current = objectUrl;
        audioSrc = objectUrl;
      }

      const audio = new Audio(audioSrc);
      audioRef.current = audio;

      audio.onended = () => {
        if (seqId === speechSeqRef.current) {
          cleanupAudioElement();
          setIsSpeaking(false);
          setActiveTtsProvider('none');
        }
      };

      audio.onerror = () => {
        if (seqId === speechSeqRef.current) {
          cleanupAudioElement();
          setIsSpeaking(false);
          setActiveTtsProvider('none');
          setSpeechError(
            'Audio playback failed in this browser. Click Retry voice to try again.'
          );
        }
      };

      setActiveTtsProvider(provider);
      setIsSpeaking(true);
      await audio.play();
      return { provider, voiceLabel };
    },
    [cleanupAudioElement]
  );

  const speakWithBrowserFallback = useCallback(
    (
      cleanText: string,
      tone: 'greeting' | 'helpful' | 'confirm',
      seqId: number
    ): Promise<{ provider: TtsProvider; voiceLabel?: string }> => {
      return new Promise((resolve) => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          setIsSpeaking(false);
          setActiveTtsProvider('none');
          setSpeechError(
            'Voice playback is unavailable because server TTS and browser SpeechSynthesis are both unsupported here.'
          );
          resolve({ provider: 'none' });
          return;
        }

        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(cleanText);
          const selectedVoice = selectBrowserFallbackVoice(window.speechSynthesis.getVoices());
          if (selectedVoice) {
            utterance.voice = selectedVoice;
            utterance.lang = selectedVoice.lang || 'en-IN';
          } else {
            utterance.lang = 'en-IN';
          }
          utterance.rate = tone === 'confirm' ? 0.95 : 0.97;
          utterance.pitch = 1.0;

          const voiceLabel = selectedVoice
            ? `${selectedVoice.name} (Browser)`
            : 'Browser SpeechSynthesis';

          utterance.onend = () => {
            if (seqId === speechSeqRef.current) {
              setIsSpeaking(false);
              setActiveTtsProvider('none');
            }
            resolve({ provider: 'browser_speech', voiceLabel });
          };

          utterance.onerror = () => {
            if (seqId === speechSeqRef.current) {
              setIsSpeaking(false);
              setActiveTtsProvider('none');
              setSpeechError(
                'Browser SpeechSynthesis playback could not start. Click Retry voice or continue with text.'
              );
            }
            resolve({ provider: 'none' });
          };

          setActiveTtsProvider('browser_speech');
          setIsSpeaking(true);
          window.speechSynthesis.speak(utterance);
        } catch {
          setIsSpeaking(false);
          setActiveTtsProvider('none');
          setSpeechError(
            'Browser SpeechSynthesis playback failed. Click Retry voice or continue with text.'
          );
          resolve({ provider: 'none' });
        }
      });
    },
    []
  );

  const speakResponse = useCallback(
    async (
      rawText: string,
      opts?: { tone?: 'greeting' | 'helpful' | 'confirm'; forcePlay?: boolean }
    ): Promise<{ provider: TtsProvider; voiceLabel?: string }> => {
      const cleanText = sanitizeTextForSpeech(rawText);
      const tone = opts?.tone || 'helpful';
      if ((!voiceRepliesEnabled && !opts?.forcePlay) || !cleanText) {
        return { provider: 'none' };
      }

      const dedupeKey = `${tone}:${cleanText}`;
      if (inFlightTtsKeyRef.current === dedupeKey && !opts?.forcePlay) {
        return { provider: 'none' };
      }

      lastSpokenAttemptRef.current = { text: cleanText, tone };
      stopSpeaking();
      const seqId = ++speechSeqRef.current;
      setSpeechError(null);

      const currentSessionProvider = sessionTtsProviderRef.current;
      const cacheKey = `${currentSessionProvider}:${dedupeKey}`;
      const cached = clientTtsCacheRef.current.get(cacheKey);
      if (cached) {
        try {
          return await playBase64Audio(
            cached.audioBase64,
            cached.mimeType,
            seqId,
            cached.provider,
            cached.voiceLabel
          );
        } catch (err) {
          if (seqId !== speechSeqRef.current) return { provider: 'none' };
          cleanupAudioElement();
          setIsSpeaking(false);
          setActiveTtsProvider('none');
          setSpeechError(
            err instanceof Error && err.name === 'NotAllowedError'
              ? 'Browser blocked automatic audio playback. Click Retry voice to play the cached response.'
              : 'Cached audio playback failed. Click Retry voice to try again.'
          );
          return { provider: 'none' };
        }
      }

      if (currentSessionProvider === 'browser_speech') {
        return speakWithBrowserFallback(cleanText, tone, seqId);
      }

      inFlightTtsKeyRef.current = dedupeKey;
      setIsSpeaking(true);
      setActiveTtsProvider(currentSessionProvider);

      try {
        const resp = await fetch('/api/speech/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleanText,
            tone,
            preferredProvider: currentSessionProvider,
          }),
        });

        if (seqId !== speechSeqRef.current) {
          return { provider: 'none' };
        }

        const data = (await resp.json()) as {
          provider?: TtsProvider;
          audioBase64?: string;
          mimeType?: string;
          voice?: string;
          fallbackNotice?: string;
          error?: string;
        };

        if (!resp.ok || !data.provider || data.provider === 'none') {
          setIsSpeaking(false);
          setActiveTtsProvider('none');
          setSpeechError(
            data.error ||
              'Voice playback is unavailable right now. Click Retry voice or continue with text.'
          );
          return { provider: 'none' };
        }

        const resolvedProvider = data.provider;
        if (resolvedProvider !== currentSessionProvider) {
          sessionTtsProviderRef.current = resolvedProvider;
          setSessionTtsProvider(resolvedProvider);
          if (resolvedProvider === 'gemini_tts') {
            setActiveVoiceLabel('Charon (Gemini TTS Fallback)');
          } else if (resolvedProvider === 'browser_speech') {
            setActiveVoiceLabel('Browser SpeechSynthesis Fallback');
          }
          if (data.fallbackNotice) {
            setSpeechError(data.fallbackNotice);
          }
        }

        if (resolvedProvider === 'browser_speech') {
          return await speakWithBrowserFallback(cleanText, tone, seqId);
        }

        if (!data.audioBase64) {
          setIsSpeaking(false);
          setActiveTtsProvider('none');
          setSpeechError('Voice audio payload was empty. Switched to text replies.');
          return { provider: 'none' };
        }

        const mimeType =
          data.mimeType || (resolvedProvider === 'elevenlabs' ? 'audio/mpeg' : 'audio/wav');
        const voiceLabel =
          data.voice ||
          (resolvedProvider === 'elevenlabs' ? 'Adam (ElevenLabs Premade)' : CHARON_VOICE_NAME);

        if (clientTtsCacheRef.current.size >= 20) {
          const oldestKey = clientTtsCacheRef.current.keys().next().value;
          if (oldestKey) clientTtsCacheRef.current.delete(oldestKey);
        }
        clientTtsCacheRef.current.set(`${resolvedProvider}:${dedupeKey}`, {
          provider: resolvedProvider,
          voiceLabel,
          audioBase64: data.audioBase64,
          mimeType,
        });

        return await playBase64Audio(
          data.audioBase64,
          mimeType,
          seqId,
          resolvedProvider,
          voiceLabel
        );
      } catch (err) {
        if (seqId !== speechSeqRef.current) {
          return { provider: 'none' };
        }
        cleanupAudioElement();
        setIsSpeaking(false);
        setActiveTtsProvider('none');
        if (err instanceof Error && err.name === 'NotAllowedError') {
          setSpeechError(
            'Browser blocked automatic audio playback. Click Retry voice to play the response.'
          );
          return { provider: 'none' };
        }

        // Network failure reaching /api/speech/tts: lock to browser SpeechSynthesis for consistent session fallback
        sessionTtsProviderRef.current = 'browser_speech';
        setSessionTtsProvider('browser_speech');
        setActiveVoiceLabel('Browser SpeechSynthesis Fallback');
        setSpeechError(
          'Could not reach server TTS. Switched to Browser SpeechSynthesis fallback for this session.'
        );
        return await speakWithBrowserFallback(cleanText, tone, seqId);
      } finally {
        if (inFlightTtsKeyRef.current === dedupeKey) {
          inFlightTtsKeyRef.current = null;
        }
      }
    },
    [
      voiceRepliesEnabled,
      stopSpeaking,
      cleanupAudioElement,
      playBase64Audio,
      speakWithBrowserFallback,
    ]
  );

  const handleRetrySpeech = useCallback(async () => {
    const last = lastSpokenAttemptRef.current;
    await speakResponse(last?.text || ZESER_GREETING_TEXT, {
      tone: last?.tone || 'greeting',
      forcePlay: true,
    });
  }, [speakResponse]);

  const handleResetToPrimaryTts = useCallback(async () => {
    sessionTtsProviderRef.current = 'elevenlabs';
    setSessionTtsProvider('elevenlabs');
    setActiveVoiceLabel('Adam (ElevenLabs Premade) · Free Plan');
    setSpeechError(null);
    const last = lastSpokenAttemptRef.current;
    await speakResponse(last?.text || ZESER_GREETING_TEXT, {
      tone: last?.tone || 'greeting',
      forcePlay: true,
    });
  }, [speakResponse]);

  const handleReplayGreeting = useCallback(async () => {
    userMutedVoiceRef.current = false;
    setVoiceRepliesEnabled(true);
    const result = await speakResponse(ZESER_GREETING_TEXT, {
      tone: 'greeting',
      forcePlay: true,
    });
    if (result.provider !== 'none') {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === 'welcome'
            ? { ...m, ttsProvider: result.provider, voiceLabel: result.voiceLabel }
            : m
        )
      );
    }
  }, [speakResponse]);

  const handlePreviewVoice = useCallback(async () => {
    userMutedVoiceRef.current = false;
    setVoiceRepliesEnabled(true);
    await speakResponse(
      'Hello! Welcome to ZESER. Ask me to find biryani nearby, compare places, or build your order effortlessly.',
      { tone: 'helpful', forcePlay: true }
    );
  }, [speakResponse]);

  const scrollToSection = useCallback((id: string) => {
    if (id === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const executeSearch = useCallback(
    async (opts?: {
      query?: string;
      vegetarianOnly?: boolean;
      affordableOnly?: boolean;
      openNowOnly?: boolean;
      overrideLocation?: UserLocation;
    }) => {
      const nextQuery = opts?.query !== undefined ? opts.query : searchQuery;
      const nextVeg = opts?.vegetarianOnly !== undefined ? opts.vegetarianOnly : vegetarianOnly;
      const nextBudget =
        opts?.affordableOnly !== undefined ? opts.affordableOnly : affordableOnly;
      const nextOpen = opts?.openNowOnly !== undefined ? opts.openNowOnly : openNowOnly;
      const activeLoc = opts?.overrideLocation || location;

      setSearchQuery(nextQuery);
      setVegetarianOnly(nextVeg);
      setAffordableOnly(nextBudget);
      setOpenNowOnly(nextOpen);
      setIsSearching(true);

      if (!activeLoc) {
        const demoList = rankDemoRestaurants(nextQuery, null, {
          vegetarianOnly: nextVeg,
          affordableOnly: nextBudget,
        });
        setRestaurants(demoList);
        setDataSourceNotice(
          'Showing clearly labelled Sample Demo Restaurants. Share your location or enter an Indian locality to search live OpenStreetMap places.'
        );
        setIsSearching(false);
        return demoList;
      }

      try {
        const resp = await fetch('/api/places/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: nextQuery,
            lat: activeLoc.lat,
            lng: activeLoc.lng,
            openNow: nextOpen,
            affordableOnly: nextBudget,
            vegetarianOnly: nextVeg,
          }),
        });

        const data = (await resp.json()) as {
          source?: string;
          notice?: string;
          places?: Array<Omit<Restaurant, 'menu'>>;
        };

        if (data.source === 'openstreetmap' && Array.isArray(data.places) && data.places.length > 0) {
          const liveList: Restaurant[] = data.places.slice(0, 5).map((place) => ({
            ...place,
            menu: buildSampleMenuForCuisine(`${place.name} ${place.cuisine} ${nextQuery}`, nextVeg),
          }));
          setRestaurants(liveList);
          setDataSourceNotice(null);
          setIsSearching(false);
          return liveList;
        }

        const fallbackList = rankDemoRestaurants(nextQuery, activeLoc, {
          vegetarianOnly: nextVeg,
          affordableOnly: nextBudget,
        });
        setRestaurants(fallbackList);
        setDataSourceNotice(
          data.notice ||
            'Showing clearly labelled Sample Demo Restaurants because OpenStreetMap returned no matching places here.'
        );
        setIsSearching(false);
        return fallbackList;
      } catch {
        const fallbackList = rankDemoRestaurants(nextQuery, activeLoc, {
          vegetarianOnly: nextVeg,
          affordableOnly: nextBudget,
        });
        setRestaurants(fallbackList);
        setDataSourceNotice(
          'Network error reaching OpenStreetMap Overpass. Showing Sample Demo Restaurants.'
        );
        setIsSearching(false);
        return fallbackList;
      }
    },
    [searchQuery, vegetarianOnly, affordableOnly, openNowOnly, location]
  );

  const handleRequestBrowserLocation = useCallback(() => {
    setLocationPromptVisible(true);
    setLocationError(null);

    if (!navigator.geolocation) {
      setLocationError(
        'Browser geolocation is not supported here. Please enter your locality or city below.'
      );
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLoc: UserLocation = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Your current location',
          source: 'geolocation',
        };
        setLocation(nextLoc);
        setIsLocating(false);
        setLocationPromptVisible(false);
        await executeSearch({ overrideLocation: nextLoc });
      },
      (err) => {
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError(
            'Location permission was denied. Enter a locality, city, or landmark below to discover restaurants.'
          );
        } else if (err.code === err.TIMEOUT) {
          setLocationError(
            'Location lookup timed out. Please enter your locality or pick a quick area below.'
          );
        } else {
          setLocationError(
            'Location is currently unavailable. Please enter your locality manually below.'
          );
        }
      },
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 60000 }
    );
  }, [executeSearch]);

  const handleSelectManualLocation = useCallback(
    async (address: string) => {
      setIsLocating(true);
      setLocationError(null);
      try {
        const res = await fetch('/api/places/geocode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ address }),
        });
        const data = (await res.json()) as {
          lat?: number;
          lng?: number;
          label?: string;
          notice?: string;
          error?: string;
        };
        if (typeof data.lat === 'number' && typeof data.lng === 'number') {
          const nextLoc: UserLocation = {
            lat: data.lat,
            lng: data.lng,
            label: data.label || address,
            source: 'manual',
          };
          setLocation(nextLoc);
          setLocationPromptVisible(false);
          if (data.notice) setLocationError(data.notice);
          await executeSearch({ overrideLocation: nextLoc });
        } else {
          setLocationError(data.error || 'Could not resolve that location.');
        }
      } catch {
        setLocationError('Failed to look up location. Try selecting one of the quick areas.');
      } finally {
        setIsLocating(false);
      }
    },
    [executeSearch]
  );

  const handleSelectPreset = useCallback(
    async (preset: UserLocation) => {
      setLocation(preset);
      setLocationError(null);
      setLocationPromptVisible(false);
      await executeSearch({ overrideLocation: preset });
    },
    [executeSearch]
  );

  // Atomic Cart Handlers (no stale-state race on multi-unit voice adds)
  const handleAddItem = useCallback(
    (item: MenuItem, restaurant: Restaurant, quantityToAdd = 1) => {
      const qty = Math.max(1, quantityToAdd);
      setConfirmedOrder(null);
      setLastReferencedItemName(item.name);
      setCart((prev) => {
        const differentRestaurant = prev.length > 0 && prev[0].restaurantId !== restaurant.id;
        const base = differentRestaurant ? [] : prev;
        const existing = base.find((c) => c.menuItem.id === item.id);
        if (existing) {
          return base.map((c) =>
            c.menuItem.id === item.id ? { ...c, quantity: c.quantity + qty } : c
          );
        }
        return [
          ...base,
          {
            menuItem: item,
            restaurantId: restaurant.id,
            restaurantName: restaurant.name,
            quantity: qty,
          },
        ];
      });
    },
    []
  );

  const handleUpdateQuantity = useCallback((itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.menuItem.id === itemId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  }, []);

  const handleRemoveItem = useCallback((itemId: string) => {
    setCart((prev) => prev.filter((c) => c.menuItem.id !== itemId));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const handleConfirmOrder = useCallback(
    (overrideMode?: 'delivery' | 'pickup', overrideCart?: CartItem[]) => {
      const targetCart = overrideCart || cart;
      if (isSubmittingOrder || targetCart.length === 0) return;
      setIsSubmittingOrder(true);
      const mode = overrideMode || fulfillmentMode;
      const { subtotalInr, demoDeliveryFeeInr, demoTaxesInr, totalInr } = calculateOrderTotals(
        targetCart,
        mode
      );
      const refId = `ZSR-${Math.floor(100000 + Math.random() * 900000)}`;
      const summary: OrderSummary = {
        restaurantId: targetCart[0].restaurantId,
        restaurantName: targetCart[0].restaurantName,
        items: targetCart,
        subtotalInr,
        demoDeliveryFeeInr,
        demoTaxesInr,
        totalInr,
        fulfillmentMode: mode,
        isDemoOrder: true,
        status: 'Demo Confirmation Recorded (No Live Partner Dispatch)',
        placedAt: new Date().toISOString(),
        referenceId: refId,
      };
      setConfirmedOrder(summary);
      setCart([]);
      setIsConfirmModalOpen(false);
      setIsCartOpen(true);
      setIsSubmittingOrder(false);

      if (user) {
        void (async () => {
          try {
            const token = await getIdToken();
            if (!token) return;
            const resp = await fetch('/api/orders', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify(summary),
            });
            if (resp.ok) {
              const data = (await resp.json()) as { order?: OrderSummary };
              const saved = data.order || summary;
              setSavedOrders((prev) => [
                saved,
                ...prev.filter((o) => o.referenceId !== saved.referenceId),
              ]);
              setOrdersNotice(null);
            } else {
              setOrdersNotice('Order confirmed locally, but saving to your account failed.');
            }
          } catch {
            setOrdersNotice('Order confirmed locally, but saving to your account failed.');
          }
        })();
      }

      return summary;
    },
    [cart, fulfillmentMode, isSubmittingOrder, user, getIdToken]
  );

  // Resolve restaurant by index (1-based) or name
  const resolveRestaurantTarget = useCallback(
    (act: AssistantAction, pool: Restaurant[]): Restaurant | undefined => {
      if (typeof act.restaurantIndex === 'number' && act.restaurantIndex >= 1) {
        return pool[act.restaurantIndex - 1];
      }
      if (act.restaurantRef) {
        const refLower = act.restaurantRef.toLowerCase();
        const byName = pool.find((r) => r.name.toLowerCase().includes(refLower));
        if (byName) return byName;
      }
      return selectedRestaurant || pool[0];
    },
    [selectedRestaurant]
  );

  // Conversational Assistant Handler (Executes real Gemini Function Calls + Context)
  const handleAssistantQuery = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      const userMsg: AssistantMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text,
      };
      setMessages((prev) => [...prev, userMsg]);
      setVoiceState('processing');

      try {
        const resp = await fetch('/api/assistant/understand', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            location,
            restaurants,
            selectedRestaurant,
            cart: cart.map((c) => ({
              id: c.menuItem.id,
              name: c.menuItem.name,
              quantity: c.quantity,
              priceInr: c.menuItem.priceInr,
            })),
            contextMeta: {
              isConfirmOpen: isConfirmModalOpen,
              lastItemName: lastReferencedItemName,
              lastOrderRef: confirmedOrder?.referenceId,
            },
            history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
          }),
        });

        const data = (await resp.json()) as {
          replyText: string;
          actions?: AssistantAction[];
          executedTools?: string[];
          modelUsed?: string;
          groundingLinks?: AssistantMessage['groundingLinks'];
          source?: 'gemini' | 'fallback';
          notice?: string;
        };

        let replyText = data.replyText;
        const actions = Array.isArray(data.actions) ? data.actions : [];
        let activeRestaurants = restaurants;
        let activeSelected = selectedRestaurant;
        let activeCart = [...cart];
        const addedSummaries: string[] = [];

        for (const act of actions) {
          switch (act.type) {
            case 'searchRestaurants': {
              if (text.toLowerCase().includes('near me') && !location) {
                setLocationPromptVisible(true);
              }
              activeRestaurants = await executeSearch({
                query: act.query || text,
                vegetarianOnly: act.vegetarianOnly,
                affordableOnly: act.affordableOnly,
                openNowOnly: act.openNowOnly,
              });
              activeSelected = null;
              setSelectedRestaurant(null);
              setMenuFilterCategory('All');
              setMenuSearchQuery('');
              scrollToSection('discover');
              if (activeRestaurants.length > 0) {
                const firstTwo = activeRestaurants
                  .slice(0, 2)
                  .map((r, i) => `${i + 1}. ${r.name}${typeof r.distanceKm === 'number' ? ` (${r.distanceKm} km)` : ''}`)
                  .join(' and ');
                replyText =
                  data.source === 'gemini' && data.replyText && data.replyText !== 'Done.'
                    ? data.replyText
                    : `Found ${activeRestaurants.length} places including ${firstTwo}. Say "open the second one" or pick any restaurant to view its menu.`;
              }
              break;
            }

            case 'compareRestaurants': {
              const indices =
                Array.isArray(act.restaurantIndices) && act.restaurantIndices.length >= 2
                  ? act.restaurantIndices.map((i) => i - 1).filter((i) => i >= 0 && i < activeRestaurants.length)
                  : [0, 1].filter((i) => i < activeRestaurants.length);
              if (indices.length >= 2) {
                const picked = indices.slice(0, 3).map((idx) => activeRestaurants[idx]);
                const summaryParts = picked.map((r) => {
                  const bits = [
                    r.name,
                    typeof r.distanceKm === 'number' ? `${r.distanceKm} km away` : null,
                    r.cuisine,
                    r.openingSummary || null,
                    r.dietVegetarian ? `vegetarian: ${r.dietVegetarian}` : null,
                  ].filter(Boolean);
                  return bits.join(', ');
                });
                replyText = `Comparing ${summaryParts.join(' versus ')}. OpenStreetMap provides location and tags without user ratings or live prices.`;
              } else {
                replyText = 'Discover at least two restaurants first so I can compare them.';
              }
              scrollToSection('discover');
              break;
            }

            case 'openRestaurant':
            case 'showMenu': {
              const target = resolveRestaurantTarget(act, activeRestaurants);
              if (target) {
                activeSelected = target;
                setSelectedRestaurant(target);
                if (act.category) {
                  const matchedCat = target.menu.find(
                    (m) => m.category.toLowerCase() === act.category!.toLowerCase()
                  );
                  if (matchedCat) {
                    setMenuFilterCategory(matchedCat.category);
                    setMenuSearchQuery('');
                  } else {
                    setMenuFilterCategory('All');
                    setMenuSearchQuery(act.category);
                  }
                } else {
                  setMenuFilterCategory('All');
                  setMenuSearchQuery('');
                }
                scrollToSection('discover');
                replyText = act.category
                  ? `Showing ${act.category} items on the sample menu for ${target.name}.`
                  : `Opened ${target.name}. You can ask to add any dish or drink from this sample menu.`;
              } else {
                replyText = 'No restaurant is currently listed to open.';
              }
              break;
            }

            case 'filterMenu': {
              if (!activeSelected && activeRestaurants[0]) {
                activeSelected = activeRestaurants[0];
                setSelectedRestaurant(activeRestaurants[0]);
              }
              if (act.category) {
                setMenuFilterCategory(act.category);
              }
              if (act.itemQuery) {
                setMenuSearchQuery(act.itemQuery);
              }
              replyText = `Filtered the menu${act.category ? ` to ${act.category}` : ''}${
                act.itemQuery ? ` for "${act.itemQuery}"` : ''
              }.`;
              break;
            }

            case 'addToCart': {
              const rawQ = (act.itemQuery || '').toLowerCase();
              const resolvedQuery =
                !rawQ || rawQ === 'last_referenced' || /\b(those|that|them|it)\b/.test(rawQ)
                  ? lastReferencedItemName.toLowerCase()
                  : rawQ;
              const qty = Math.max(1, act.quantity || 1);

              const targetRest = act.restaurantRef
                ? resolveRestaurantTarget(act, activeRestaurants)
                : activeSelected;
              const candidatePool = targetRest ? [targetRest] : activeRestaurants;

              let matchedItem: MenuItem | undefined;
              let matchedRestaurant: Restaurant | undefined;

              if (resolvedQuery) {
                for (const rest of candidatePool) {
                  const found = rest.menu.find((m) => {
                    const nameL = m.name.toLowerCase();
                    return (
                      nameL.includes(resolvedQuery) ||
                      resolvedQuery
                        .split(/\s+/)
                        .some((word) => word.length > 2 && nameL.includes(word))
                    );
                  });
                  if (found) {
                    matchedItem = found;
                    matchedRestaurant = rest;
                    break;
                  }
                }
              }

              if (matchedItem && matchedRestaurant) {
                activeSelected = matchedRestaurant;
                setSelectedRestaurant(matchedRestaurant);
                handleAddItem(matchedItem, matchedRestaurant, qty);

                const baseCart =
                  activeCart.length > 0 && activeCart[0].restaurantId !== matchedRestaurant.id
                    ? []
                    : activeCart;
                const existingInActive = baseCart.find((c) => c.menuItem.id === matchedItem!.id);
                activeCart = existingInActive
                  ? baseCart.map((c) =>
                      c.menuItem.id === matchedItem!.id
                        ? { ...c, quantity: c.quantity + qty }
                        : c
                    )
                  : [
                      ...baseCart,
                      {
                        menuItem: matchedItem,
                        restaurantId: matchedRestaurant.id,
                        restaurantName: matchedRestaurant.name,
                        quantity: qty,
                      },
                    ];

                addedSummaries.push(`${qty} × ${matchedItem.name} (₹${matchedItem.priceInr})`);
                replyText = `Added ${addedSummaries.join(' and ')} from ${matchedRestaurant.name} to your cart.`;
              } else if (addedSummaries.length === 0) {
                replyText = `I could not find "${
                  act.itemQuery || text
                }" on the current sample menu. Open a restaurant menu or name another dish.`;
              }
              break;
            }

            case 'removeFromCart': {
              const itemQ = (act.itemQuery || '').toLowerCase();
              const match = activeCart.find(
                (c) =>
                  c.menuItem.name.toLowerCase().includes(itemQ) ||
                  c.menuItem.category.toLowerCase().includes(itemQ) ||
                  (itemQ.includes('drink') && c.menuItem.category.toLowerCase() === 'beverages')
              );
              if (match) {
                handleRemoveItem(match.menuItem.id);
                activeCart = activeCart.filter((c) => c.menuItem.id !== match.menuItem.id);
                replyText = `Removed ${match.menuItem.name} from your cart.`;
              } else {
                replyText = `I did not find "${act.itemQuery || 'that item'}" in your cart.`;
              }
              break;
            }

            case 'updateCart': {
              if (act.itemQuery === '__all__' && (act.quantity ?? 0) === 0) {
                setIsCartOpen(true);
                replyText = 'Opened your cart so you can confirm clearing all items.';
                break;
              }
              const qty = Math.max(0, act.quantity ?? 1);
              const itemQ = (act.itemQuery || '').toLowerCase();
              const target =
                (itemQ && activeCart.find((c) => c.menuItem.name.toLowerCase().includes(itemQ))) ||
                activeCart[activeCart.length - 1];
              if (target) {
                const delta = qty - target.quantity;
                if (delta !== 0) handleUpdateQuantity(target.menuItem.id, delta);
                activeCart = activeCart
                  .map((c) => (c.menuItem.id === target.menuItem.id ? { ...c, quantity: qty } : c))
                  .filter((c) => c.quantity > 0);
                replyText =
                  qty === 0
                    ? `Removed ${target.menuItem.name} from your cart.`
                    : `Updated ${target.menuItem.name} quantity to ${qty}.`;
              } else {
                replyText = 'Your cart is currently empty.';
              }
              break;
            }

            case 'calculateTotal': {
              setIsCartOpen(true);
              if (activeCart.length === 0) {
                replyText = 'Your cart is currently empty (₹0).';
              } else {
                const { subtotalInr, demoDeliveryFeeInr, demoTaxesInr, totalInr } =
                  calculateOrderTotals(activeCart, fulfillmentMode);
                replyText = `Your subtotal is ₹${subtotalInr}, demo ${fulfillmentMode} fee ₹${demoDeliveryFeeInr}, demo GST ₹${demoTaxesInr}, for an estimated total of ₹${totalInr}.`;
              }
              break;
            }

            case 'beginCheckout': {
              if (activeCart.length > 0) {
                const mode = act.fulfillmentMode === 'pickup' ? 'pickup' : fulfillmentMode;
                if (act.fulfillmentMode === 'pickup' || act.fulfillmentMode === 'delivery') {
                  setFulfillmentMode(act.fulfillmentMode);
                }
                const { subtotalInr, demoDeliveryFeeInr, demoTaxesInr, totalInr } =
                  calculateOrderTotals(activeCart, mode);
                const itemSummary = activeCart
                  .map((c) => `${c.quantity} ${c.menuItem.name}`)
                  .join(', ');
                setIsCartOpen(false);
                setIsConfirmModalOpen(true);
                replyText = `Opening checkout summary for ${activeCart[0].restaurantName}: ${itemSummary}. Subtotal ₹${subtotalInr}, demo fees and GST ₹${
                  demoDeliveryFeeInr + demoTaxesInr
                }, total ₹${totalInr}. Would you like to confirm this order?`;
              } else {
                replyText = 'Your cart is empty. Add items from a menu before starting checkout.';
              }
              break;
            }

            case 'submitOrder': {
              if (act.confirmed === false) {
                setIsConfirmModalOpen(false);
                setIsCartOpen(true);
                replyText = 'Returned to your cart without confirming the order.';
              } else if (isConfirmModalOpen && act.confirmed === true && activeCart.length > 0) {
                const created = handleConfirmOrder(undefined, activeCart);
                if (created) {
                  activeCart = [];
                  replyText = `Demo confirmation recorded under reference ${created.referenceId} for ₹${created.totalInr}. No real payment or restaurant dispatch occurred.`;
                }
              } else if (activeCart.length > 0) {
                setIsConfirmModalOpen(true);
                replyText =
                  'Please review your complete order summary first. Say confirm or click Confirm Order when ready.';
              } else {
                replyText = 'Your cart is empty right now.';
              }
              break;
            }

            case 'getOrderStatus': {
              if (confirmedOrder) {
                setIsCartOpen(true);
                replyText = `Demo order ${confirmedOrder.referenceId} for ${confirmedOrder.restaurantName} (₹${confirmedOrder.totalInr}) is recorded locally. No live partner dispatch is connected.`;
              } else if (activeCart.length > 0) {
                const count = activeCart.reduce((s, c) => s + c.quantity, 0);
                setIsCartOpen(true);
                replyText = `You have ${count} item(s) in your cart awaiting checkout confirmation.`;
              } else {
                replyText = 'You have no active cart items or confirmed demo orders yet.';
              }
              break;
            }

            case 'navigateSection': {
              if (act.section === 'cart') {
                setIsCartOpen(true);
              } else if (act.section === 'back') {
                setSelectedRestaurant(null);
                scrollToSection('discover');
              } else if (act.section) {
                scrollToSection(act.section);
              }
              break;
            }

            case 'clarify': {
              if (act.clarifyingQuestion) {
                replyText = act.clarifyingQuestion;
              }
              break;
            }

            default:
              break;
          }
        }

        const msgId = `a-${Date.now()}`;
        const assistantMsg: AssistantMessage = {
          id: msgId,
          role: 'assistant',
          text: replyText,
          modelUsed: data.modelUsed,
          executedTools: data.executedTools,
          groundingLinks: data.groundingLinks,
          source: data.source,
          ttsProvider: 'none',
          notice: data.notice,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        setVoiceState('responding');

        const replyTone: 'greeting' | 'helpful' | 'confirm' = actions.some(
          (a) => a.type === 'beginCheckout' || a.type === 'submitOrder'
        )
          ? 'confirm'
          : 'helpful';

        const spoken = await speakResponse(replyText, { tone: replyTone });
        if (spoken.provider !== 'none') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msgId
                ? { ...m, ttsProvider: spoken.provider, voiceLabel: spoken.voiceLabel }
                : m
            )
          );
        }
      } catch {
        const errMsg: AssistantMessage = {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: 'I ran into a network issue while processing that request. Please try again.',
        };
        setMessages((prev) => [...prev, errMsg]);
        setVoiceState('error');
      }
    },
    [
      location,
      restaurants,
      selectedRestaurant,
      cart,
      isConfirmModalOpen,
      lastReferencedItemName,
      confirmedOrder,
      messages,
      fulfillmentMode,
      executeSearch,
      scrollToSection,
      resolveRestaurantTarget,
      handleAddItem,
      handleRemoveItem,
      handleUpdateQuantity,
      handleConfirmOrder,
      speakResponse,
    ]
  );

  const voiceHook = useVoiceInput({
    voiceState,
    setVoiceState,
    onStopSpeaking: stopSpeaking,
    onSubmitQuery: handleAssistantQuery,
  });

  const handleStartVoiceInteraction = useCallback(() => {
    if (!voiceRepliesEnabled && !userMutedVoiceRef.current) {
      setVoiceRepliesEnabled(true);
    }
    void voiceHook.startVoice();
  }, [voiceRepliesEnabled, voiceHook]);

  const handleToggleVoiceReplies = useCallback(() => {
    if (voiceRepliesEnabled) {
      userMutedVoiceRef.current = true;
      stopSpeaking();
      setVoiceRepliesEnabled(false);
    } else {
      userMutedVoiceRef.current = false;
      setVoiceRepliesEnabled(true);
    }
  }, [voiceRepliesEnabled, stopSpeaking]);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#0B1324]">
      {showIntro && (
        <OpeningAnimation
          key={introRunId}
          onStartExit={handleIntroExitStart}
          onComplete={handleIntroComplete}
        />
      )}

      <div
        className={
          showIntro
            ? `transition-opacity duration-500 ease-out ${
                introExiting ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`
            : ''
        }
      >
        <Navbar
          cartCount={cartCount}
          userEmail={user?.email}
          userDisplayName={user?.displayName}
          onSignIn={() => {
            void signInWithGoogle();
          }}
          onSignOut={() => {
            void signOutUser();
          }}
          onOpenVoice={() => {
            scrollToSection('discover');
            setTimeout(() => voiceInputRef.current?.focus(), 450);
          }}
          onOpenCart={() => setIsCartOpen(true)}
          onNavigate={scrollToSection}
        />
      </div>

      <main
        className={
          showIntro
            ? `transition-all duration-500 ease-out ${
                introExiting
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-0 translate-y-4 pointer-events-none'
              }`
            : ''
        }
      >
          <HeroScene
            onFindFoodNearMe={() => {
              scrollToSection('discover');
              handleRequestBrowserLocation();
            }}
            onExploreRestaurants={() => {
              scrollToSection('discover');
            }}
            onStartVoice={() => {
              scrollToSection('discover');
              setTimeout(() => voiceInputRef.current?.focus(), 450);
            }}
          />

          {/* Core Voice-First Discovery & Ordering Workspace */}
          <section id="discover" className="py-10 sm:py-14 px-3 sm:px-6">
            <div className="mx-auto max-w-6xl space-y-6">
              <VoiceAssistant
                messages={messages}
                voiceState={voiceState}
                onSubmitQuery={handleAssistantQuery}
                voiceRepliesEnabled={voiceRepliesEnabled}
                onToggleVoiceReplies={handleToggleVoiceReplies}
                onReplayGreeting={handleReplayGreeting}
                onPreviewVoice={handlePreviewVoice}
                activeVoiceLabel={activeVoiceLabel}
                isSpeaking={isSpeaking}
                onStopSpeaking={stopSpeaking}
                inputRef={voiceInputRef}
                transcriptPreview={voiceHook.transcriptPreview}
                editableTranscript={voiceHook.editableTranscript}
                onEditableTranscriptChange={voiceHook.setEditableTranscript}
                voiceError={voiceHook.voiceError}
                speechError={speechError}
                onRetrySpeech={handleRetrySpeech}
                onRetryPrimaryTts={handleResetToPrimaryTts}
                showRetryPrimaryButton={
                  hasElevenLabsConfig && sessionTtsProvider !== 'elevenlabs'
                }
                onDismissSpeechError={() => setSpeechError(null)}
                speechEngineLabel={voiceHook.speechEngineLabel}
                onStartVoice={handleStartVoiceInteraction}
                onStopListening={voiceHook.stopListening}
                onConfirmTranscript={voiceHook.confirmInterpretedTranscript}
              />

            <LocationSelector
              location={location}
              locationPromptVisible={locationPromptVisible}
              isLocating={isLocating}
              locationError={locationError}
              onRequestBrowserLocation={handleRequestBrowserLocation}
              onSelectManualLocation={handleSelectManualLocation}
              onSelectPreset={handleSelectPreset}
            />

            {selectedRestaurant ? (
              <RestaurantDetail
                restaurant={selectedRestaurant}
                cart={cart}
                externalCategory={menuFilterCategory}
                externalMenuQuery={menuSearchQuery}
                onBack={() => {
                  setSelectedRestaurant(null);
                  setMenuFilterCategory('All');
                  setMenuSearchQuery('');
                }}
                onAddItem={(item, rest) => handleAddItem(item, rest, 1)}
                onUpdateQuantity={handleUpdateQuantity}
              />
            ) : (
              <RestaurantResults
                restaurants={restaurants}
                isLoading={isSearching}
                dataSourceNotice={dataSourceNotice}
                searchQuery={searchQuery}
                onSearchQueryChange={setSearchQuery}
                onExecuteSearch={executeSearch}
                vegetarianOnly={vegetarianOnly}
                affordableOnly={affordableOnly}
                openNowOnly={openNowOnly}
                onSelectRestaurant={(r) => {
                  setSelectedRestaurant(r);
                  setMenuFilterCategory('All');
                  setMenuSearchQuery('');
                }}
                selectedRestaurantId={null}
                location={location}
              />
            )}
          </div>
        </section>

        <HowItWorksAndAbout />
      </main>

      {/* Persistent Voice Control Dock across entire site */}
      {(!showIntro || introExiting) && (
        <PersistentVoiceBar
          voiceState={voiceState}
          isSpeaking={isSpeaking}
          activeTtsProvider={activeTtsProvider}
          voiceRepliesEnabled={voiceRepliesEnabled}
          transcriptPreview={voiceHook.transcriptPreview}
          editableTranscript={voiceHook.editableTranscript}
          onEditableTranscriptChange={voiceHook.setEditableTranscript}
          onConfirmTranscript={voiceHook.confirmInterpretedTranscript}
          onStartVoice={handleStartVoiceInteraction}
          onStopListening={voiceHook.stopListening}
          onStopSpeaking={stopSpeaking}
          onToggleVoiceReplies={handleToggleVoiceReplies}
          onSubmitQuery={handleAssistantQuery}
          onJumpToTranscript={() => {
            scrollToSection('discover');
            setTimeout(() => voiceInputRef.current?.focus(), 400);
          }}
        />
      )}

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        fulfillmentMode={fulfillmentMode}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        onRequestOrderConfirmation={() => {
          setIsCartOpen(false);
          setIsConfirmModalOpen(true);
        }}
        confirmedOrder={confirmedOrder}
        onDismissConfirmedOrder={() => setConfirmedOrder(null)}
        savedOrders={savedOrders}
        isSignedIn={Boolean(user)}
        onSignIn={() => {
          void signInWithGoogle();
        }}
        ordersNotice={authError || ordersNotice}
      />

      <OrderConfirmationModal
        isOpen={isConfirmModalOpen}
        cart={cart}
        fulfillmentMode={fulfillmentMode}
        onChangeFulfillmentMode={setFulfillmentMode}
        isSubmitting={isSubmittingOrder}
        onConfirm={() => {
          const created = handleConfirmOrder();
          if (created && voiceRepliesEnabled) {
            void speakResponse(
              `Demo confirmation recorded under reference ${created.referenceId} for ₹${created.totalInr}. No real payment or restaurant dispatch occurred.`,
              { tone: 'confirm' }
            );
          }
        }}
        onGoBack={() => {
          setIsConfirmModalOpen(false);
          setIsCartOpen(true);
        }}
      />
    </div>
  );
}
