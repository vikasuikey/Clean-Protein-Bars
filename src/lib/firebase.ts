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
import type { OrderRecord } from '../types/cart';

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

export async function fetchUserOrders(uid: string): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    const records: OrderRecord[] = snap.docs.map((docSnap) => {
      const data = docSnap.data();
      const createdAtVal =
        data.createdAt instanceof Timestamp
          ? data.createdAt.toDate().toISOString()
          : typeof data.createdAt === 'string'
            ? data.createdAt
            : new Date().toISOString();

      return {
        orderId: String(data.orderId ?? docSnap.id),
        createdAt: createdAtVal,
        status: 'Confirmed — Preparing Shipment',
        paymentMethod: data.paymentMethod === 'cod' ? 'cod' : 'upi-card',
        items: Array.isArray(data.items) ? data.items : [],
        subtotal: Number(data.subtotal ?? 0),
        discount: Number(data.discount ?? 0),
        promoCode: data.promoCode ? String(data.promoCode) : null,
        shippingFee: Number(data.shippingFee ?? 0),
        total: Number(data.total ?? 0),
        shipping: {
          fullName: String(data.shipping?.fullName ?? ''),
          phone: String(data.shipping?.phone ?? ''),
          address: String(data.shipping?.address ?? ''),
          city: String(data.shipping?.city ?? ''),
          pinCode: String(data.shipping?.pinCode ?? ''),
        },
      };
    });

    records.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return records;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
