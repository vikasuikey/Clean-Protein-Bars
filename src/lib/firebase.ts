import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  resolveProductImage,
  type PackOption,
  type Product,
  type ProductCategory,
  type PromoOffer,
} from '../data/products';
import type {
  OrderPaymentGateway,
  OrderRecord,
  OrderStatus,
  PaymentGatewayConfig,
  PaymentMode,
  PaymentStatus,
  ShippingDetails,
} from '../types/cart';
import {
  DEFAULT_WAREHOUSES,
  DEFAULT_WAREHOUSE_SETTINGS,
  isValidIndianPinCode,
  type WarehouseLocation,
  type WarehouseSettingsConfig,
} from './deliveryEstimator';

export const ADMIN_EMAIL = 'vikasuikey123@gmail.com';
export const DEFAULT_ADMIN_PIN = '2026';

export function isAdminUser(user: User | null): boolean {
  return Boolean(
    user?.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
      user.emailVerified
  );
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

function truncate(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export interface CustomerProfile {
  uid: string;
  displayName: string;
  email?: string;
  phone?: string;
  authProvider: 'google' | 'phone';
  savedShipping?: ShippingDetails;
  createdAt?: string;
  updatedAt?: string;
}

export function isCompleteShippingDetails(
  shipping: Partial<ShippingDetails> | null | undefined
): shipping is ShippingDetails {
  if (!shipping) return false;
  const fullName = String(shipping.fullName ?? '').trim();
  const phoneDigits = String(shipping.phone ?? '').replace(/\D/g, '');
  const address = String(shipping.address ?? '').trim();
  const city = String(shipping.city ?? '').trim();
  const pinDigits = String(shipping.pinCode ?? '').replace(/\D/g, '');
  return (
    fullName.length >= 1 &&
    phoneDigits.length >= 10 &&
    address.length >= 3 &&
    city.length >= 1 &&
    pinDigits.length === 6
  );
}

function sanitizeShipping(shipping: ShippingDetails): ShippingDetails {
  return {
    fullName: truncate(shipping.fullName, 120),
    phone: shipping.phone.replace(/\D/g, '').slice(-10),
    address: truncate(shipping.address, 300),
    city: truncate(shipping.city, 80),
    pinCode: shipping.pinCode.replace(/\D/g, '').slice(0, 6),
  };
}

export async function fetchUserProfile(uid: string): Promise<CustomerProfile | null> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();

    const rawShipping = data.savedShipping as Partial<ShippingDetails> | undefined;
    const savedShipping = isCompleteShippingDetails(rawShipping)
      ? sanitizeShipping(rawShipping)
      : undefined;

    return {
      uid: String(data.uid ?? uid),
      displayName: String(data.displayName ?? ''),
      email: typeof data.email === 'string' ? data.email : undefined,
      phone: typeof data.phone === 'string' ? data.phone : undefined,
      authProvider: data.authProvider === 'phone' ? 'phone' : 'google',
      savedShipping,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const isPhone = !user.email && Boolean(user.phoneNumber);
  const authProvider: 'google' | 'phone' = isPhone ? 'phone' : 'google';
  const displayName = truncate(
    user.displayName || user.email?.split('@')[0] || user.phoneNumber || 'Snackergy Customer',
    120
  );

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      const createPayload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        authProvider,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (user.email) createPayload.email = truncate(user.email, 200);
      if (user.phoneNumber) createPayload.phone = truncate(user.phoneNumber, 20);
      await setDoc(ref, createPayload);
    } else {
      const existingData = existingSnap.data() as Record<string, unknown>;
      const existingShipping = existingData.savedShipping as Partial<ShippingDetails> | undefined;
      const preservedDisplayName = truncate(
        (existingShipping?.fullName && existingShipping.fullName.trim()) ||
          (typeof existingData.displayName === 'string' && existingData.displayName.trim()) ||
          displayName,
        120
      );
      const updatePayload: Record<string, unknown> = {
        displayName: preservedDisplayName,
        authProvider,
        updatedAt: serverTimestamp(),
      };
      if (user.email) updatePayload.email = truncate(user.email, 200);
      if (user.phoneNumber) updatePayload.phone = truncate(user.phoneNumber, 20);
      await updateDoc(ref, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCustomerShippingDetails(
  user: User,
  shipping: ShippingDetails
): Promise<ShippingDetails> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const cleanedShipping = sanitizeShipping(shipping);
  const isPhone = !user.email && Boolean(user.phoneNumber);
  const authProvider: 'google' | 'phone' = isPhone ? 'phone' : 'google';
  const displayName = truncate(
    cleanedShipping.fullName || user.displayName || user.email?.split('@')[0] || 'Snackergy Customer',
    120
  );

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      const createPayload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        authProvider,
        phone: cleanedShipping.phone,
        savedShipping: cleanedShipping,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (user.email) createPayload.email = truncate(user.email, 200);
      await setDoc(ref, createPayload);
    } else {
      const updatePayload: Record<string, unknown> = {
        displayName,
        authProvider,
        phone: cleanedShipping.phone,
        savedShipping: cleanedShipping,
        updatedAt: serverTimestamp(),
      };
      if (user.email) updatePayload.email = truncate(user.email, 200);
      await updateDoc(ref, updatePayload);
    }
    return cleanedShipping;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function normalizeOrderIdInput(raw: string): string {
  const trimmed = raw.trim().toUpperCase().replace(/^#/, '');
  if (!trimmed) return '';
  const snkMatch = trimmed.match(/^SNK[\s\-_]*([0-9]{4,8})$/);
  if (snkMatch) return `SNK-${snkMatch[1]}`;
  const digitsOnly = trimmed.match(/^([0-9]{4,8})$/);
  if (digitsOnly) return `SNK-${digitsOnly[1]}`;
  return trimmed;
}

export function isValidOrderIdFormat(orderId: string): boolean {
  return /^SNK-[0-9]{4,8}$/.test(orderId);
}

function buildOrderTrackingPayload(
  order: Pick<OrderRecord, 'orderId' | 'status' | 'items' | 'total' | 'paymentMethod' | 'shipping'>,
  statusOverride?: OrderStatus
): Record<string, unknown> {
  const cleanPin = (order.shipping.pinCode || '').replace(/\D/g, '').slice(0, 6);
  const safePin = cleanPin.length === 6 ? cleanPin : '000000';
  const safeCity = truncate((order.shipping.city || 'India').trim() || 'India', 80);
  const itemsSummary = order.items
    .slice(0, 20)
    .map((item) => truncate(`${item.quantity}× ${item.name} · ${item.packLabel}`, 160))
    .filter((entry) => entry.length > 0);
  const totalCount = order.items.reduce(
    (sum, item) => sum + Math.max(1, Math.round(item.quantity || 1)),
    0
  );

  return {
    orderId: order.orderId,
    status: statusOverride ?? order.status,
    city: safeCity,
    pinCode: safePin,
    itemCount: Math.max(1, Math.min(500, totalCount)),
    itemsSummary: itemsSummary.length > 0 ? itemsSummary : ['Snackergy Order'],
    total: Number(order.total ?? 0),
    paymentMethod: order.paymentMethod === 'cod' ? 'cod' : 'upi-card',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function saveOrderToFirestore(order: OrderRecord, user: User): Promise<void> {
  const path = `orders/${order.orderId}`;
  const orderRef = doc(db, 'orders', order.orderId);
  const trackingRef = doc(db, 'orderTracking', order.orderId);

  const compactItems = order.items.slice(0, 20).map((item) => {
    const base: Record<string, unknown> = {
      lineId: truncate(item.lineId, 240),
      productId: truncate(item.productId, 100),
      name: truncate(item.name, 160),
      shortName: truncate(item.shortName, 80),
      packId: truncate(item.packId, 60),
      packLabel: truncate(item.packLabel, 80),
      unitPrice: Number(item.unitPrice),
      originalUnitPrice: Number(item.originalUnitPrice),
      quantity: Math.max(1, Math.min(50, Math.round(item.quantity))),
    };
    if (item.customMixSummary) {
      base.customMixSummary = truncate(item.customMixSummary, 200);
    }
    return base;
  });

  const payload: Record<string, unknown> = {
    orderId: order.orderId,
    userId: user.uid,
    customerPhone: truncate(order.shipping.phone, 20),
    status: order.status,
    paymentMethod: order.paymentMethod,
    items: compactItems,
    subtotal: Number(order.subtotal),
    discount: Number(order.discount),
    promoCode: truncate(order.promoCode ?? '', 24),
    shippingFee: Number(order.shippingFee),
    total: Number(order.total),
    shipping: {
      fullName: truncate(order.shipping.fullName, 120),
      phone: truncate(order.shipping.phone, 20),
      address: truncate(order.shipping.address, 300),
      city: truncate(order.shipping.city, 80),
      pinCode: order.shipping.pinCode.replace(/\D/g, '').slice(0, 6),
    },
    createdAt: serverTimestamp(),
  };

  if (user.email) {
    payload.customerEmail = truncate(user.email, 200);
  }
  if (order.paymentStatus === 'paid' || order.paymentStatus === 'cod_pending') {
    payload.paymentStatus = order.paymentStatus;
  }
  if (
    order.paymentGateway === 'sandbox' ||
    order.paymentGateway === 'razorpay' ||
    order.paymentGateway === 'cod'
  ) {
    payload.paymentGateway = order.paymentGateway;
  }
  if (order.paymentMode === 'test' || order.paymentMode === 'live') {
    payload.paymentMode = order.paymentMode;
  }
  if (order.paymentTransactionId) {
    const cleanTxnId = order.paymentTransactionId
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64);
    if (cleanTxnId.length >= 3) {
      payload.paymentTransactionId = cleanTxnId;
    }
  }
  if (order.paymentInstrument && order.paymentInstrument.trim()) {
    payload.paymentInstrument = truncate(order.paymentInstrument, 80);
  }

  try {
    const batch = writeBatch(db);
    batch.set(orderRef, payload);
    batch.set(trackingRef, buildOrderTrackingPayload(order));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function normalizeOrderStatus(raw: unknown): OrderStatus {
  if (raw === 'Packed & Dispatched' || raw === 'Delivered') {
    return raw;
  }
  return 'Confirmed — Preparing Shipment';
}

function mapOrderDocument(docId: string, data: Record<string, unknown>): OrderRecord {
  const createdAtVal =
    data.createdAt instanceof Timestamp
      ? data.createdAt.toDate().toISOString()
      : typeof data.createdAt === 'string'
        ? data.createdAt
        : new Date().toISOString();

  const rawShipping = (data.shipping ?? {}) as Record<string, unknown>;
  const paymentStatus: PaymentStatus | undefined =
    data.paymentStatus === 'paid' || data.paymentStatus === 'cod_pending'
      ? data.paymentStatus
      : undefined;
  const paymentGateway: OrderPaymentGateway | undefined =
    data.paymentGateway === 'sandbox' ||
    data.paymentGateway === 'razorpay' ||
    data.paymentGateway === 'cod'
      ? data.paymentGateway
      : undefined;
  const paymentMode: PaymentMode | undefined =
    data.paymentMode === 'test' || data.paymentMode === 'live'
      ? data.paymentMode
      : undefined;

  return {
    orderId: String(data.orderId ?? docId),
    userId: typeof data.userId === 'string' ? data.userId : undefined,
    customerEmail: typeof data.customerEmail === 'string' ? data.customerEmail : undefined,
    createdAt: createdAtVal,
    status: normalizeOrderStatus(data.status),
    paymentMethod: data.paymentMethod === 'cod' ? 'cod' : 'upi-card',
    paymentStatus,
    paymentGateway,
    paymentMode,
    paymentTransactionId:
      typeof data.paymentTransactionId === 'string' ? data.paymentTransactionId : undefined,
    paymentInstrument:
      typeof data.paymentInstrument === 'string' ? data.paymentInstrument : undefined,
    items: Array.isArray(data.items) ? (data.items as OrderRecord['items']) : [],
    subtotal: Number(data.subtotal ?? 0),
    discount: Number(data.discount ?? 0),
    promoCode: data.promoCode ? String(data.promoCode) : null,
    shippingFee: Number(data.shippingFee ?? 0),
    total: Number(data.total ?? 0),
    shipping: {
      fullName: String(rawShipping.fullName ?? ''),
      phone: String(rawShipping.phone ?? ''),
      address: String(rawShipping.address ?? ''),
      city: String(rawShipping.city ?? ''),
      pinCode: String(rawShipping.pinCode ?? ''),
    },
  };
}

export async function fetchUserOrders(uid: string): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    const records: OrderRecord[] = snap.docs.map((docSnap) =>
      mapOrderDocument(docSnap.id, docSnap.data() as Record<string, unknown>)
    );

    records.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return records;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface PublicOrderTracking {
  orderId: string;
  status: OrderStatus;
  city: string;
  pinCode: string;
  itemCount: number;
  itemsSummary: string[];
  total: number;
  paymentMethod: 'upi-card' | 'cod';
  createdAt: string;
}

export type OrderLookupResult =
  | { kind: 'full'; order: OrderRecord }
  | { kind: 'tracking'; tracking: PublicOrderTracking }
  | { kind: 'auth_required'; normalizedId: string }
  | { kind: 'not_found'; normalizedId: string; permissionDenied?: boolean };

export async function lookupOrderForTracking(
  rawOrderId: string,
  user: User | null
): Promise<OrderLookupResult> {
  const normalizedId = normalizeOrderIdInput(rawOrderId);
  if (!isValidOrderIdFormat(normalizedId)) {
    return { kind: 'not_found', normalizedId };
  }

  let permissionDeniedOnOrder = false;

  // 1. If signed in, look up the full order record directly in Firestore (works for owner & admin across all devices)
  if (user) {
    try {
      const orderSnap = await getDoc(doc(db, 'orders', normalizedId));
      if (orderSnap.exists()) {
        return {
          kind: 'full',
          order: mapOrderDocument(orderSnap.id, orderSnap.data() as Record<string, unknown>),
        };
      }
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'permission-denied') {
        permissionDeniedOnOrder = true;
      }
      // Fall through to zero-PII public tracking lookup
    }
  }

  // 2. Check zero-PII public orderTracking projection (works from any device without signing in)
  try {
    const trackingSnap = await getDoc(doc(db, 'orderTracking', normalizedId));
    if (trackingSnap.exists()) {
      const data = trackingSnap.data() as Record<string, unknown>;
      const createdAt =
        data.createdAt instanceof Timestamp
          ? data.createdAt.toDate().toISOString()
          : typeof data.createdAt === 'string'
            ? data.createdAt
            : new Date().toISOString();

      return {
        kind: 'tracking',
        tracking: {
          orderId: String(data.orderId ?? trackingSnap.id),
          status: normalizeOrderStatus(data.status),
          city: String(data.city ?? 'India'),
          pinCode: String(data.pinCode ?? ''),
          itemCount: Number(data.itemCount ?? 1),
          itemsSummary: Array.isArray(data.itemsSummary)
            ? data.itemsSummary.map((entry) => String(entry))
            : [],
          total: Number(data.total ?? 0),
          paymentMethod: data.paymentMethod === 'cod' ? 'cod' : 'upi-card',
          createdAt,
        },
      };
    }
  } catch {
    // Ignore transient network errors on public tracking fallback
  }

  if (!user) {
    return { kind: 'auth_required', normalizedId };
  }

  return {
    kind: 'not_found',
    normalizedId,
    permissionDenied: permissionDeniedOnOrder,
  };
}

function sha256Fallback(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const w = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return H.map((v) => v.toString(16).padStart(8, '0')).join('');
}

export async function hashAdminPin(pin: string): Promise<string> {
  const salted = `snackergy-admin-pin::${pin.trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    try {
      const encoded = new TextEncoder().encode(salted);
      const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback to pure JS SHA-256 below
    }
  }
  return sha256Fallback(salted);
}

export async function fetchAdminSecurityPinHash(): Promise<string | null> {
  const path = 'adminSettings/security';
  try {
    const snap = await getDoc(doc(db, 'adminSettings', 'security'));
    if (!snap.exists()) return null;
    const hash = snap.data()?.pinHash;
    return typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash) ? hash : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAdminSecurityPinHash(pinHash: string): Promise<void> {
  const path = 'adminSettings/security';
  try {
    await setDoc(doc(db, 'adminSettings', 'security'), {
      pinHash,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export const DEFAULT_PAYMENT_GATEWAY_CONFIG: PaymentGatewayConfig = {
  provider: 'sandbox',
  onlineEnabled: true,
  codEnabled: true,
  upiEnabled: true,
  cardEnabled: true,
  netbankingEnabled: true,
  walletEnabled: true,
};

export async function fetchPaymentGatewayConfig(): Promise<PaymentGatewayConfig> {
  const path = 'adminSettings/payments';
  try {
    const snap = await getDoc(doc(db, 'adminSettings', 'payments'));
    if (!snap.exists()) return DEFAULT_PAYMENT_GATEWAY_CONFIG;
    const data = snap.data();
    return {
      provider: data.provider === 'razorpay' ? 'razorpay' : 'sandbox',
      onlineEnabled: typeof data.onlineEnabled === 'boolean' ? data.onlineEnabled : true,
      codEnabled: typeof data.codEnabled === 'boolean' ? data.codEnabled : true,
      upiEnabled: typeof data.upiEnabled === 'boolean' ? data.upiEnabled : true,
      cardEnabled: typeof data.cardEnabled === 'boolean' ? data.cardEnabled : true,
      netbankingEnabled:
        typeof data.netbankingEnabled === 'boolean' ? data.netbankingEnabled : true,
      walletEnabled: typeof data.walletEnabled === 'boolean' ? data.walletEnabled : true,
    };
  } catch {
    return DEFAULT_PAYMENT_GATEWAY_CONFIG;
  }
}

export async function savePaymentGatewayConfigAdmin(
  config: PaymentGatewayConfig
): Promise<PaymentGatewayConfig> {
  const path = 'adminSettings/payments';
  const cleanConfig: PaymentGatewayConfig = {
    provider: config.provider === 'razorpay' ? 'razorpay' : 'sandbox',
    onlineEnabled: Boolean(config.onlineEnabled),
    codEnabled: Boolean(config.codEnabled),
    upiEnabled: Boolean(config.upiEnabled),
    cardEnabled: Boolean(config.cardEnabled),
    netbankingEnabled: Boolean(config.netbankingEnabled),
    walletEnabled: Boolean(config.walletEnabled),
  };

  try {
    await setDoc(doc(db, 'adminSettings', 'payments'), {
      ...cleanConfig,
      updatedAt: serverTimestamp(),
    });
    return cleanConfig;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAllOrdersAdmin(): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    const records = snap.docs.map((docSnap) =>
      mapOrderDocument(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
    records.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return records;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllCustomersAdmin(): Promise<CustomerProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    const customers: CustomerProfile[] = snap.docs.map((docSnap) => {
      const data = docSnap.data();
      const rawShipping = data.savedShipping as Partial<ShippingDetails> | undefined;
      const savedShipping = isCompleteShippingDetails(rawShipping)
        ? sanitizeShipping(rawShipping)
        : undefined;

      const createdAtVal =
        data.createdAt instanceof Timestamp
          ? data.createdAt.toDate().toISOString()
          : undefined;
      const updatedAtVal =
        data.updatedAt instanceof Timestamp
          ? data.updatedAt.toDate().toISOString()
          : undefined;

      return {
        uid: String(data.uid ?? docSnap.id),
        displayName: String(data.displayName ?? 'Snackergy Customer'),
        email: typeof data.email === 'string' ? data.email : undefined,
        phone: typeof data.phone === 'string' ? data.phone : undefined,
        authProvider: data.authProvider === 'phone' ? 'phone' : 'google',
        savedShipping,
        createdAt: createdAtVal,
        updatedAt: updatedAtVal,
      };
    });

    customers.sort((a, b) => {
      const timeA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const timeB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return timeB - timeA;
    });
    return customers;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderStatusAdmin(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  // Keep zero-PII public tracking document in sync (and backfill older orders automatically)
  try {
    const trackingRef = doc(db, 'orderTracking', orderId);
    const trackingSnap = await getDoc(trackingRef);
    if (trackingSnap.exists()) {
      await updateDoc(trackingRef, {
        status,
        updatedAt: serverTimestamp(),
      });
    } else {
      const orderSnap = await getDoc(doc(db, 'orders', orderId));
      if (orderSnap.exists()) {
        const orderRecord = mapOrderDocument(
          orderSnap.id,
          orderSnap.data() as Record<string, unknown>
        );
        await setDoc(trackingRef, buildOrderTrackingPayload(orderRecord, status));
      }
    }
  } catch {
    // Non-blocking: primary /orders/{orderId} status is already updated
  }
}

function normalizeStoredImagePath(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return trimmed.replace(/^\/Clean-Protein-Bars\//, '').replace(/^\//, '');
}

function isValidCategory(val: unknown): val is ProductCategory {
  return (
    val === 'protein-bars' ||
    val === 'energy-bars' ||
    val === 'bundles' ||
    val === 'subscription'
  );
}

export async function fetchCatalogOverrides(): Promise<Product[]> {
  const path = 'catalog';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      const rawPacks = Array.isArray(data.packOptions) ? data.packOptions : [];
      const packOptions: PackOption[] = rawPacks.map((p: Record<string, unknown>, idx: number) => ({
        id: String(p.id ?? `pack-${idx + 1}`),
        label: String(p.label ?? 'Single Pack'),
        barsCount: Math.max(1, Math.round(Number(p.barsCount ?? 1))),
        price: Math.max(1, Number(p.price ?? data.price ?? 199)),
        originalPrice: Math.max(1, Number(p.originalPrice ?? p.price ?? data.originalPrice ?? 249)),
        ...(typeof p.note === 'string' && p.note.trim() ? { note: p.note.trim() } : {}),
      }));

      const rawNutrition = (data.nutrition ?? {}) as Record<string, unknown>;
      const rawImage = typeof data.image === 'string' ? data.image : undefined;

      return {
        id: String(data.id ?? docSnap.id),
        name: String(data.name ?? 'Snackergy Item'),
        shortName: String(data.shortName ?? data.name ?? 'Snackergy'),
        category: isValidCategory(data.category) ? data.category : 'protein-bars',
        categoryLabel: String(data.categoryLabel ?? 'Protein Bar'),
        tagline: String(data.tagline ?? ''),
        description: String(data.description ?? ''),
        longDescription: String(data.longDescription ?? data.description ?? ''),
        price: Math.max(1, Number(data.price ?? packOptions[0]?.price ?? 249)),
        originalPrice: Math.max(1, Number(data.originalPrice ?? packOptions[0]?.originalPrice ?? 299)),
        image: resolveProductImage(rawImage),
        imageAlt: String(data.imageAlt ?? data.name ?? 'Snackergy bar'),
        customVisual: data.customVisual === 'monthly-box' ? 'monthly-box' : undefined,
        accentColor: typeof data.accentColor === 'string' ? data.accentColor : '#007A6E',
        highlightNote: typeof data.highlightNote === 'string' ? data.highlightNote : undefined,
        rating: Number(data.rating ?? 4.9),
        reviewCount: Number(data.reviewCount ?? 12),
        stock: Math.max(0, Math.round(Number(data.stock ?? 50))),
        isCustomizableBox: Boolean(data.isCustomizableBox),
        nutrition: {
          servingSize: String(rawNutrition.servingSize ?? '60g'),
          calories: Number(rawNutrition.calories ?? 220),
          protein: Number(rawNutrition.protein ?? 20),
          carbs: Number(rawNutrition.carbs ?? 18),
          netCarbs: Number(rawNutrition.netCarbs ?? 4),
          fiber: Number(rawNutrition.fiber ?? 6),
          sugar: Number(rawNutrition.sugar ?? 2),
          addedSugar: Number(rawNutrition.addedSugar ?? 0),
          fat: Number(rawNutrition.fat ?? 10),
        },
        ingredients: Array.isArray(data.ingredients)
          ? data.ingredients.map(String)
          : ['Pea protein isolate', 'Whole roasted nuts', 'Dates', 'Chicory root fiber'],
        allergens: Array.isArray(data.allergens)
          ? data.allergens.map(String)
          : ['Crafted in a facility that handles nuts and dairy.'],
        dietary: Array.isArray(data.dietary)
          ? data.dietary.map(String)
          : ['Plant-Based', 'Gluten-Free', 'Zero Added Sugar'],
        packOptions:
          packOptions.length > 0
            ? packOptions
            : [
                {
                  id: 'single',
                  label: 'Single Bar (60g)',
                  barsCount: 1,
                  price: Math.max(1, Number(data.price ?? 249)),
                  originalPrice: Math.max(1, Number(data.originalPrice ?? 299)),
                },
              ],
        isHidden: Boolean(data.isHidden),
        isCustom: Boolean(data.isCustom),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function mergeCatalogProducts(defaults: Product[], overrides: Product[]): Product[] {
  const overrideById = new Map(overrides.map((p) => [p.id, p]));
  const defaultIds = new Set(defaults.map((p) => p.id));

  const mergedDefaults = defaults.map((base) => {
    const ov = overrideById.get(base.id);
    if (!ov) return base;
    return {
      ...base,
      ...ov,
      image: ov.image ?? base.image,
      ingredients: ov.ingredients.length > 0 ? ov.ingredients : base.ingredients,
      allergens: ov.allergens.length > 0 ? ov.allergens : base.allergens,
      dietary: ov.dietary.length > 0 ? ov.dietary : base.dietary,
      isCustom: false,
    };
  });

  const customItems = overrides
    .filter((item) => !defaultIds.has(item.id))
    .map((item) => ({ ...item, isCustom: true }));

  return [...mergedDefaults, ...customItems];
}

export async function saveCatalogProductAdmin(product: Product): Promise<void> {
  const path = `catalog/${product.id}`;
  const cleanPacks = product.packOptions.slice(0, 8).map((pack, idx) => {
    const cleanPack: Record<string, unknown> = {
      id: truncate(pack.id || `pack-${idx + 1}`, 60),
      label: truncate(pack.label || `Pack ${idx + 1}`, 80),
      barsCount: Math.max(1, Math.min(100, Math.round(Number(pack.barsCount) || 1))),
      price: Math.max(1, Math.min(100000, Math.round(Number(pack.price) || 1))),
      originalPrice: Math.max(1, Math.min(100000, Math.round(Number(pack.originalPrice) || Number(pack.price) || 1))),
    };
    if (pack.note && pack.note.trim()) {
      cleanPack.note = truncate(pack.note, 60);
    }
    return cleanPack;
  });

  const payload: Record<string, unknown> = {
    id: truncate(product.id, 128),
    name: truncate(product.name, 160),
    shortName: truncate(product.shortName || product.name, 80),
    category: product.category,
    categoryLabel: truncate(product.categoryLabel, 60),
    tagline: truncate(product.tagline, 240),
    description: truncate(product.description, 600),
    longDescription: truncate(product.longDescription || product.description, 1200),
    price: Math.max(1, Math.min(100000, Math.round(Number(product.price) || 1))),
    originalPrice: Math.max(
      1,
      Math.min(100000, Math.round(Number(product.originalPrice) || Number(product.price) || 1))
    ),
    imageAlt: truncate(product.imageAlt || product.name, 200),
    accentColor: truncate(product.accentColor || '#007A6E', 24),
    rating: Number(product.rating || 4.9),
    reviewCount: Math.max(0, Math.round(Number(product.reviewCount || 0))),
    stock: Math.max(0, Math.min(100000, Math.round(Number(product.stock) || 0))),
    isCustomizableBox: Boolean(product.isCustomizableBox),
    nutrition: {
      servingSize: truncate(product.nutrition.servingSize || '60g', 24),
      calories: Math.max(0, Math.round(Number(product.nutrition.calories) || 0)),
      protein: Math.max(0, Math.round(Number(product.nutrition.protein) || 0)),
      carbs: Math.max(0, Math.round(Number(product.nutrition.carbs) || 0)),
      netCarbs: Math.max(0, Math.round(Number(product.nutrition.netCarbs) || 0)),
      fiber: Math.max(0, Math.round(Number(product.nutrition.fiber) || 0)),
      sugar: Math.max(0, Math.round(Number(product.nutrition.sugar) || 0)),
      addedSugar: Math.max(0, Math.round(Number(product.nutrition.addedSugar) || 0)),
      fat: Math.max(0, Math.round(Number(product.nutrition.fat) || 0)),
    },
    ingredients: product.ingredients.slice(0, 20).map((i) => truncate(i, 120)),
    allergens: product.allergens.slice(0, 10).map((a) => truncate(a, 160)),
    dietary: product.dietary.slice(0, 10).map((d) => truncate(d, 60)),
    packOptions: cleanPacks,
    isHidden: Boolean(product.isHidden),
    isCustom: Boolean(product.isCustom),
    updatedAt: serverTimestamp(),
  };

  const storedImage = normalizeStoredImagePath(product.image);
  if (storedImage) {
    payload.image = storedImage;
  }
  if (product.customVisual) {
    payload.customVisual = product.customVisual;
  }
  if (product.highlightNote && product.highlightNote.trim()) {
    payload.highlightNote = truncate(product.highlightNote, 60);
  }

  try {
    await setDoc(doc(db, 'catalog', product.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCatalogProductAdmin(productId: string): Promise<void> {
  const path = `catalog/${productId}`;
  try {
    await deleteDoc(doc(db, 'catalog', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchPromoOffers(): Promise<PromoOffer[]> {
  const path = 'promos';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        code: String(data.code ?? docSnap.id).toUpperCase(),
        discountPercent: Math.max(1, Math.min(90, Number(data.discountPercent ?? 10))),
        minOrder: Math.max(0, Number(data.minOrder ?? 0)),
        label: String(data.label ?? 'Special offer'),
        active: Boolean(data.active ?? true),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function mergePromoOffers(defaults: PromoOffer[], remote: PromoOffer[]): PromoOffer[] {
  const map = new Map<string, PromoOffer>();
  for (const offer of defaults) {
    map.set(offer.code.toUpperCase(), { ...offer, code: offer.code.toUpperCase() });
  }
  for (const offer of remote) {
    map.set(offer.code.toUpperCase(), { ...offer, code: offer.code.toUpperCase() });
  }
  return Array.from(map.values());
}

export async function savePromoOfferAdmin(offer: PromoOffer): Promise<PromoOffer> {
  const cleanCode = offer.code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  const path = `promos/${cleanCode}`;
  const cleanOffer: PromoOffer = {
    code: cleanCode,
    discountPercent: Math.max(1, Math.min(90, Math.round(Number(offer.discountPercent) || 10))),
    minOrder: Math.max(0, Math.min(500000, Math.round(Number(offer.minOrder) || 0))),
    label: truncate(offer.label || `${offer.discountPercent}% off`, 120),
    active: Boolean(offer.active),
  };

  try {
    await setDoc(doc(db, 'promos', cleanCode), {
      ...cleanOffer,
      updatedAt: serverTimestamp(),
    });
    return cleanOffer;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePromoOfferAdmin(code: string): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  const path = `promos/${cleanCode}`;
  try {
    await deleteDoc(doc(db, 'promos', cleanCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function sanitizeInventoryMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, number> = {};
  let count = 0;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 100) break;
    const cleanKey = key.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
    if (!cleanKey) continue;
    const num = Number(val);
    if (Number.isFinite(num)) {
      result[cleanKey] = Math.max(0, Math.min(100000, Math.round(num)));
      count += 1;
    }
  }
  return result;
}

export async function fetchWarehousesConfig(): Promise<WarehouseSettingsConfig> {
  const path = 'adminSettings/warehouses';
  try {
    const snap = await getDoc(doc(db, 'adminSettings', 'warehouses'));
    if (!snap.exists()) return DEFAULT_WAREHOUSE_SETTINGS;
    const data = snap.data() as Record<string, unknown>;
    if (!Array.isArray(data.warehouses) || data.warehouses.length === 0) {
      return DEFAULT_WAREHOUSE_SETTINGS;
    }
    const parsed: WarehouseLocation[] = data.warehouses
      .slice(0, 20)
      .map((entry, idx) => {
        const raw = (entry ?? {}) as Record<string, unknown>;
        const pin = String(raw.pinCode ?? '').replace(/\D/g, '').slice(0, 6);
        return {
          id:
            String(raw.id ?? `wh-${idx + 1}`)
              .replace(/[^a-zA-Z0-9_-]/g, '')
              .slice(0, 60) || `wh-${idx + 1}`,
          name: truncate(String(raw.name ?? 'Snackergy Warehouse'), 80),
          city: truncate(String(raw.city ?? 'Bengaluru'), 60),
          pinCode: pin,
          cutoffHour: Math.max(0, Math.min(23, Math.round(Number(raw.cutoffHour ?? 18)))),
          active: raw.active !== false,
          inventory: sanitizeInventoryMap(raw.inventory),
        };
      })
      .filter((wh) => isValidIndianPinCode(wh.pinCode));

    const resolvedFallback =
      data.routingMode === 'strict-nearest'
        ? false
        : data.routingMode === 'auto-fallback'
          ? true
          : true;

    return {
      warehouses: parsed.length > 0 ? parsed : DEFAULT_WAREHOUSES,
      crossWhFallback: resolvedFallback,
    };
  } catch {
    return DEFAULT_WAREHOUSE_SETTINGS;
  }
}

export async function saveWarehousesConfigAdmin(
  settings: WarehouseSettingsConfig
): Promise<WarehouseSettingsConfig> {
  const path = 'adminSettings/warehouses';
  const cleaned: WarehouseLocation[] = settings.warehouses
    .slice(0, 20)
    .map((wh, idx) => ({
      id:
        wh.id
          .trim()
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 60) || `wh-${idx + 1}`,
      name: truncate(wh.name.trim() || `Warehouse ${idx + 1}`, 80),
      city: truncate(wh.city.trim() || 'India', 60),
      pinCode: wh.pinCode.replace(/\D/g, '').slice(0, 6),
      cutoffHour: Math.max(0, Math.min(23, Math.round(Number(wh.cutoffHour) || 18))),
      active: Boolean(wh.active),
      inventory: sanitizeInventoryMap(wh.inventory),
    }))
    .filter((wh) => isValidIndianPinCode(wh.pinCode));

  if (cleaned.length === 0) {
    throw new Error('At least one valid 6-digit warehouse PIN code is required.');
  }

  const nextConfig: WarehouseSettingsConfig = {
    warehouses: cleaned,
    crossWhFallback: Boolean(settings.crossWhFallback),
  };

  try {
    await setDoc(doc(db, 'adminSettings', 'warehouses'), {
      warehouses: nextConfig.warehouses,
      crossWhFallback: nextConfig.crossWhFallback,
      routingMode: nextConfig.crossWhFallback ? 'auto-fallback' : 'strict-nearest',
      updatedAt: serverTimestamp(),
    });
    return nextConfig;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

