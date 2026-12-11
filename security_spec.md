# TicketWave Firestore Security Specification

## 1. Data Invariants
1. **Master Source of Truth**:
   - `/settings/payout` holds the public checkout PhonePe/UPI handle and instructions; only the verified Admin (`automationaitech13002ece@gmail.com` with `email_verified == true` or `/admins/{uid}`) can create, update, or delete it.
   - `/orders/{orderId}` belongs to `buyerUid` (`request.auth.uid`) and is readable only by the owning buyer or the verified Admin.
   - `/utr_claims/{utrKey}` locks a unique 12-digit UTR atomically (`existsAfter`) with `/orders/{orderId}` so no buyer can reuse a submitted UTR.
2. **State Integrity**:
   - Buyers can create orders only with initial statuses (`pending_verification`, `box_office`, `demo`). Only Admin can transition `verificationStatus` to `verified` or `rejected`.
3. **Immutable Fields**:
   - `orderNumber`, `buyerUid`, `total`, `items`, `utrRef`, `utrKey`, `paymentMethod`, `deliveryMethod`, `attendeeName`, `attendeeEmail`, `date`, and `createdAt` cannot change after creation.
4. **PII Isolation**:
   - Orders contain `attendeeEmail` and `attendeeName` and are strictly restricted on both `get` and `list` to `buyerUid == request.auth.uid` or `isAdmin()`.

## 2. Dirty Dozen Attack Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Settings Tamper**: `update /settings/payout` with `auth == null` -> DENIED.
2. **Non-Admin UPI Hijack**: Signed-in verified customer updates `/settings/payout` -> DENIED (`!isAdmin()`).
3. **Shadow Field Injection on Settings**: Admin writes `/settings/payout` with extra key `isSystem: true` -> DENIED (`hasOnly`).
4. **Unverified Email Spoof**: User with `email: 'automationaitech13002ece@gmail.com'` and `email_verified: false` reads or writes `/orders` -> DENIED.
5. **Identity Spoofing on Order Create**: Buyer A creates `/orders/TW-99999` with `buyerUid: "buyerB"` -> DENIED.
6. **Self-Verify State Shortcutting**: Buyer creates `/orders/TW-99999` with `verificationStatus: "verified"` -> DENIED.
7. **Orphaned UTR Claim**: Buyer creates `/utr_claims/412899001234` without creating the matching `/orders/{orderNumber}` in the same batch -> DENIED (`existsAfter`).
8. **Duplicate UTR Replay**: Buyer attempts `create /utr_claims/412899001234` when document already exists -> DENIED (`create` fails on existing doc).
9. **Blanket Order Scraping**: Non-admin buyer calls `list /orders` without `where('buyerUid', '==', uid)` -> DENIED (`resource.data.buyerUid == request.auth.uid`).
10. **Cross-Buyer Order Read (PII Leak)**: Buyer B calls `get /orders/TW-10001` belonging to Buyer A -> DENIED.
11. **Buyer Tampering Total / Items After Create**: Buyer updates `/orders/TW-10001` changing `total` to `1` -> DENIED.
12. **Resource Poisoning / Invalid ID**: User attempts `create /orders/` with 500-char ID or invalid characters `TW$bad/id` or `items` > 10 entries -> DENIED.
