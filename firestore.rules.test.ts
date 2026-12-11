/**
 * Security Rule Verification Harness for Snackergy Firestore Rules.
 * Verifies all "Dirty Dozen" adversarial payloads defined in security_spec.md.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: {
    uid: string;
    email?: string;
    email_verified?: boolean;
    phone_number?: string;
  } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  enforcingGate: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Order Create',
    operation: 'create',
    path: '/orders/SNK-9001',
    auth: { uid: 'uid_A', email: 'a@gmail.com', email_verified: true },
    payload: { orderId: 'SNK-9001', userId: 'uid_B', total: 249 },
    expected: 'PERMISSION_DENIED',
    enforcingGate: 'isValidOrder -> data.userId == request.auth.uid',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Profile',
    operation: 'create',
    path: '/users/uid_A',
    auth: { uid: 'uid_A', email: 'a@gmail.com', email_verified: true },
    payload: {
      uid: 'uid_A',
      displayName: 'Aarav',
      authProvider: 'google',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
    enforcingGate: 'isValidUserProfile -> data.keys().hasOnly([...])',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Order',
    operation: 'create',
    path: '/orders/SNK-9002',
    auth: { uid: 'uid_A', email: 'a@gmail.com', email_verified: true },
    payload: { orderId: 'SNK-9002', userId: 'uid_A', paymentVerified: true },
    expected: 'PERMISSION_DENIED',
    enforcingGate: 'isValidOrder -> data.keys().hasOnly([...])',
  },
  {
    id: 4,
    name: 'Unverified Email Spoofing',
    operation: 'create',
    path: '/orders/SNK-9003',
    auth: { uid: 'uid_spoof', email: 'vikasuikey123@gmail.com', email_verified: false },
    payload: { orderId: 'SNK-9003', userId: 'uid_spoof' },
    expected: 'PERMISSION_DENIED',
    enforcingGate: 'isVerifiedUser() requires email_verified == true or verified phone_number',
  },
  {
    id: 5,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: '/users/uid_A',
    auth: { uid: 'uid_B', email: 'b@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
    enforcingGate: 'users/{userId} allow get -> isOwner(userId)',
  },
  {
    id: 6,
    name: 'Blanket User List Scraping',
    operation: 'list',
    path: '/users',
    auth: { uid: 'uid_A', email: 'a@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
    enforcingGate: 'users/{userId} allow list: if false',
  },
  {
    id: 7,
    name: 'Unscoped Order List Scraping',
    operation: 'list',
    path: '/orders',
    auth: { uid: 'uid_A', email: 'a@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
    enforcingGate: 'orders/{orderId} allow list -> existing().userId == request.auth.uid',
  },
  {
    id: 8,
    name: 'ID Poisoning with Oversized/Invalid Order ID',
    operation: 'create',
    path: '/orders/' + 'A'.repeat(200),
    auth: { uid: 'uid_A', email: 'a@gmail.com', email_verified: true },
    payload: { orderId: 'A'.repeat(200), userId: 'uid_A' },
    expected: 'PERMISSION_DENIED',
    enforcingGate: 'isValidOrderId(orderId) matches ^SNK-[0-9]{4,8}$',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/orders/SNK-9004',
    auth: { uid: 'uid_A', email: 'a@gmail.com', email_verified: true },
    payload: { orderId: 'SNK-9004', userId: 'uid_A', createdAt: '1970-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    enforcingGate: 'incoming().createdAt == request.time',
  },
  {
    id: 10,
    name: 'Unbounded Array & Address Exhaustion',
    operation: 'create',
    path: '/orders/SNK-9005',
    auth: { uid: 'uid_A', email: 'a@gmail.com', email_verified: true },
    payload: {
      orderId: 'SNK-9005',
      userId: 'uid_A',
      items: Array.from({ length: 25 }, () => ({ quantity: 1 })),
    },
    expected: 'PERMISSION_DENIED',
    enforcingGate: 'data.items.size() >= 1 && data.items.size() <= 20',
  },
  {
    id: 11,
    name: 'Negative Price Manipulation',
    operation: 'create',
    path: '/orders/SNK-9006',
    auth: { uid: 'uid_A', email: 'a@gmail.com', email_verified: true },
    payload: { orderId: 'SNK-9006', userId: 'uid_A', subtotal: -500, total: -100 },
    expected: 'PERMISSION_DENIED',
    enforcingGate: 'data.subtotal >= 0 && data.total >= 0',
  },
  {
    id: 12,
    name: 'Post-Checkout Order Update/Delete Tampering',
    operation: 'update',
    path: '/orders/SNK-9001',
    auth: { uid: 'uid_A', email: 'a@gmail.com', email_verified: true },
    payload: { total: 0, status: 'Delivered' },
    expected: 'PERMISSION_DENIED',
    enforcingGate: 'orders/{orderId} allow update, delete: if false',
  },
];
