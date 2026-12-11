export type ProductCategory = 'protein-bars' | 'energy-bars' | 'bundles' | 'subscription';

export interface PackOption {
  id: string;
  label: string;
  barsCount: number;
  price: number;
  originalPrice: number;
  note?: string;
}

export interface NutritionProfile {
  servingSize: string;
  calories: number;
  protein: number;
  carbs: number;
  netCarbs: number;
  fiber: number;
  sugar: number;
  addedSugar: number;
  fat: number;
}

export interface Product {
  id: string;
  name: string;
  shortName: string;
  category: ProductCategory;
  categoryLabel: string;
  tagline: string;
  description: string;
  longDescription: string;
  price: number;
  originalPrice: number;
  image?: string;
  imageAlt: string;
  customVisual?: 'monthly-box';
  accentColor: string;
  highlightNote?: string;
  rating: number;
  reviewCount: number;
  stock: number;
  isCustomizableBox?: boolean;
  nutrition: NutritionProfile;
  ingredients: string[];
  allergens: string[];
  dietary: string[];
  packOptions: PackOption[];
  isHidden?: boolean;
  isCustom?: boolean;
}

export interface PromoOffer {
  code: string;
  discountPercent: number;
  minOrder: number;
  label: string;
  active: boolean;
}

export interface ReviewItem {
  id: string;
  author: string;
  role: string;
  city: string;
  productPurchased: string;
  rating: number;
  quote: string;
  outcome: string;
}

export interface CraftPillar {
  index: string;
  title: string;
  description: string;
  proof: string;
}

const assetPath = (relativePath: string) =>
  `${import.meta.env.BASE_URL}${relativePath.replace(/^\//, '')}`;

export function resolveProductImage(rawImage?: string): string | undefined {
  if (!rawImage) return undefined;
  const trimmed = rawImage.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return undefined;
  }
  const normalized = trimmed.replace(/^\/Clean-Protein-Bars\//, '').replace(/^\//, '');
  return assetPath(normalized);
}

export const PRESET_PRODUCT_IMAGES: { label: string; path: string }[] = [
  { label: 'Dark Chocolate Bar', path: 'src/assets/images/bar_dark_chocolate_1796907740932.jpg' },
  { label: 'Peanut Butter Bar', path: 'src/assets/images/bar_peanut_butter_1796907739843.jpg' },
  { label: 'Cookies & Cream Bar', path: 'src/assets/images/bar_cookies_cream_1796907739050.jpg' },
  { label: 'Mixed Berry Bar', path: 'src/assets/images/bar_mixed_berry_1796907740822.jpg' },
  { label: 'Variety Pack Box', path: 'src/assets/images/bundle_variety_box_1796907747369.jpg' },
];

export const HERO_IMAGE = assetPath('src/assets/images/hero_snackergy_bars_1796907736450.jpg');

export const SNACKERGY_PRODUCTS: Product[] = [
  {
    id: 'protein-crunch-dark-chocolate',
    name: 'Protein Crunch — Dark Chocolate',
    shortName: 'Dark Chocolate',
    category: 'protein-bars',
    categoryLabel: 'Protein Bar',
    tagline: '70% single-origin cocoa, roasted almonds, Himalayan pink salt',
    description:
      'Rich 70% dark chocolate meets crunchy whole almonds and 20g clean plant protein. Sweetened only with dates and monk fruit.',
    longDescription:
      'Our flagship bar crafted for serious daily nutrition without chalky aftertastes. We fold whole slow-roasted California almonds into 70% dark chocolate, European pea protein isolate, and velvety Medjool dates, finished with flaky Himalayan pink salt.',
    price: 249,
    originalPrice: 299,
    image: assetPath('src/assets/images/bar_dark_chocolate_1796907740932.jpg'),
    imageAlt: 'Halved Snackergy 70% Dark Chocolate Almond protein bar on warm alabaster stone',
    accentColor: '#3B2820',
    highlightNote: 'Bestseller',
    rating: 4.9,
    reviewCount: 342,
    stock: 48,
    nutrition: {
      servingSize: '60g',
      calories: 220,
      protein: 20,
      carbs: 18,
      netCarbs: 3,
      fiber: 6,
      sugar: 2,
      addedSugar: 0,
      fat: 11,
    },
    ingredients: [
      'Pea protein isolate',
      '70% dark chocolate (cocoa mass, cocoa butter)',
      'Whole roasted almonds',
      'Medjool dates',
      'Chicory root prebiotic fiber',
      'Cocoa butter',
      'Monk fruit extract',
      'Himalayan pink salt',
      'Madagascar vanilla bean',
    ],
    allergens: ['Almonds. Crafted in a facility that handles peanuts and dairy.'],
    dietary: ['100% Plant-Based', 'Gluten-Free', 'Zero Added Sugar', 'Soy-Free'],
    packOptions: [
      { id: 'single', label: 'Single Bar (60g)', barsCount: 1, price: 249, originalPrice: 299 },
      { id: 'box-6', label: 'Box of 6', barsCount: 6, price: 1299, originalPrice: 1794, note: 'Save 28%' },
      { id: 'box-12', label: 'Box of 12', barsCount: 12, price: 2399, originalPrice: 3588, note: 'Save 33%' },
    ],
  },
  {
    id: 'protein-crunch-peanut-butter',
    name: 'Protein Crunch — Peanut Butter',
    shortName: 'Peanut Butter',
    category: 'protein-bars',
    categoryLabel: 'Protein Bar',
    tagline: 'Stone-ground peanut butter, dark chocolate drizzle, roasted crunch',
    description:
      'Real stone-ground peanut butter, dry-roasted peanut nibs, and 20g whey isolate protein with a crisp dark cocoa drizzle.',
    longDescription:
      'No peanut flavourings or palm oil—just freshly ground Saurashtra peanuts blended with cold-filtered whey protein isolate, dates, and a ribbon of 70% dark chocolate. Delivers 20g complete protein with a rich, fudgy bite.',
    price: 249,
    originalPrice: 299,
    image: assetPath('src/assets/images/bar_peanut_butter_1796907739843.jpg'),
    imageAlt: 'Halved Snackergy Peanut Butter protein bar drizzled with dark chocolate on stone pedestal',
    accentColor: '#9C5E23',
    highlightNote: '20g Whey Isolate',
    rating: 4.8,
    reviewCount: 289,
    stock: 36,
    nutrition: {
      servingSize: '60g',
      calories: 240,
      protein: 20,
      carbs: 19,
      netCarbs: 4,
      fiber: 5,
      sugar: 3,
      addedSugar: 0,
      fat: 13,
    },
    ingredients: [
      'Cold-filtered whey protein isolate',
      'Stone-ground peanut butter (peanuts, sea salt)',
      'Dry-roasted crushed peanuts',
      'Dates',
      'Chicory root fiber',
      '70% dark chocolate drizzle',
      'Monk fruit extract',
      'Sea salt',
    ],
    allergens: ['Peanuts, Milk (Whey). May contain traces of tree nuts.'],
    dietary: ['Vegetarian', 'Gluten-Free', 'Zero Added Sugar', 'No Palm Oil'],
    packOptions: [
      { id: 'single', label: 'Single Bar (60g)', barsCount: 1, price: 249, originalPrice: 299 },
      { id: 'box-6', label: 'Box of 6', barsCount: 6, price: 1299, originalPrice: 1794, note: 'Save 28%' },
      { id: 'box-12', label: 'Box of 12', barsCount: 12, price: 2399, originalPrice: 3588, note: 'Save 33%' },
    ],
  },
  {
    id: 'protein-crunch-cookies-cream',
    name: 'Protein Crunch — Cookies & Cream',
    shortName: 'Cookies & Cream',
    category: 'protein-bars',
    categoryLabel: 'Protein Bar',
    tagline: 'Crisp dark cocoa cookie crumble, vanilla bean cream, 20g protein',
    description:
      'Crunchy almond-flour cocoa cookies folded into a smooth vanilla bean protein core. Dessert texture with clean workout macros.',
    longDescription:
      'Baked in-house almond-flour cocoa cookie pieces layered over a whipped vanilla whey protein core and finished with cocoa-butter white chocolate ribbons. 20g protein, 4g net carbs, and zero maltitol or sugar alcohols.',
    price: 249,
    originalPrice: 299,
    image: assetPath('src/assets/images/bar_cookies_cream_1796907739050.jpg'),
    imageAlt: 'Halved Snackergy Cookies and Cream protein bar topped with cocoa cookie crumble',
    accentColor: '#2E2B2A',
    highlightNote: 'New Release',
    rating: 4.9,
    reviewCount: 167,
    stock: 29,
    nutrition: {
      servingSize: '60g',
      calories: 235,
      protein: 20,
      carbs: 20,
      netCarbs: 4,
      fiber: 6,
      sugar: 3,
      addedSugar: 0,
      fat: 12,
    },
    ingredients: [
      'Cold-filtered whey protein isolate',
      'Almond flour',
      'House-baked cocoa cookie pieces (almond flour, Dutch cocoa, monk fruit)',
      'Cocoa butter white drizzle',
      'Dates',
      'Chicory root prebiotic fiber',
      'Natural Madagascar vanilla',
    ],
    allergens: ['Milk (Whey), Almonds. May contain traces of peanuts.'],
    dietary: ['Vegetarian', 'Gluten-Free', 'No Sugar Alcohols', 'Soy-Free'],
    packOptions: [
      { id: 'single', label: 'Single Bar (60g)', barsCount: 1, price: 249, originalPrice: 299 },
      { id: 'box-6', label: 'Box of 6', barsCount: 6, price: 1299, originalPrice: 1794, note: 'Save 28%' },
      { id: 'box-12', label: 'Box of 12', barsCount: 12, price: 2399, originalPrice: 3588, note: 'Save 33%' },
    ],
  },
  {
    id: 'energy-boost-mixed-berry',
    name: 'Energy Boost — Mixed Berry',
    shortName: 'Mixed Berry',
    category: 'energy-bars',
    categoryLabel: 'Energy Bar',
    tagline: 'Freeze-dried strawberries, blueberries, raspberries, rolled oats & chia',
    description:
      'Real ruby freeze-dried berries, gluten-free oats, roasted almonds, and 10g plant protein for clean afternoon or pre-run fuel.',
    longDescription:
      'Built for sustained endurance without caffeine jitters. Packed with real freeze-dried Mahabaleshwar strawberries, wild blueberries, raspberries, chia seeds, and slow-release oats for 8g gut-friendly fiber and steady natural energy.',
    price: 199,
    originalPrice: 249,
    image: assetPath('src/assets/images/bar_mixed_berry_1796907740822.jpg'),
    imageAlt: 'Halved Snackergy Mixed Berry oat and almond energy bar with fresh berries',
    accentColor: '#8F2D46',
    highlightNote: '8g Fiber · Vegan',
    rating: 4.7,
    reviewCount: 214,
    stock: 54,
    nutrition: {
      servingSize: '55g',
      calories: 210,
      protein: 10,
      carbs: 28,
      netCarbs: 20,
      fiber: 8,
      sugar: 11,
      addedSugar: 0,
      fat: 8,
    },
    ingredients: [
      'Gluten-free rolled oats',
      'Freeze-dried strawberries, blueberries & raspberries',
      'Almond butter',
      'Pea protein isolate',
      'Dates',
      'Organic chia seeds',
      'Pumpkin seeds',
      'Chicory root fiber',
      'Fresh lemon zest',
    ],
    allergens: ['Almonds, Gluten-Free Oats. May contain traces of peanuts.'],
    dietary: ['100% Plant-Based', 'Gluten-Free', 'Dairy-Free', 'Zero Caffeine'],
    packOptions: [
      { id: 'single', label: 'Single Bar (55g)', barsCount: 1, price: 199, originalPrice: 249 },
      { id: 'box-6', label: 'Box of 6', barsCount: 6, price: 1049, originalPrice: 1494, note: 'Save 30%' },
      { id: 'box-12', label: 'Box of 12', barsCount: 12, price: 1899, originalPrice: 2988, note: 'Save 36%' },
    ],
  },
  {
    id: 'variety-pack-8',
    name: 'Taster Variety Pack — 8 Bars',
    shortName: 'Variety 8-Pack',
    category: 'bundles',
    categoryLabel: 'Bundle',
    tagline: '2 of every signature flavor in a gift-ready matte collector box',
    description:
      'Discover your daily favorite: 2 Dark Chocolate, 2 Peanut Butter, 2 Cookies & Cream, and 2 Mixed Berry bars. Includes free shipping.',
    longDescription:
      'Our curated introduction to Snackergy. Eight freshly pressed bars housed in a plastic-free matte teal keepsake box—ideal for trying every texture from 20g post-workout protein crunch to 10g berry endurance energy. Ships free pan-India.',
    price: 1599,
    originalPrice: 1992,
    image: assetPath('src/assets/images/bundle_variety_box_1796907747369.jpg'),
    imageAlt: 'Open matte teal Snackergy Variety Pack box with eight wrapped protein bars',
    accentColor: '#007A6E',
    highlightNote: 'Free Shipping',
    rating: 4.9,
    reviewCount: 263,
    stock: 22,
    nutrition: {
      servingSize: '8 × 55–60g',
      calories: 226,
      protein: 18,
      carbs: 21,
      netCarbs: 7,
      fiber: 6,
      sugar: 4,
      addedSugar: 0,
      fat: 11,
    },
    ingredients: [
      '2× Protein Crunch — Dark Chocolate (20g protein)',
      '2× Protein Crunch — Peanut Butter (20g protein)',
      '2× Protein Crunch — Cookies & Cream (20g protein)',
      '2× Energy Boost — Mixed Berry (10g protein)',
    ],
    allergens: ['Contains Almonds, Peanuts, Milk (in Peanut Butter & Cookies & Cream), Oats.'],
    dietary: ['Zero Added Sugar', 'Gluten-Free', 'No Preservatives', 'Small-Batch Fresh'],
    packOptions: [
      { id: 'box-8', label: '8-Bar Variety Box', barsCount: 8, price: 1599, originalPrice: 1992, note: 'Save 20%' },
      { id: 'box-16', label: '16-Bar Double Box', barsCount: 16, price: 2999, originalPrice: 3984, note: 'Save 25%' },
    ],
  },
  {
    id: 'monthly-club-12',
    name: 'Build Your Monthly Box — 12 Bars',
    shortName: 'Monthly 12-Bar Box',
    category: 'subscription',
    categoryLabel: 'Subscribe & Save',
    tagline: 'Pick your exact 12-bar mix · Save 33% with free express shipping',
    description:
      'Customize all 12 bars across our 4 signature flavors. Freshly dispatched every 30 days—pause, swap flavors, or cancel anytime.',
    longDescription:
      'Designed for consistent training and busy workweeks. Build your exact 12-bar ratio right here, lock in 33% off retail pricing forever, and enjoy priority access to seasonal micro-batch drops with zero shipping fees.',
    price: 1999,
    originalPrice: 2988,
    imageAlt: 'Snackergy Custom Monthly 12-Bar Box packaging preview',
    customVisual: 'monthly-box',
    accentColor: '#007A6E',
    highlightNote: 'Save 33%',
    rating: 4.9,
    reviewCount: 418,
    stock: 100,
    isCustomizableBox: true,
    nutrition: {
      servingSize: '12 × 55–60g',
      calories: 226,
      protein: 19,
      carbs: 20,
      netCarbs: 5,
      fiber: 6,
      sugar: 3,
      addedSugar: 0,
      fat: 11,
    },
    ingredients: [
      'Choose any combination of 12 bars from Dark Chocolate, Peanut Butter, Cookies & Cream, and Mixed Berry.',
      'Pressed within 7 days of dispatch at our FSSAI-certified Bengaluru kitchen.',
    ],
    allergens: ['Depends on your chosen flavor mix. 100% plant-based combinations available.'],
    dietary: ['Customizable Mix', 'Free Shipping Forever', 'Pause or Cancel Anytime'],
    packOptions: [
      { id: 'monthly-12', label: 'Every 30 Days (12 Bars)', barsCount: 12, price: 1999, originalPrice: 2988, note: 'Save 33%' },
      { id: 'onetime-12', label: 'One-Time Custom 12-Pack', barsCount: 12, price: 2299, originalPrice: 2988, note: 'Save 23%' },
    ],
  },
];

export const CRAFT_PILLARS: CraftPillar[] = [
  {
    index: '01',
    title: 'Whole foods you can actually see',
    description:
      'Break open any bar and you see whole roasted almonds, crushed peanuts, and freeze-dried berries—never mystery protein paste or palm-oil coatings.',
    proof: 'Max 9 whole-food ingredients per bar',
  },
  {
    index: '02',
    title: 'Zero added sugar or sugar alcohols',
    description:
      'No maltitol, erythritol bloating, or sucralose aftertaste. Every bar is gently sweetened with whole Medjool dates and pure monk fruit extract.',
    proof: '0g refined sugar · 0g maltitol',
  },
  {
    index: '03',
    title: 'Small-batch fresh in India',
    description:
      'Pressed weekly in temperature-controlled batches in Bengaluru and dispatched direct to your door—never sitting in a distributor warehouse for months.',
    proof: 'Dispatched within 7 days of pressing',
  },
  {
    index: '04',
    title: 'Lab-verified protein & clean wrappers',
    description:
      'Every production batch is independently NABL lab-tested for protein accuracy and heavy metals, sealed in recyclable, plastic-free outer cartons.',
    proof: '100% batch-tested protein accuracy',
  },
];

export const VERIFIED_REVIEWS: ReviewItem[] = [
  {
    id: 'rev-1',
    author: 'Rohan Deshmukh',
    role: 'Marathon Runner & Product Lead',
    city: 'Pune',
    productPurchased: 'Protein Crunch — Dark Chocolate',
    rating: 5,
    quote:
      'I used to skip protein bars because every Indian brand tasted like chalky caramel or wrecked my stomach with maltitol. Switched to Snackergy Dark Chocolate three months ago—tastes like a proper dark chocolate nut bark and keeps me full through 10 km morning runs.',
    outcome: 'Replaced daily sugary snacks · 3rd monthly box',
  },
  {
    id: 'rev-2',
    author: 'Ananya Nair',
    role: 'Strength Coach',
    city: 'Bengaluru',
    productPurchased: 'Taster Variety Pack — 8 Bars',
    rating: 5,
    quote:
      'My clients always ask for a clean 20g protein option they can keep in an office bag. The Peanut Butter and Cookies & Cream bars hit macro targets without hidden syrups, and the whole roasted nuts actually give you a real crunch.',
    outcome: 'Recommended to 40+ training clients',
  },
  {
    id: 'rev-3',
    author: 'Kabir Malhotra',
    role: 'Architect',
    city: 'Gurugram',
    productPurchased: 'Energy Boost — Mixed Berry',
    rating: 5,
    quote:
      'Afternoon meetings used to mean two extra espressos and biscuits. Half an hour after eating the Mixed Berry bar I get steady energy without a caffeine crash, and you can genuinely taste the tart freeze-dried strawberries.',
    outcome: 'Cut afternoon caffeine in half in 2 weeks',
  },
];

export const NEW_CUSTOMER_PROMO_CODE = 'WELCOME20';

export const PROMO_CODES: Record<string, { discountPercent: number; minOrder: number; label: string }> = {
  WELCOME20: {
    discountPercent: 20,
    minOrder: 0,
    label: '20% off — New customer welcome offer',
  },
  FIRST10: { discountPercent: 10, minOrder: 0, label: '10% welcome discount' },
  SNACK20: { discountPercent: 20, minOrder: 1499, label: '20% off orders above ₹1,499' },
};

export const DEFAULT_PROMO_OFFERS: PromoOffer[] = Object.entries(PROMO_CODES).map(
  ([code, rule]) => ({
    code,
    discountPercent: rule.discountPercent,
    minOrder: rule.minOrder,
    label: rule.label,
    active: true,
  })
);

export const FREE_SHIPPING_THRESHOLD = 999;
export const STANDARD_SHIPPING_FEE = 79;

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}
