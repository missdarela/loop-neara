# FYND — Product Requirement Mismatches

Where the implementation diverges from the confirmed product
requirements in the audit brief. Only confirmed mismatches — not
style preferences.

## Confirmed mismatches

| # | Requirement | Reality | Severity |
|---|---|---|---|
| 1 | **Following** — "posts from followed Creators" + vendor discovery | `CreatorFollow` only; **stores/vendors cannot be followed**, so the Following tab can never contain vendor content | Medium — either add StoreFollow or accept creator-only |
| 2 | **Messages** — "both users see the correct unread counts" + notifications implied | Conversation + unread work, but **no MESSAGE notification type** — vendors get no alert for new shopper messages | High — breaks the marketplace contact loop in practice |
| 3 | **Business verification** — "customer trust, not a prerequisite" | `VendorStatus.PENDING_VERIFICATION` exists but **no code writes it**; no verification flow or badge exists at all | Medium — trust feature entirely absent |
| 4 | **Account hub** — personal profile for all account types | `ProfileEditor` is correctly shared — **reported `requireVendor` restriction does not exist**; requirement met | None — verified clear |
| 5 | **Reviews** — shopper notified of vendor reply (implied by journey) | `NotificationType` lacks a review-reply type; shopper must revisit the store page | Low–Medium |
| 6 | **Vendor suspension** — a real lifecycle state | Enforced, but **unsettable** — no admin/API path produces SUSPENDED | High — the state is untestable without DB writes (Day 4.8 had to flip via Prisma) |
| 7 | **Account security** — implied by account hub | No password change/recovery, email change, or account deletion anywhere | High — a real marketplace cannot ship without recovery |
| 8 | **PrimaryIntent** — "legacy metadata, not an authorisation mechanism" | Verified — capability checks use Vendor/CreatorProfile presence, not intent | None — requirement met |
| 9 | **Single unified feed** — "do not introduce a second For You" | One feed service (listings + creator interleave); video-posts feed never shipped | None — requirement met |
| 10 | **Creator rules** — video|image|image-carousel, no mixed/GIF | Enforced server-side; legacy mixed posts retained + renderable | None — requirement met |
| 11 | **Listing rules** — VIDEO 1–3×30–180s, IMAGE 2–10, no mixed | Enforced server-side + PATCH matrix verified | None — requirement met |
| 12 | **Open reviews** — rate without purchase verification | Correctly open; verified badge absent; one review per customer per store | None — requirement met |
| 13 | **Christmas Market schedule** | Zero implementation exists; the original roadmap document is not in the repo | Schedule at risk — needs re-baselining |
| 14 | **Render deployment** — "verify actual role" | No render.yaml/Dockerfile/CI in repo; Render is unconfigured | Deployment config absent |

## Requirement ambiguities needing a decision

- **Store following:** is vendor-following a product requirement or
  intentionally creator-only? Affects Following tab scope.
- **Message notifications:** in-app only (add type) or also email?
  MailService is ready either way.
- **`/creator/settings`:** expected by the Day 5 Creator Studio audit
  brief's section list but no route exists.
- **VideoPost:** keep serving legacy rows or migrate/archive them —
  needs data check + product call (see redundancy report).
