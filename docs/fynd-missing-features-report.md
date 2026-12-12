# FYND — Missing Features Report

Features with **no meaningful implementation** (schema + backend +
frontend all absent) or effectively absent. Ordered roughly by user
impact, grouped by workstream.

## Account lifecycle (highest user-facing impact)

1. **Password recovery** — no endpoint, token model or email. A user
   who forgets their password is permanently locked out.
   `MailService` (Resend) is already built to carry reset links —
   the mail path exists, the feature does not.
2. **Password change** — authenticated users cannot rotate passwords.
3. **Email change** — `PATCH /users/me` has no email field; no
   re-verification flow.
4. **Account email verification** — registration accepts any email;
   `User` has no `emailVerified` flag. Impacts notification email
   trust and recovery security.
5. **Account deletion** — no endpoint, no `deletedAt`, no anonymise
   path. Required for GDPR erasure; cascades already exist on most
   user-owned rows (Notification/Comment/etc. use Cascade/SetNull).
6. **Session management** — single stateless JWT; no refresh tokens,
   device list, or server-side revocation. Logout is client-side only.
7. **General account settings** — no `/account/settings` for shoppers
   (security, preferences live nowhere for non-vendors).

## Communication & trust

8. **Message notifications** — `NotificationType` has no MESSAGE value;
   a vendor must manually check the inbox to learn of a shopper's
   message. Probably the single most impactful product gap in the
   marketplace loop.
9. **Vendor-reply notification** — shoppers aren't told when the store
   answers their review (no `REVIEW_REPLY` type).
10. **Notification preferences** — no per-type opt-outs.
11. **Email notifications** — in-app only; `MailService` unused for
    notifications.
12. **Push notifications** — nothing.
13. **Store/vendor following** — `CreatorFollow` exists; there is no
    way to follow a *store*. The Following tab is creator-posts only.

## Moderation & support

14. **Moderation consumer** — review/reply/comment/message reports all
    persist with statuses and reason enums, but nothing reads them.
    HIDDEN/REMOVED are settable only via direct DB writes (Day 4.6
    MOD-01).
15. **Vendor suspension trigger** — suspension is enforced everywhere
    (listings, replies, reviews, banner) but no API sets
    `VendorStatus.SUSPENDED`.
16. **Appeals** — a suspended user has no recourse path.
17. **Help centre / support tickets** — no routes, models or UI.
18. **Prohibited-content policy** — no policy definitions or
    enforcement layer.

## Administrative

19. **Admin platform wholesale** — no role field, guard, module or UI.
    Blocks items 14–18 from ever becoming operational.

## Big-ticket roadmap items (planned, zero code)

20. **Christmas Market & Events** — no models, routes or UI. All
    prerequisites (stores, listings, geo, categories) exist.
21. **Payments & monetisation** — nothing; no provider deps.
22. **Business verification** — `PENDING_VERIFICATION` enum member is
    never written; intended trust-signal unimplemented.

## Legal & compliance (everything)

23. Terms/Privacy/Vendor/Creator/Community/Cookie/Returns/Event-
    Organiser policy pages — none.
24. Consent & acceptance records — none.
25. Data export / privacy requests — none.
26. Retention, backup-deletion, DPA/processor register, international
    transfer, breach process — none.

## Smaller product gaps

27. Creator analytics (only follow counts exist).
28. `/creator/settings` route absent.
29. Media/attachment messages (`MessageType` TEXT only).
30. Feed personalisation/ranking (interleave + geo only).

## What is NOT missing (frequently misjudged)

- Unified Window Shop feed, Nearby with persisted manual location,
  search/autocomplete — done.
- Multi-store management, listing image/video rules — done.
- Reviews lifecycle, replies, reporting, aggregates — done.
- Messaging, blocking, unread — done.
- Store contact verification email path — done (Resend).
