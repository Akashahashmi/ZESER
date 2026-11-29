export type LocationSource = 'unset' | 'geolocation' | 'manual' | 'preset';

export interface UserLocation {
  lat: number;
  lng: number;
  label: string;
  source: LocationSource;
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  description: string;
  priceInr: number;
  isVeg?: boolean;
  image?: string;
  isSampleMenu: boolean;
}

export interface Restaurant {
  id: string;
  placeId?: string;
  name: string;
  cuisine: string;
  address: string;
  lat: number;
  lng: number;
  distanceKm?: number;
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  priceLabel?: string;
  isOpenNow?: boolean;
  openingSummary?: string;
  openingHoursRaw?: string;
  dietVegetarian?: string;
  deliveryEstimate?: string;
  servesVegetarianFood?: boolean;
  phone?: string;
  website?: string;
  osmUrl?: string;
  rankingCriterion?: string;
  matchReason: string;
  googleMapsUri?: string;
  directionsUri?: string;
  source: 'openstreetmap' | 'demo';
  menuSource: 'demo';
  menu: MenuItem[];
}

export interface CartItem {
  menuItem: MenuItem;
  restaurantId: string;
  restaurantName: string;
  quantity: number;
}

export type VoiceState =
  | 'idle'
  | 'requesting_permission'
  | 'listening'
  | 'processing'
  | 'interpreted'
  | 'responding'
  | 'error';

export type TtsProvider = 'elevenlabs' | 'gemini_tts' | 'browser_speech' | 'none';

export interface GroundingLink {
  title: string;
  uri: string;
  reviewSnippet?: string;
}

export type AssistantActionType =
  | 'searchRestaurants'
  | 'compareRestaurants'
  | 'openRestaurant'
  | 'showMenu'
  | 'filterMenu'
  | 'addToCart'
  | 'removeFromCart'
  | 'updateCart'
  | 'calculateTotal'
  | 'beginCheckout'
  | 'submitOrder'
  | 'getOrderStatus'
  | 'navigateSection'
  | 'clarify'
  | 'chat';

export interface AssistantAction {
  type: AssistantActionType;
  query?: string;
  vegetarianOnly?: boolean;
  affordableOnly?: boolean;
  openNowOnly?: boolean;
  restaurantRef?: string;
  restaurantIndex?: number;
  restaurantIndices?: number[];
  category?: string;
  itemQuery?: string;
  quantity?: number;
  fulfillmentMode?: 'delivery' | 'pickup';
  section?: 'top' | 'discover' | 'how-it-works' | 'about' | 'cart' | 'back';
  confirmed?: boolean;
  clarifyingQuestion?: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  modelUsed?: string;
  executedTools?: string[];
  groundingLinks?: GroundingLink[];
  source?: 'gemini' | 'fallback';
  ttsProvider?: TtsProvider;
  voiceLabel?: string;
  notice?: string;
}

export interface OrderSummary {
  restaurantId: string;
  restaurantName: string;
  items: CartItem[];
  subtotalInr: number;
  demoDeliveryFeeInr: number;
  demoTaxesInr: number;
  totalInr: number;
  fulfillmentMode: 'delivery' | 'pickup';
  isDemoOrder: true;
  status: 'Demo Confirmation Recorded (No Live Partner Dispatch)';
  placedAt?: string;
  referenceId?: string;
}
