# Snackergy Firestore Security Specification

## 1. Data Invariants

1. **PII Isolation (`users/{userId}`)**: A customer profile contains PII (`email`, `phone`, `displayName`) and is readable/writable exclusively by the authenticated, verified owner (`request.auth.uid == userId`). Blanket `list` queries on `/users` are strictly denied.
2. **Order Ownership (`orders/{orderId}`)**: An order cannot be created without a verified Firebase Auth session (verified Google email or verified Phone OTP), must bind `userId == request.auth.uid`, and must match `orderId == documentId` (`^SNK-[0-9]{4,8}$`).
3. **Immutable Orders**: Once created, customer orders cannot be modified or deleted via client SDKs to prevent post-checkout price, status, or address tampering.
4. **Strict Keys & Bounds**: Every document write validates exact allowed keys (`hasAll` + `hasOnly`), string length limits, numeric bounds, bounded arrays (`items.size() >= 1 && items.size() <= 20`), and server-enforced timestamps (`request.time`).
5. **No Client Delegation on Queries**: `allow list` on `/orders` enforces `resource.data.userId == request.auth.uid` directly in the rule.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **Identity Spoofing on Order Create**: User `uid_A` creates `/orders/SNK-9001` with `{ userId: "uid_B", ... }`.
2. **Shadow Field Injection on Profile**: User `uid_A` creates `/users/uid_A` with extra ghost field `{ isAdmin: true, role: "superadmin" }`.
3. **Shadow Field Injection on Order**: User `uid_A` creates `/orders/SNK-9002` with extra field `{ paymentVerified: true }`.
4. **Unverified Email Spoofing**: User with `email: "vikasuikey123@gmail.com"`, `email_verified: false`, no `phone_number` tries to create `/orders/SNK-9003`.
5. **Cross-User PII Read**: Authenticated `uid_B` calls `get(/users/uid_A)`.
6. **Blanket User List Scraping**: Authenticated `uid_A` calls `list(/users)`.
7. **Unscoped Order List Scraping**: Authenticated `uid_A` queries `collection('orders')` without `where('userId', '==', 'uid_A')`.
8. **ID Poisoning**: User attempts to write `/orders/../../../etc/passwd` or a 1.5KB junk document ID.
9. **Client Timestamp Forgery**: User submits `createdAt: Timestamp.fromMillis(1000)` instead of `serverTimestamp()`.
10. **Unbounded Array / Resource Exhaustion**: User submits an order with 25 items (`items.size() > 20`) or a 5,000-char shipping address.
11. **Negative / Manipulated Total**: User submits `{ subtotal: -500, total: -100 }`.
12. **Post-Checkout Tampering**: Order owner `uid_A` attempts `update` or `delete` on `/orders/SNK-9001` to change `total` to `0` or `status` to `'Delivered'`.
