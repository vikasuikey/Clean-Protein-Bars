import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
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
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { OrderRecord, OrderStatus, ShippingDetails } from '../types/cart';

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
      const updatePayload: Record<string, unknown> = {
        displayName,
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

export async function saveOrderToFirestore(order: OrderRecord, user: User): Promise<void> {
  const path = `orders/${order.orderId}`;
  const ref = doc(db, 'orders', order.orderId);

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

  try {
    await setDoc(ref, payload);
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

  return {
    orderId: String(data.orderId ?? docId),
    userId: typeof data.userId === 'string' ? data.userId : undefined,
    customerEmail: typeof data.customerEmail === 'string' ? data.customerEmail : undefined,
    createdAt: createdAtVal,
    status: normalizeOrderStatus(data.status),
    paymentMethod: data.paymentMethod === 'cod' ? 'cod' : 'upi-card',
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

export async function hashAdminPin(pin: string): Promise<string> {
  const salted = `snackergy-admin-pin::${pin.trim()}`;
  const encoded = new TextEncoder().encode(salted);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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
}
