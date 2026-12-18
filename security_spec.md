# One More Scoop Firestore Security Specification

## 1. Data Invariants
1. **Strict RBAC & Zero Self-Promotion**: Only the bootstrapped Store Owner (`hashcracker444@gmail.com`, verified email) or a verified user whose `/users/{uid}.role == 'Store Owner'` is an Admin. Non-admin users can never self-assign `Store Owner` or arbitrary staff roles without a matching active `/staffInvites/{inviteId}` document verified against `request.auth.token.email`.
2. **PII Isolation**: `/users/{userId}`, `/orders/{orderId}`, `/cateringInquiries/{inquiryId}`, and `/adminSessions/{sessionId}` never permit blanket `isSignedIn()` reads or unscoped list queries. Users may only access their own records; authorized staff/admins access operational records.
3. **Strict Timestamps & Immutability**: All `createdAt`, `updatedAt`, and `signedInAt` fields must equal `request.time`. Immutable fields (`uid`, `email`, `customerUid`, `createdAt`) cannot be altered on update.
4. **Terminal State Locking**: Once an `Order` reaches `Delivered` or `Cancelled`, or a `CateringInquiry` reaches `Completed` or `Cancelled`, non-admin staff cannot mutate it further (`isAdmin()` escape hatch retained).
5. **Path ID & Size Hardening**: Every document ID on single-doc operations matches `^[a-zA-Z0-9_-]+$` (`<= 128` chars) and every string has explicit `.size()` bounds.

## 2. The Dirty Dozen Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Role Escalation on Create**: Uninvited user creates `/users/{uid}` with `{"role": "Store Owner"}`.
2. **Self-Role Escalation on Update**: Customer updates `/users/{uid}` changing `role` to `"Outlet Manager"`.
3. **Unverified Admin Email Spoof**: Request with `email == 'hashcracker444@gmail.com'` and `email_verified == false`.
4. **Shadow Field Injection**: Update to `/storeConfig/main` adding unexpected field `{"isFree": true}`.
5. **Cross-User PII Read**: Customer A requests `get` on `/users/customerB`.
6. **Unscoped List Scraping**: Customer A runs `list` on `/orders` without `customerUid == auth.uid`.
7. **ID Poisoning**: Create `/menuItems/../../poisoned!id_1500_chars` violating `isValidId()`.
8. **Client Timestamp Forgery**: Create `/orders/ord_1` with backdated `createdAt` not equal to `request.time`.
9. **Terminal Order Tampering**: Non-admin staff updates an order whose existing `status` is `'Delivered'`.
10. **Immutable Owner Tampering**: Update `/orders/ord_1` attempting to rewrite `customerUid`.
11. **Value Poisoning**: Update `/storeConfig/main` setting `storeName` to a 5,000-char string or boolean.
12. **Audit Log Tampering**: Staff attempts `update` or `delete` on `/adminSessions/{sessionId}`.
13. **Private Margin Leakage**: Unauthenticated visitor or Customer reads `/catalogueItems/{itemId}/privateMeta/{metaId}`.
14. **Client Quote Amount Tampering**: Customer updates `/quotations/{quoteId}` trying to modify `grandTotalInr`, `discountValue`, or `items` instead of approval fields only.
15. **Vendor Payout Exposure**: Customer lists `/paymentLedger` where `direction == 'vendor_payout'`.

