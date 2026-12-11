import {
  findNearestIndianPinByCoordsOrCity,
  inferCityFromPinCode,
  isValidIndianPinCode,
} from './deliveryEstimator';

export interface DetectedPinResult {
  pinCode: string;
  city: string | null;
  source: 'gps' | 'ip';
}

function extractIndianPinCode(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const compact = String(raw).replace(/\s+/g, '');
  const match = compact.match(/[1-9][0-9]{5}/);
  if (!match) return null;
  return isValidIndianPinCode(match[0]) ? match[0] : null;
}

function isWithinIndiaBounds(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 6 &&
    lat <= 38 &&
    lng >= 67 &&
    lng <= 98
  );
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function reverseGeocodeIndianPin(
  lat: number,
  lng: number
): Promise<{ pinCode: string; city: string | null } | null> {
  if (!isWithinIndiaBounds(lat, lng)) return null;

  // 1. BigDataCloud free client-side reverse geocode (CORS-friendly, no API key required)
  const bdc = await fetchJsonWithTimeout<{
    postcode?: string;
    city?: string;
    locality?: string;
    countryCode?: string;
  }>(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
      lat.toFixed(5)
    )}&longitude=${encodeURIComponent(lng.toFixed(5))}&localityLanguage=en`,
    4500
  );

  if (bdc && (!bdc.countryCode || bdc.countryCode.toUpperCase() === 'IN')) {
    const pin = extractIndianPinCode(bdc.postcode);
    if (pin) {
      return {
        pinCode: pin,
        city: bdc.city || bdc.locality || inferCityFromPinCode(pin),
      };
    }
  }

  // 2. OpenStreetMap Nominatim reverse geocode for exact 6-digit Indian postcode
  const osm = await fetchJsonWithTimeout<{
    address?: {
      postcode?: string;
      city?: string;
      town?: string;
      village?: string;
      county?: string;
      country_code?: string;
    };
  }>(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(5)
    )}&lon=${encodeURIComponent(lng.toFixed(5))}&zoom=18&addressdetails=1`,
    4500
  );

  if (osm?.address && (!osm.address.country_code || osm.address.country_code.toLowerCase() === 'in')) {
    const pin = extractIndianPinCode(osm.address.postcode);
    if (pin) {
      return {
        pinCode: pin,
        city:
          osm.address.city ||
          osm.address.town ||
          osm.address.village ||
          osm.address.county ||
          inferCityFromPinCode(pin),
      };
    }
  }

  // 3. Offline nearest Indian city/region PIN centroid fallback
  const fallback = findNearestIndianPinByCoordsOrCity(
    lat,
    lng,
    bdc?.city || bdc?.locality || osm?.address?.city || null
  );
  return fallback ? { pinCode: fallback.pinCode, city: fallback.city } : null;
}

function getBrowserCoordinates(timeoutMs = 7000): Promise<GeolocationCoordinates> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('UNSUPPORTED'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos.coords),
      (err) => reject(err),
      {
        enableHighAccuracy: false,
        timeout: timeoutMs,
        maximumAge: 5 * 60 * 1000,
      }
    );
  });
}

async function detectPinViaIp(): Promise<DetectedPinResult | null> {
  // Provider 1: ipwho.is (HTTPS, CORS-enabled, returns postal + lat/lng)
  const ipWho = await fetchJsonWithTimeout<{
    success?: boolean;
    country_code?: string;
    postal?: string;
    city?: string;
    latitude?: number;
    longitude?: number;
  }>('https://ipwho.is/', 4000);

  if (ipWho?.success && ipWho.country_code?.toUpperCase() === 'IN') {
    const directPin = extractIndianPinCode(ipWho.postal);
    if (directPin) {
      return {
        pinCode: directPin,
        city: ipWho.city || inferCityFromPinCode(directPin),
        source: 'ip',
      };
    }
    if (typeof ipWho.latitude === 'number' && typeof ipWho.longitude === 'number') {
      const geoPin = await reverseGeocodeIndianPin(ipWho.latitude, ipWho.longitude);
      if (geoPin) return { ...geoPin, source: 'ip' };
    }
    const cityFallback = findNearestIndianPinByCoordsOrCity(
      ipWho.latitude,
      ipWho.longitude,
      ipWho.city
    );
    if (cityFallback) return { ...cityFallback, source: 'ip' };
  }

  // Provider 2: ipapi.co (HTTPS, CORS-enabled, returns Indian postal directly)
  const ipApi = await fetchJsonWithTimeout<{
    country_code?: string;
    postal?: string;
    city?: string;
    latitude?: number;
    longitude?: number;
  }>('https://ipapi.co/json/', 4000);

  if (ipApi && ipApi.country_code?.toUpperCase() === 'IN') {
    const directPin = extractIndianPinCode(ipApi.postal);
    if (directPin) {
      return {
        pinCode: directPin,
        city: ipApi.city || inferCityFromPinCode(directPin),
        source: 'ip',
      };
    }
    if (typeof ipApi.latitude === 'number' && typeof ipApi.longitude === 'number') {
      const geoPin = await reverseGeocodeIndianPin(ipApi.latitude, ipApi.longitude);
      if (geoPin) return { ...geoPin, source: 'ip' };
    }
    const cityFallback = findNearestIndianPinByCoordsOrCity(
      ipApi.latitude,
      ipApi.longitude,
      ipApi.city
    );
    if (cityFallback) return { ...cityFallback, source: 'ip' };
  }

  // Provider 3: geojs.io (HTTPS, CORS-enabled)
  const geoJs = await fetchJsonWithTimeout<{
    country_code?: string;
    city?: string;
    latitude?: string;
    longitude?: string;
  }>('https://get.geojs.io/v1/ip/geo.json', 4000);

  if (geoJs && geoJs.country_code?.toUpperCase() === 'IN') {
    const lat = Number(geoJs.latitude);
    const lng = Number(geoJs.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      const geoPin = await reverseGeocodeIndianPin(lat, lng);
      if (geoPin) return { ...geoPin, source: 'ip' };
    }
    const cityFallback = findNearestIndianPinByCoordsOrCity(lat, lng, geoJs.city);
    if (cityFallback) return { ...cityFallback, source: 'ip' };
  }

  return null;
}

/**
 * Silent automatic location PIN detection on initial page load (never triggers a browser permission popup).
 * Uses exact GPS if geolocation permission is already granted; otherwise resolves via Indian IP geolocation.
 */
export async function autoDetectIndianPinSilent(): Promise<DetectedPinResult | null> {
  // 1. If the user has ALREADY granted browser location permission, silently use exact GPS
  try {
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
      if (perm.state === 'granted') {
        const coords = await getBrowserCoordinates(5000);
        const gpsPin = await reverseGeocodeIndianPin(coords.latitude, coords.longitude);
        if (gpsPin) {
          return { ...gpsPin, source: 'gps' };
        }
      }
    }
  } catch {
    // Ignore permission API differences and continue to IP detection
  }

  // 2. Zero-prompt IP-based Indian PIN detection
  return detectPinViaIp();
}

/**
 * Explicit user-triggered location detection ("Detect" button).
 * Requests exact browser GPS first for neighborhood-level PIN accuracy, then gracefully falls back to IP detection.
 */
export async function detectIndianPinWithGpsFallback(): Promise<DetectedPinResult | null> {
  try {
    const coords = await getBrowserCoordinates(7500);
    const gpsPin = await reverseGeocodeIndianPin(coords.latitude, coords.longitude);
    if (gpsPin) {
      return { ...gpsPin, source: 'gps' };
    }
  } catch {
    // Fall back to IP detection if GPS is denied, blocked by iframe, or timed out
  }

  return detectPinViaIp();
}
