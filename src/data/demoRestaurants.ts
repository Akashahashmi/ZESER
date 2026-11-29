import { MenuItem, Restaurant, UserLocation } from '../types/zeser';

export const IMAGE_ASSETS = {
  floatingBowl: '/src/assets/images/zeser_bowl_floating.png',
  saffronFeast: '/src/assets/images/hero_saffron_feast_1795795665927.jpg',
  lowerCounter: '/src/assets/images/lower_counter_table_1795795666999.jpg',
  dosaPlatter: '/src/assets/images/dish_dosa_platter_1795795666820.jpg',
  paneerThali: '/src/assets/images/dish_paneer_thali_1795795667467.jpg',
};

export const INDIAN_LOCALITY_PRESETS: UserLocation[] = [
  { lat: 12.9716, lng: 77.6412, label: 'Indiranagar, Bengaluru', source: 'preset' },
  { lat: 19.0596, lng: 72.8295, label: 'Bandra West, Mumbai', source: 'preset' },
  { lat: 28.6315, lng: 77.2167, label: 'Connaught Place, New Delhi', source: 'preset' },
  { lat: 17.4326, lng: 78.4071, label: 'Jubilee Hills, Hyderabad', source: 'preset' },
  { lat: 13.0418, lng: 80.2341, label: 'T. Nagar, Chennai', source: 'preset' },
];

const BIRYANI_MENU: MenuItem[] = [
  {
    id: 'm-chicken-biryani',
    name: 'Hyderabadi Chicken Dum Biryani',
    category: 'Biryani',
    description: 'Long-grain saffron basmati slow-sealed with marinated chicken, caramelized onions, and mint.',
    priceInr: 340,
    isVeg: false,
    image: IMAGE_ASSETS.saffronFeast,
    isSampleMenu: true,
  },
  {
    id: 'm-paneer-biryani',
    name: 'Subz & Paneer Dum Biryani',
    category: 'Biryani',
    description: 'Charred cottage cheese and seasonal vegetables layered with fragrant saffron rice and mirchi ka salan.',
    priceInr: 295,
    isVeg: true,
    image: IMAGE_ASSETS.paneerThali,
    isSampleMenu: true,
  },
  {
    id: 'm-mutton-biryani',
    name: 'Lucknowi Mutton Biryani',
    category: 'Biryani',
    description: 'Tender goat simmered in aromatic yakhni broth with kewra, rose water, and roasted cashews.',
    priceInr: 430,
    isVeg: false,
    image: IMAGE_ASSETS.saffronFeast,
    isSampleMenu: true,
  },
  {
    id: 'm-raita',
    name: 'Roasted Cumin Boondi Raita',
    category: 'Sides',
    description: 'Chilled whipped curd tempered with toasted cumin and fresh coriander.',
    priceInr: 65,
    isVeg: true,
    isSampleMenu: true,
  },
  {
    id: 'm-coke',
    name: 'Coca-Cola (330 ml Can)',
    category: 'Beverages',
    description: 'Chilled sparkling cola served alongside your meal.',
    priceInr: 60,
    isVeg: true,
    isSampleMenu: true,
  },
  {
    id: 'm-masala-chaas',
    name: 'Smoked Curry Leaf Chaas',
    category: 'Beverages',
    description: 'Light spiced buttermilk with ginger, green chilli, and crushed curry leaves.',
    priceInr: 75,
    isVeg: true,
    isSampleMenu: true,
  },
];

const SOUTH_INDIAN_MENU: MenuItem[] = [
  {
    id: 'm-masala-dosa',
    name: 'Ghee Roast Masala Dosa',
    category: 'Dosa',
    description: 'Crisp fermented rice crepe brushed with clarified butter, potato palya, coconut chutney, and sambar.',
    priceInr: 155,
    isVeg: true,
    image: IMAGE_ASSETS.dosaPlatter,
    isSampleMenu: true,
  },
  {
    id: 'm-podi-idli',
    name: 'Ghee Podi Button Idli',
    category: 'Idli & Tiffin',
    description: 'Steamed rice cakes tossed in house-ground lentil gunpowder and sesame oil.',
    priceInr: 130,
    isVeg: true,
    image: IMAGE_ASSETS.dosaPlatter,
    isSampleMenu: true,
  },
  {
    id: 'm-mysore-dosa',
    name: 'Mysore Red Chutney Dosa',
    category: 'Dosa',
    description: 'Golden dosa layered with spiced roasted-garlic red chutney and tempered potato filling.',
    priceInr: 170,
    isVeg: true,
    image: IMAGE_ASSETS.dosaPlatter,
    isSampleMenu: true,
  },
  {
    id: 'm-filter-coffee',
    name: 'Madras Filter Kaapi',
    category: 'Beverages',
    description: 'Freshly brewed Chikmagalur chicory-coffee decoction frothed with farm milk.',
    priceInr: 70,
    isVeg: true,
    isSampleMenu: true,
  },
  {
    id: 'm-coke-si',
    name: 'Coca-Cola (330 ml Can)',
    category: 'Beverages',
    description: 'Chilled sparkling cola served cold.',
    priceInr: 60,
    isVeg: true,
    isSampleMenu: true,
  },
];

const NORTH_INDIAN_MENU: MenuItem[] = [
  {
    id: 'm-paneer-thali',
    name: 'Royal Paneer & Dal Makhani Thali',
    category: 'Thali',
    description: 'Paneer butter masala, 24-hour black lentils, garlic naan, jeera rice, salad, and pickle.',
    priceInr: 360,
    isVeg: true,
    image: IMAGE_ASSETS.paneerThali,
    isSampleMenu: true,
  },
  {
    id: 'm-paneer-tikka',
    name: 'Tandoori Paneer Tikka',
    category: 'Starters',
    description: 'Smoky yogurt-and-ajwain marinated cottage cheese skewers with charred peppers and mint chutney.',
    priceInr: 280,
    isVeg: true,
    image: IMAGE_ASSETS.saffronFeast,
    isSampleMenu: true,
  },
  {
    id: 'm-butter-chicken',
    name: 'Old Delhi Butter Chicken',
    category: 'Mains',
    description: 'Char-grilled chicken tikka simmered in velvety tomato-fenugreek makhani gravy.',
    priceInr: 385,
    isVeg: false,
    image: IMAGE_ASSETS.paneerThali,
    isSampleMenu: true,
  },
  {
    id: 'm-garlic-naan',
    name: 'Tandoori Garlic Naan (2 pcs)',
    category: 'Breads',
    description: 'Blistered sourdough flatbread brushed with roasted garlic and coriander butter.',
    priceInr: 110,
    isVeg: true,
    image: IMAGE_ASSETS.paneerThali,
    isSampleMenu: true,
  },
  {
    id: 'm-mango-lassi',
    name: 'Alphonso Mango Lassi',
    category: 'Beverages',
    description: 'Thick churned yogurt blended with Ratnagiri mango pulp and green cardamom.',
    priceInr: 120,
    isVeg: true,
    isSampleMenu: true,
  },
  {
    id: 'm-coke-ni',
    name: 'Coca-Cola (330 ml Can)',
    category: 'Beverages',
    description: 'Chilled sparkling cola.',
    priceInr: 60,
    isVeg: true,
    isSampleMenu: true,
  },
];

export function buildSampleMenuForCuisine(cuisineOrName: string, vegetarianFocus?: boolean): MenuItem[] {
  const lower = cuisineOrName.toLowerCase();
  let items: MenuItem[] = [];
  if (lower.includes('dosa') || lower.includes('south') || lower.includes('idli') || lower.includes('udupi')) {
    items = [...SOUTH_INDIAN_MENU, ...BIRYANI_MENU.slice(0, 2)];
  } else if (lower.includes('biryani') || lower.includes('hyderabad') || lower.includes('mughlai')) {
    items = [...BIRYANI_MENU, ...NORTH_INDIAN_MENU.slice(1, 3)];
  } else {
    items = [...NORTH_INDIAN_MENU, ...BIRYANI_MENU.slice(0, 2), ...SOUTH_INDIAN_MENU.slice(0, 2)];
  }
  if (vegetarianFocus) {
    return items.filter((item) => item.isVeg !== false);
  }
  return items;
}

const ALL_CANONICAL_MENU_ITEMS: MenuItem[] = [
  ...BIRYANI_MENU,
  ...SOUTH_INDIAN_MENU,
  ...NORTH_INDIAN_MENU,
];

const CANONICAL_MENU_MAP = new Map<string, MenuItem>(
  ALL_CANONICAL_MENU_ITEMS.map((item) => [item.id, item])
);

export function getCanonicalMenuItemById(id: string): MenuItem | undefined {
  return CANONICAL_MENU_MAP.get(id);
}

export const DEMO_RESTAURANTS: Restaurant[] = [
  {
    id: 'demo-deccan-handi',
    name: 'Deccan Handi House (Demo)',
    cuisine: 'Hyderabadi Biryani · Kebabs',
    address: '100 Feet Road, Indiranagar (Sample Location)',
    lat: 12.9739,
    lng: 77.6408,
    priceLevel: 'PRICE_LEVEL_MODERATE',
    priceLabel: '₹₹ · Sample ~₹350 for one',
    deliveryEstimate: 'Demo estimate: 25–30 min',
    servesVegetarianFood: true,
    matchReason: 'Sample match for saffron dum biryani and quick dispatch.',
    source: 'demo',
    menuSource: 'demo',
    menu: BIRYANI_MENU,
  },
  {
    id: 'demo-kaveri-tiffin',
    name: 'Kaveri Brass Tiffin (Demo)',
    cuisine: 'South Indian · Dosa · Idli',
    address: '12th Main, HAL 2nd Stage (Sample Location)',
    lat: 12.9685,
    lng: 77.6382,
    priceLevel: 'PRICE_LEVEL_INEXPENSIVE',
    priceLabel: '₹ · Sample ~₹180 for one',
    deliveryEstimate: 'Demo estimate: 18–22 min',
    servesVegetarianFood: true,
    matchReason: 'Sample affordable 100% vegetarian South Indian kitchen.',
    source: 'demo',
    menuSource: 'demo',
    menu: SOUTH_INDIAN_MENU,
  },
  {
    id: 'demo-saffron-tandoor',
    name: 'Saffron & Clay Kitchen (Demo)',
    cuisine: 'North Indian · Thali · Paneer',
    address: 'CMH Road, Indiranagar (Sample Location)',
    lat: 12.9781,
    lng: 77.6442,
    priceLevel: 'PRICE_LEVEL_MODERATE',
    priceLabel: '₹₹ · Sample ~₹340 for one',
    deliveryEstimate: 'Demo estimate: 28–35 min',
    servesVegetarianFood: true,
    matchReason: 'Sample match for balanced thalis, paneer dishes, and naan.',
    source: 'demo',
    menuSource: 'demo',
    menu: NORTH_INDIAN_MENU,
  },
  {
    id: 'demo-charminar-express',
    name: 'Charminar Spice Express (Demo)',
    cuisine: 'Biryani · Bowls · Beverages',
    address: '80 Feet Road, Koramangala (Sample Location)',
    lat: 12.9592,
    lng: 77.6461,
    priceLevel: 'PRICE_LEVEL_INEXPENSIVE',
    priceLabel: '₹ · Sample ~₹260 for one',
    deliveryEstimate: 'Demo estimate: 20–25 min',
    servesVegetarianFood: true,
    matchReason: 'Sample budget-friendly biryani bowls with combo drinks.',
    source: 'demo',
    menuSource: 'demo',
    menu: BIRYANI_MENU,
  },
  {
    id: 'demo-malabar-court',
    name: 'Malabar Spice Court (Demo)',
    cuisine: 'Coastal Indian · Biryani · Appam',
    address: 'Church Street Corridor (Sample Location)',
    lat: 12.9752,
    lng: 77.6321,
    priceLevel: 'PRICE_LEVEL_MODERATE',
    priceLabel: '₹₹ · Sample ~₹390 for one',
    deliveryEstimate: 'Demo estimate: 30–38 min',
    servesVegetarianFood: true,
    matchReason: 'Sample coastal biryani and traditional filter coffee spot.',
    source: 'demo',
    menuSource: 'demo',
    menu: [...BIRYANI_MENU.slice(0, 3), ...SOUTH_INDIAN_MENU.slice(0, 2), ...BIRYANI_MENU.slice(4)],
  },
];
