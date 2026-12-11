export interface WarehouseLocation {
  id: string;
  name: string;
  city: string;
  pinCode: string;
  cutoffHour: number; // 0-23 IST dispatch cutoff
  active: boolean;
  /** Optional per-product stock overrides at this WH (productId -> units; 0 = Out of Stock at this WH). Missing key uses product catalog stock. */
  inventory?: Record<string, number>;
}

export interface WarehouseSettingsConfig {
  warehouses: WarehouseLocation[];
  /** When true (default), if an item is out of stock at the nearest WH, automatically fulfills from the next-nearest active WH that has stock. When false, strictly enforces nearest-WH stock only. */
  crossWhFallback: boolean;
}

export interface DeliveryEstimate {
  customerPinCode: string;
  customerCityHint: string | null;
  nearestWarehouse: WarehouseLocation;
  distanceKm: number;
  days: number;
  hours: number;
  totalHours: number;
  formattedEta: string; // e.g., "4 hrs" or "1 day 6 hrs" or "2 days 12 hrs"
  shortEta: string; // e.g., "4 hrs" or "1d 6h"
  expectedDateLabel: string; // e.g., "Today by 7 PM" or "Sat, 13 Dec"
  zoneLabel: string; // e.g., "Hyperlocal Express" | "Same-City Express" | "Regional Fast" | "Pan-India Express"
}

export interface RankedWarehouseOption {
  warehouse: WarehouseLocation;
  estimate: DeliveryEstimate;
  stock: number;
  rank: number; // 1 = earliest/nearest, 2 = 2nd nearest, etc.
  selected: boolean;
}

export interface ProductAvailabilityResult {
  available: boolean;
  inNearestWh: boolean;
  routedFromAlternateWh: boolean;
  /** 1 = earliest/nearest WH, 2 = 2nd nearest WH, 3 = 3rd nearest WH, etc. Null if unavailable or no PIN entered. */
  fulfillmentRank: number | null;
  stockCount: number;
  servingEstimate: DeliveryEstimate | null;
  nearestEstimate: DeliveryEstimate | null;
  rankedOptions: RankedWarehouseOption[];
}

export function formatWarehouseRankLabel(rank: number | null): string {
  if (!rank || rank <= 1) return 'Earliest WH';
  if (rank === 2) return '2nd nearest WH';
  if (rank === 3) return '3rd nearest WH';
  return `${rank}th nearest WH`;
}

export const DEFAULT_WAREHOUSES: WarehouseLocation[] = [
  {
    id: 'wh-blr-main',
    name: 'Bengaluru Main Kitchen & WH',
    city: 'Bengaluru',
    pinCode: '560038',
    cutoffHour: 18,
    active: true,
    inventory: {},
  },
];

export const DEFAULT_WAREHOUSE_SETTINGS: WarehouseSettingsConfig = {
  warehouses: DEFAULT_WAREHOUSES,
  crossWhFallback: true,
};

interface GeoPinPoint {
  city: string;
  lat: number;
  lng: number;
}

// High-precision 3-digit Indian metro/major city PIN prefixes
const PIN_PREFIX_3: Record<string, GeoPinPoint> = {
  '110': { city: 'New Delhi', lat: 28.6139, lng: 77.209 },
  '121': { city: 'Faridabad', lat: 28.4089, lng: 77.3178 },
  '122': { city: 'Gurugram', lat: 28.4595, lng: 77.0266 },
  '141': { city: 'Ludhiana', lat: 30.901, lng: 75.8573 },
  '143': { city: 'Amritsar', lat: 31.634, lng: 74.8723 },
  '144': { city: 'Jalandhar', lat: 31.326, lng: 75.5762 },
  '160': { city: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
  '201': { city: 'Noida / Ghaziabad', lat: 28.5355, lng: 77.391 },
  '208': { city: 'Kanpur', lat: 26.4499, lng: 80.3319 },
  '221': { city: 'Varanasi', lat: 25.3176, lng: 82.9739 },
  '226': { city: 'Lucknow', lat: 26.8467, lng: 80.9462 },
  '248': { city: 'Dehradun', lat: 30.3165, lng: 78.0322 },
  '282': { city: 'Agra', lat: 27.1767, lng: 78.0081 },
  '302': { city: 'Jaipur', lat: 26.9124, lng: 75.7873 },
  '313': { city: 'Udaipur', lat: 24.5854, lng: 73.7125 },
  '324': { city: 'Kota', lat: 25.2138, lng: 75.8648 },
  '342': { city: 'Jodhpur', lat: 26.2389, lng: 73.0243 },
  '360': { city: 'Rajkot', lat: 22.3039, lng: 70.8022 },
  '380': { city: 'Ahmedabad', lat: 23.0225, lng: 72.5714 },
  '382': { city: 'Gandhinagar', lat: 23.2156, lng: 72.6369 },
  '390': { city: 'Vadodara', lat: 22.3072, lng: 73.1812 },
  '395': { city: 'Surat', lat: 21.1702, lng: 72.8311 },
  '400': { city: 'Mumbai', lat: 19.076, lng: 72.8777 },
  '401': { city: 'Thane / Vasai', lat: 19.2183, lng: 72.9781 },
  '403': { city: 'Goa', lat: 15.4909, lng: 73.8278 },
  '410': { city: 'Navi Mumbai', lat: 19.033, lng: 73.0297 },
  '411': { city: 'Pune', lat: 18.5204, lng: 73.8567 },
  '422': { city: 'Nashik', lat: 19.9975, lng: 73.7898 },
  '440': { city: 'Nagpur', lat: 21.1458, lng: 79.0882 },
  '452': { city: 'Indore', lat: 22.7196, lng: 75.8577 },
  '462': { city: 'Bhopal', lat: 23.2599, lng: 77.4126 },
  '474': { city: 'Gwalior', lat: 26.2183, lng: 78.1828 },
  '482': { city: 'Jabalpur', lat: 23.1815, lng: 79.9864 },
  '492': { city: 'Raipur', lat: 21.2514, lng: 81.6296 },
  '500': { city: 'Hyderabad', lat: 17.385, lng: 78.4867 },
  '520': { city: 'Vijayawada', lat: 16.5062, lng: 80.648 },
  '530': { city: 'Visakhapatnam', lat: 17.6868, lng: 83.2185 },
  '560': { city: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
  '562': { city: 'Bengaluru Rural', lat: 13.15, lng: 77.62 },
  '570': { city: 'Mysuru', lat: 12.2958, lng: 76.6394 },
  '575': { city: 'Mangaluru', lat: 12.9141, lng: 74.856 },
  '580': { city: 'Hubballi', lat: 15.3647, lng: 75.124 },
  '600': { city: 'Chennai', lat: 13.0827, lng: 80.2707 },
  '605': { city: 'Puducherry', lat: 11.9416, lng: 79.8083 },
  '625': { city: 'Madurai', lat: 9.9252, lng: 78.1198 },
  '641': { city: 'Coimbatore', lat: 11.0168, lng: 76.9558 },
  '682': { city: 'Kochi', lat: 9.9312, lng: 76.2673 },
  '695': { city: 'Thiruvananthapuram', lat: 8.5241, lng: 76.9366 },
  '700': { city: 'Kolkata', lat: 22.5726, lng: 88.3639 },
  '711': { city: 'Howrah', lat: 22.5958, lng: 88.2636 },
  '734': { city: 'Siliguri', lat: 26.7271, lng: 88.3953 },
  '744': { city: 'Port Blair', lat: 11.6234, lng: 92.7265 },
  '751': { city: 'Bhubaneswar', lat: 20.2961, lng: 85.8245 },
  '781': { city: 'Guwahati', lat: 26.1445, lng: 91.7362 },
  '800': { city: 'Patna', lat: 25.5941, lng: 85.1376 },
  '831': { city: 'Jamshedpur', lat: 22.8046, lng: 86.2029 },
  '834': { city: 'Ranchi', lat: 23.3441, lng: 85.3096 },
};

// 2-digit Indian Postal Circle centroids (covers all remaining PINs across India 11-85)
const PIN_PREFIX_2: Record<string, GeoPinPoint> = {
  '11': { city: 'Delhi NCR', lat: 28.6139, lng: 77.209 },
  '12': { city: 'Haryana', lat: 29.0588, lng: 76.0856 },
  '13': { city: 'Haryana', lat: 29.6857, lng: 76.9905 },
  '14': { city: 'Punjab', lat: 31.1471, lng: 75.3412 },
  '15': { city: 'Punjab', lat: 30.211, lng: 74.9455 },
  '16': { city: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
  '17': { city: 'Himachal Pradesh', lat: 31.1048, lng: 77.1734 },
  '18': { city: 'Jammu', lat: 32.7266, lng: 74.857 },
  '19': { city: 'Kashmir / Ladakh', lat: 34.0837, lng: 74.7973 },
  '20': { city: 'Western UP', lat: 27.8974, lng: 78.088 },
  '21': { city: 'Prayagraj Region', lat: 25.4358, lng: 81.8463 },
  '22': { city: 'Central UP', lat: 26.8467, lng: 80.9462 },
  '23': { city: 'Eastern UP', lat: 25.3176, lng: 82.9739 },
  '24': { city: 'Uttarakhand / Rohilkhand', lat: 29.2183, lng: 79.513 },
  '25': { city: 'Meerut Region', lat: 28.9845, lng: 77.7064 },
  '26': { city: 'Kumaon / Terai', lat: 28.8386, lng: 79.4832 },
  '27': { city: 'Gorakhpur Region', lat: 26.7606, lng: 83.3732 },
  '28': { city: 'Agra / Jhansi Region', lat: 26.4499, lng: 78.573 },
  '30': { city: 'Jaipur Region', lat: 26.9124, lng: 75.7873 },
  '31': { city: 'Southern Rajasthan', lat: 24.5854, lng: 73.7125 },
  '32': { city: 'Kota Region', lat: 25.2138, lng: 75.8648 },
  '33': { city: 'Bikaner / Sikar', lat: 28.0229, lng: 73.3119 },
  '34': { city: 'Western Rajasthan', lat: 26.2389, lng: 73.0243 },
  '36': { city: 'Saurashtra', lat: 22.3039, lng: 70.8022 },
  '37': { city: 'Kutch', lat: 23.242, lng: 69.6669 },
  '38': { city: 'Ahmedabad Region', lat: 23.0225, lng: 72.5714 },
  '39': { city: 'South Gujarat', lat: 21.1702, lng: 72.8311 },
  '40': { city: 'Mumbai / Konkan', lat: 19.076, lng: 72.8777 },
  '41': { city: 'Pune / Western MH', lat: 18.5204, lng: 73.8567 },
  '42': { city: 'North Maharashtra', lat: 20.5, lng: 74.5 },
  '43': { city: 'Marathwada', lat: 19.8762, lng: 75.3433 },
  '44': { city: 'Vidarbha', lat: 21.1458, lng: 79.0882 },
  '45': { city: 'Indore / Malwa', lat: 22.7196, lng: 75.8577 },
  '46': { city: 'Bhopal Region', lat: 23.2599, lng: 77.4126 },
  '47': { city: 'Gwalior / Chambal', lat: 26.2183, lng: 78.1828 },
  '48': { city: 'Jabalpur / Mahakoshal', lat: 23.1815, lng: 79.9864 },
  '49': { city: 'Chhattisgarh', lat: 21.2514, lng: 81.6296 },
  '50': { city: 'Telangana', lat: 17.385, lng: 78.4867 },
  '51': { city: 'Rayalaseema', lat: 14.6819, lng: 77.6006 },
  '52': { city: 'Coastal Andhra', lat: 16.5062, lng: 80.648 },
  '53': { city: 'North Andhra', lat: 17.6868, lng: 83.2185 },
  '56': { city: 'Bengaluru Region', lat: 12.9716, lng: 77.5946 },
  '57': { city: 'South Karnataka', lat: 12.6, lng: 75.8 },
  '58': { city: 'North Karnataka', lat: 15.8497, lng: 75.7 },
  '59': { city: 'Belagavi Region', lat: 15.8497, lng: 74.4977 },
  '60': { city: 'Chennai Region', lat: 13.0827, lng: 80.2707 },
  '61': { city: 'Cauvery Delta', lat: 10.787, lng: 79.1378 },
  '62': { city: 'South Tamil Nadu', lat: 9.9252, lng: 78.1198 },
  '63': { city: 'Salem / Vellore', lat: 11.6643, lng: 78.146 },
  '64': { city: 'Coimbatore Region', lat: 11.0168, lng: 76.9558 },
  '67': { city: 'Malabar', lat: 11.2588, lng: 75.7804 },
  '68': { city: 'Central Kerala', lat: 9.9312, lng: 76.2673 },
  '69': { city: 'South Kerala', lat: 8.5241, lng: 76.9366 },
  '70': { city: 'Kolkata Region', lat: 22.5726, lng: 88.3639 },
  '71': { city: 'South Bengal', lat: 23.2324, lng: 87.8615 },
  '72': { city: 'West Bengal', lat: 22.4257, lng: 87.3199 },
  '73': { city: 'North Bengal / Sikkim', lat: 26.7271, lng: 88.3953 },
  '74': { city: 'East Bengal / Islands', lat: 22.8, lng: 88.6 },
  '75': { city: 'Coastal Odisha', lat: 20.2961, lng: 85.8245 },
  '76': { city: 'Western Odisha', lat: 20.9, lng: 83.9 },
  '77': { city: 'North Odisha', lat: 21.9, lng: 84.9 },
  '78': { city: 'Assam', lat: 26.1445, lng: 91.7362 },
  '79': { city: 'North-East India', lat: 25.5788, lng: 92.8933 },
  '80': { city: 'Patna Region', lat: 25.5941, lng: 85.1376 },
  '81': { city: 'Bhagalpur Region', lat: 25.2425, lng: 86.9842 },
  '82': { city: 'Gaya / Dhanbad', lat: 24.4, lng: 85.6 },
  '83': { city: 'Jharkhand', lat: 23.3441, lng: 85.3096 },
  '84': { city: 'North Bihar', lat: 26.1209, lng: 85.3647 },
  '85': { city: 'East Bihar', lat: 25.7771, lng: 87.4753 },
};

const REMOTE_PREFIXES = ['19', '79', '744'];

export function isValidIndianPinCode(pin: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pin.trim());
}

export function resolvePinGeo(pinCode: string): GeoPinPoint | null {
  const clean = pinCode.replace(/\D/g, '');
  if (clean.length !== 6) return null;
  const p3 = clean.slice(0, 3);
  if (PIN_PREFIX_3[p3]) return PIN_PREFIX_3[p3];
  const p2 = clean.slice(0, 2);
  if (PIN_PREFIX_2[p2]) return PIN_PREFIX_2[p2];
  return null;
}

export function inferCityFromPinCode(pinCode: string): string | null {
  return resolvePinGeo(pinCode)?.city ?? null;
}

export function findNearestIndianPinByCoordsOrCity(
  lat?: number | null,
  lng?: number | null,
  cityName?: string | null
): { pinCode: string; city: string } | null {
  // 1. Try direct city name match against major 3-digit metro/city prefixes
  if (cityName && cityName.trim().length >= 3) {
    const normalized = cityName.trim().toLowerCase();
    for (const [prefix3, geo] of Object.entries(PIN_PREFIX_3)) {
      const geoCity = geo.city.toLowerCase();
      if (geoCity.includes(normalized) || normalized.includes(geoCity.split('/')[0].trim())) {
        return { pinCode: `${prefix3}001`, city: geo.city };
      }
    }
  }

  // 2. Fall back to closest geographic centroid within India
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 6 &&
    lat <= 38 &&
    lng >= 67 &&
    lng <= 98
  ) {
    let bestPin: string | null = null;
    let bestCity: string | null = null;
    let bestDist = Infinity;

    for (const [prefix3, geo] of Object.entries(PIN_PREFIX_3)) {
      const d = haversineKm(lat, lng, geo.lat, geo.lng);
      if (d < bestDist) {
        bestDist = d;
        bestPin = `${prefix3}001`;
        bestCity = geo.city;
      }
    }
    for (const [prefix2, geo] of Object.entries(PIN_PREFIX_2)) {
      const d = haversineKm(lat, lng, geo.lat, geo.lng);
      if (d < bestDist) {
        bestDist = d;
        bestPin = `${prefix2}0001`;
        bestCity = geo.city;
      }
    }

    if (bestPin && bestCity) {
      return { pinCode: bestPin, city: bestCity };
    }
  }

  return null;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function getCurrentIstHour(now: Date): number {
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const istMinutes = (utcMinutes + 330) % (24 * 60);
  return Math.floor(istMinutes / 60);
}

export function formatDaysAndHours(totalHours: number): {
  days: number;
  hours: number;
  formattedEta: string;
  shortEta: string;
} {
  const clamped = Math.max(2, Math.round(totalHours));
  const days = Math.floor(clamped / 24);
  const hours = clamped % 24;

  const dayPart = days > 0 ? `${days} ${days === 1 ? 'day' : 'days'}` : '';
  const hourPart = hours > 0 ? `${hours} ${hours === 1 ? 'hr' : 'hrs'}` : '';

  const formattedEta =
    dayPart && hourPart
      ? `${dayPart} ${hourPart}`
      : dayPart || hourPart || '4 hrs';

  const shortEta =
    days > 0 && hours > 0
      ? `${days}d ${hours}h`
      : days > 0
        ? `${days} ${days === 1 ? 'day' : 'days'}`
        : `${hours} hrs`;

  return { days, hours, formattedEta, shortEta };
}

function formatExpectedDateLabel(now: Date, totalHours: number): string {
  const etaDate = new Date(now.getTime() + totalHours * 3600 * 1000);
  const todayStr = now.toDateString();
  const tomorrow = new Date(now.getTime() + 24 * 3600 * 1000);
  const tomorrowStr = tomorrow.toDateString();

  const timeLabel = new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    hour12: true,
  })
    .format(etaDate)
    .toUpperCase();

  if (etaDate.toDateString() === todayStr) {
    return `Today by ${timeLabel}`;
  }
  if (etaDate.toDateString() === tomorrowStr) {
    return `Tomorrow by ${timeLabel}`;
  }
  const dateLabel = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(etaDate);
  return `By ${dateLabel}`;
}

function estimateSingleWarehouse(
  customerPin: string,
  warehouse: WarehouseLocation,
  now: Date
): DeliveryEstimate {
  const currentIstHour = getCurrentIstHour(now);
  const afterCutoff = currentIstHour >= warehouse.cutoffHour;
  // Hours until next morning 9 AM dispatch if ordered after WH cutoff
  const overnightDispatchWait = afterCutoff
    ? ((24 - currentIstHour) + 9) % 24 || 12
    : 0;

  const customerGeo = resolvePinGeo(customerPin);
  const warehouseGeo = resolvePinGeo(warehouse.pinCode);

  const sameExactPin = customerPin === warehouse.pinCode;
  const same3Prefix = customerPin.slice(0, 3) === warehouse.pinCode.slice(0, 3);
  const same2Prefix = customerPin.slice(0, 2) === warehouse.pinCode.slice(0, 2);
  const same1Zone = customerPin[0] === warehouse.pinCode[0];

  let distanceKm = 0;
  if (sameExactPin) {
    distanceKm = 0;
  } else if (same3Prefix) {
    const pinDiff = Math.abs(Number(customerPin.slice(3)) - Number(warehouse.pinCode.slice(3)));
    distanceKm = Math.max(4, Math.min(28, Math.round(4 + (pinDiff % 24))));
  } else if (customerGeo && warehouseGeo) {
    distanceKm = Math.max(
      15,
      haversineKm(customerGeo.lat, customerGeo.lng, warehouseGeo.lat, warehouseGeo.lng)
    );
  } else if (same2Prefix) {
    distanceKm = 95;
  } else if (same1Zone) {
    distanceKm = 320;
  } else {
    distanceKm = 1250;
  }

  const isRemote = REMOTE_PREFIXES.some((prefix) => customerPin.startsWith(prefix));

  let totalHours: number;
  let zoneLabel: string;

  if (sameExactPin) {
    totalHours = afterCutoff ? Math.max(12, overnightDispatchWait + 3) : 3;
    zoneLabel = 'Hyperlocal Express';
  } else if (same3Prefix || distanceKm <= 30) {
    totalHours = afterCutoff ? Math.max(14, overnightDispatchWait + 5) : 6;
    zoneLabel = 'Same-City Express';
  } else if (distanceKm <= 160 || same2Prefix) {
    totalHours = (afterCutoff ? 30 : 26) + Math.round(distanceKm / 40);
    zoneLabel = 'Regional Fast';
  } else if (distanceKm <= 480) {
    totalHours = (afterCutoff ? 44 : 38) + Math.round((distanceKm - 160) / 55);
    zoneLabel = 'State Express';
  } else if (isRemote) {
    totalHours = afterCutoff ? 132 : 126; // ~5 days 6 hrs
    zoneLabel = 'Extended Pan-India';
  } else if (distanceKm <= 1150) {
    totalHours = (afterCutoff ? 66 : 60) + Math.round((distanceKm - 480) / 85);
    zoneLabel = 'Air Express';
  } else {
    totalHours = (afterCutoff ? 90 : 84) + Math.min(24, Math.round((distanceKm - 1150) / 110));
    zoneLabel = 'Pan-India Express';
  }

  const { days, hours, formattedEta, shortEta } = formatDaysAndHours(totalHours);

  return {
    customerPinCode: customerPin,
    customerCityHint: customerGeo?.city ?? null,
    nearestWarehouse: warehouse,
    distanceKm,
    days,
    hours,
    totalHours,
    formattedEta,
    shortEta,
    expectedDateLabel: formatExpectedDateLabel(now, totalHours),
    zoneLabel,
  };
}

export function estimateDeliveryForPin(
  rawPinCode: string,
  warehouses: WarehouseLocation[],
  now: Date = new Date()
): DeliveryEstimate | null {
  const cleanPin = rawPinCode.replace(/\D/g, '');
  if (!isValidIndianPinCode(cleanPin)) return null;

  const activeWarehouses = warehouses.filter(
    (wh) => wh.active && isValidIndianPinCode(wh.pinCode)
  );
  const pool = activeWarehouses.length > 0 ? activeWarehouses : DEFAULT_WAREHOUSES;

  let best: DeliveryEstimate | null = null;
  for (const wh of pool) {
    const candidate = estimateSingleWarehouse(cleanPin, wh, now);
    if (
      !best ||
      candidate.totalHours < best.totalHours ||
      (candidate.totalHours === best.totalHours && candidate.distanceKm < best.distanceKm)
    ) {
      best = candidate;
    }
  }
  return best;
}

export function getWarehouseProductStock(
  warehouse: WarehouseLocation,
  product: { id: string; stock: number }
): number {
  if (
    warehouse.inventory &&
    Object.prototype.hasOwnProperty.call(warehouse.inventory, product.id)
  ) {
    const val = Number(warehouse.inventory[product.id]);
    return Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
  }
  return Math.max(0, Math.round(product.stock));
}

export function resolveProductAvailabilityForPin(
  product: { id: string; stock: number },
  rawPinCode: string,
  warehouses: WarehouseLocation[],
  crossWhFallback: boolean,
  now: Date = new Date()
): ProductAvailabilityResult {
  const activeWarehouses = warehouses.filter(
    (wh) => wh.active && isValidIndianPinCode(wh.pinCode)
  );
  const pool = activeWarehouses.length > 0 ? activeWarehouses : DEFAULT_WAREHOUSES;
  const cleanPin = rawPinCode.replace(/\D/g, '');

  // If shopper has not entered a PIN yet, check primary WH first, then next active WH with stock
  if (!isValidIndianPinCode(cleanPin)) {
    const primaryStock = getWarehouseProductStock(pool[0], product);
    if (primaryStock > 0) {
      return {
        available: true,
        inNearestWh: true,
        routedFromAlternateWh: false,
        fulfillmentRank: 1,
        stockCount: primaryStock,
        servingEstimate: null,
        nearestEstimate: null,
        rankedOptions: [],
      };
    }
    if (crossWhFallback) {
      const altIndex = pool.findIndex((wh) => getWarehouseProductStock(wh, product) > 0);
      if (altIndex >= 0) {
        return {
          available: true,
          inNearestWh: false,
          routedFromAlternateWh: true,
          fulfillmentRank: altIndex + 1,
          stockCount: getWarehouseProductStock(pool[altIndex], product),
          servingEstimate: null,
          nearestEstimate: null,
          rankedOptions: [],
        };
      }
    }
    return {
      available: false,
      inNearestWh: false,
      routedFromAlternateWh: false,
      fulfillmentRank: null,
      stockCount: 0,
      servingEstimate: null,
      nearestEstimate: null,
      rankedOptions: [],
    };
  }

  // Sort all active WHs by earliest delivery (lowest totalHours), then shortest distance
  const ranked = pool
    .map((wh) => ({
      wh,
      estimate: estimateSingleWarehouse(cleanPin, wh, now),
      stock: getWarehouseProductStock(wh, product),
    }))
    .sort(
      (a, b) =>
        a.estimate.totalHours - b.estimate.totalHours ||
        a.estimate.distanceKm - b.estimate.distanceKm
    );

  const nearest = ranked[0];
  let selectedIndex = -1;
  if (nearest.stock > 0) {
    selectedIndex = 0;
  } else if (crossWhFallback) {
    selectedIndex = ranked.findIndex((entry) => entry.stock > 0);
  }

  const rankedOptions: RankedWarehouseOption[] = ranked.map((entry, idx) => ({
    warehouse: entry.wh,
    estimate: entry.estimate,
    stock: entry.stock,
    rank: idx + 1,
    selected: idx === selectedIndex,
  }));

  if (selectedIndex >= 0) {
    const chosen = ranked[selectedIndex];
    return {
      available: true,
      inNearestWh: selectedIndex === 0,
      routedFromAlternateWh: selectedIndex > 0,
      fulfillmentRank: selectedIndex + 1,
      stockCount: chosen.stock,
      servingEstimate: chosen.estimate,
      nearestEstimate: nearest.estimate,
      rankedOptions,
    };
  }

  return {
    available: false,
    inNearestWh: false,
    routedFromAlternateWh: false,
    fulfillmentRank: null,
    stockCount: 0,
    servingEstimate: null,
    nearestEstimate: nearest.estimate,
    rankedOptions,
  };
}

export interface CartDeliverySummary {
  estimate: DeliveryEstimate;
  fulfillingWarehouses: WarehouseLocation[];
  usesAlternateWh: boolean;
}

export function estimateCartDeliveryForPin(
  productsInCart: { id: string; stock: number }[],
  rawPinCode: string,
  warehouses: WarehouseLocation[],
  crossWhFallback: boolean,
  now: Date = new Date()
): CartDeliverySummary | null {
  const baseNearest = estimateDeliveryForPin(rawPinCode, warehouses, now);
  if (!baseNearest) return null;
  if (productsInCart.length === 0) {
    return {
      estimate: baseNearest,
      fulfillingWarehouses: [baseNearest.nearestWarehouse],
      usesAlternateWh: false,
    };
  }

  let slowestEstimate: DeliveryEstimate | null = null;
  let usesAlternateWh = false;
  const whMap = new Map<string, WarehouseLocation>();

  for (const prod of productsInCart) {
    const avail = resolveProductAvailabilityForPin(
      prod,
      rawPinCode,
      warehouses,
      crossWhFallback,
      now
    );
    if (avail.available && avail.servingEstimate) {
      whMap.set(avail.servingEstimate.nearestWarehouse.id, avail.servingEstimate.nearestWarehouse);
      if (avail.routedFromAlternateWh) {
        usesAlternateWh = true;
      }
      if (
        !slowestEstimate ||
        avail.servingEstimate.totalHours > slowestEstimate.totalHours
      ) {
        slowestEstimate = avail.servingEstimate;
      }
    }
  }

  if (!slowestEstimate) {
    return {
      estimate: baseNearest,
      fulfillingWarehouses: [baseNearest.nearestWarehouse],
      usesAlternateWh: false,
    };
  }

  return {
    estimate: slowestEstimate,
    fulfillingWarehouses: Array.from(whMap.values()),
    usesAlternateWh,
  };
}

export interface ShipmentPlanInputItem {
  lineId: string;
  productId: string;
  name: string;
  shortName: string;
  packLabel: string;
  quantity: number;
}

export interface PlannedShipment {
  shipmentId: string;
  warehouseId: string;
  warehouseName: string;
  warehouseCity: string;
  warehousePinCode: string;
  etaLabel: string;
  expectedDateLabel: string;
  totalHours: number;
  distanceKm: number;
  status: 'Confirmed — Preparing Shipment';
  itemLineIds: string[];
  itemsSummary: string[];
  items: ShipmentPlanInputItem[];
}

export function buildOrderShipmentsForPin(
  orderId: string,
  cartItems: ShipmentPlanInputItem[],
  catalogProducts: { id: string; stock: number }[],
  rawPinCode: string,
  warehouses: WarehouseLocation[],
  crossWhFallback: boolean,
  now: Date = new Date()
): PlannedShipment[] {
  if (cartItems.length === 0) return [];
  const baseNearest = estimateDeliveryForPin(rawPinCode, warehouses, now);
  if (!baseNearest) return [];

  const grouped = new Map<
    string,
    {
      warehouse: WarehouseLocation;
      estimate: DeliveryEstimate;
      items: ShipmentPlanInputItem[];
    }
  >();

  for (const item of cartItems) {
    const product = catalogProducts.find((p) => p.id === item.productId) ?? {
      id: item.productId,
      stock: 50,
    };
    const avail = resolveProductAvailabilityForPin(
      product,
      rawPinCode,
      warehouses,
      crossWhFallback,
      now
    );
    const chosenEstimate = avail.servingEstimate ?? avail.nearestEstimate ?? baseNearest;
    const wh = chosenEstimate.nearestWarehouse;

    const existing = grouped.get(wh.id);
    if (existing) {
      existing.items.push(item);
    } else {
      grouped.set(wh.id, {
        warehouse: wh,
        estimate: chosenEstimate,
        items: [item],
      });
    }
  }

  // Sort shipments so Shipment 1 is always the earliest-arriving WH
  const sortedGroups = Array.from(grouped.values()).sort(
    (a, b) =>
      a.estimate.totalHours - b.estimate.totalHours ||
      a.estimate.distanceKm - b.estimate.distanceKm
  );

  return sortedGroups.map((group, index) => ({
    shipmentId: `${orderId}-S${index + 1}`,
    warehouseId: group.warehouse.id,
    warehouseName: group.warehouse.name,
    warehouseCity: group.warehouse.city,
    warehousePinCode: group.warehouse.pinCode,
    etaLabel: group.estimate.formattedEta,
    expectedDateLabel: group.estimate.expectedDateLabel,
    totalHours: group.estimate.totalHours,
    distanceKm: group.estimate.distanceKm,
    status: 'Confirmed — Preparing Shipment',
    itemLineIds: group.items.map((i) => i.lineId),
    itemsSummary: group.items.map((i) => `${i.quantity}× ${i.shortName} · ${i.packLabel}`),
    items: group.items,
  }));
}



