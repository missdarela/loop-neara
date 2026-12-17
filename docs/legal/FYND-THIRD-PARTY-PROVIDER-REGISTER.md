# FYND — THIRD-PARTY PROVIDER REGISTER

**Version:** 1.0
**Status:** INTERNAL — NOT FOR PUBLICATION
**Audience:** Founder
**Rule:** every provider that processes personal data must appear here BEFORE it is enabled. Review quarterly or on provider change.

---

## 1. Register

| Provider | Purpose | Data categories sent | Provider region | DPA / terms reviewed | International transfer mechanism | Status / notes |
|---|---|---|---|---|---|---|
| **Cloudinary** | Image/video upload, storage, CDN delivery | User media files (listing images/videos, avatars, store media, creator posts); may contain incidental personal data in content | [CONFIRM account region] | [ ] — check plan for DPA | Standard contractual clauses / adequacy — [LAWYER REVIEW] | ACTIVE. Public URLs by design. |
| **Resend** | Transactional email (account verification, vendor contact verification) | Recipient email, name, verification link (contains token — hash-only server-side), sender metadata | US (verify) | [ ] | [LAWYER REVIEW] | CODE READY — **delivery pending `RESEND_API_KEY` + verified sending domain + DNS**. Until configured, dev logs links / prod returns 503. |
| **Google** | "Continue with Google" OAuth sign-in | Email, name, profile picture URL; `email_verified` claim | Global | [x] Google's own terms | Google's terms / adequacy — [LAWYER REVIEW] | ACTIVE. Only `email_verified === true` accepted. |
| **OpenStreetMap Nominatim** | Place search / geocoding / reverse geocoding | Search text, selected coordinates, (browser-direct calls) | International public service | Public service — no contract possible | Documented exception — usage policy compliance | ACTIVE via frontend (`src/lib/geocoding.ts`). No SLA; plan fallback/self-host at scale (T10). |
| **Frontend hosting** | Website/app delivery | Request logs, IPs, static assets | [CONFIRM — F1] | [ ] | [ ] | UNCONFIRMED |
| **Backend hosting** | API + business logic | All request data in transit; server logs | [CONFIRM — F2] | [ ] | [ ] | UNCONFIRMED |
| **Database hosting (MySQL)** | Primary data store | All platform data at rest | [CONFIRM — F3] | [ ] | [ ] | UNCONFIRMED — backups unverified (F4) |
| **Backup storage** | DB/media backups | Copies of all data | [CONFIRM — F4] | [ ] | [ ] | UNVERIFIED |
| **Email DNS / domain registrar** | Sending domain for Resend | Domain/DNS records | [CONFIRM] | n/a | n/a | Pending with Resend setup |

## 2. Providers checked and NOT in use

- No advertising networks, ad trackers, or third-party analytics SDKs found in code (verify before launch — F7).
- No payment processor currently integrated (FYND is discovery/connection only — ToS §15).
- No SMS provider.
- No error-monitoring SaaS confirmed (server logs only — confirm F1/F2 host logging).

## 3. Onboarding a new provider — checklist

1. Record in this register: purpose, data categories, region, contract status.
2. Review provider privacy terms + DPA availability; sign DPA where offered.
3. Assess international transfer mechanism under NDPA (counsel if uncertain).
4. Minimise data sent — send only what the feature needs.
5. Update Privacy Policy §6.2/§7 provider list before or at launch of the feature.
6. Set review date (quarterly cadence).

## 4. Open items

- [ ] F1/F2/F3 hosting + DB providers confirmed and added.
- [ ] F4 backup provider confirmed.
- [ ] Cloudinary region + DPA status confirmed (F5).
- [ ] Resend domain verified (F6).
- [ ] Counsel reviews transfer mechanisms for each row ([LAWYER REVIEW]).
