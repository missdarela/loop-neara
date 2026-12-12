# FYND — Master Roadmap Reconciliation

Consolidates all known milestones without replacing prior decisions.
Sources: Day 4.6 audit, Day 4.7 remediation, Day 4.8 regression/UAT
reports, Day 5 Creator Studio audit, cross-persona UAT report, this
master audit. Christmas Market and Admin Dashboard roadmaps are
referenced in the brief but **not present in the repo** — their
placement below preserves the intent (events before/at season, admin
before launch) without inventing dates.

> **2026-12-12 update — cumulative, not a replacement.** Wave labels are
> now mapped onto the confirmed **Day 1 / Day 2 / Day 3** delivery
> structure. All prior milestones, dependencies and the original
> Christmas Market objective are preserved. New confirmed product
> decisions (video rules, playback architecture, video-posts
> retirement) are integrated; Payments remain explicitly excluded.

## Confirmed product decisions (2026-12-12)

| # | Decision |
|---|---|
| 1 | Creator video duration: **5–180 seconds** (min 5, max 180) |
| 2 | Exactly **one** video per Creator post |
| 3 | Creator image posts: **1 image** or image-only carousel of **2–10** |
| 4 | Creator mixed media and video carousels **prohibited** |
| 5 | Feed autoplay defaults to **muted** |
| 6 | Users can enable sound via playback controls |
| 7 | Orphaned **Video Posts API is retired safely** (see `fynd-video-posts-api-retirement-plan.md`) |
| 8 | Historical data must not be casually deleted during retirement |
| 9 | A **shared video player** serves Creator videos and Vendor listing videos — content models stay separate, shared playback must not merge business rules |
| 10 | Vendor listing media rules **unchanged**: 1–3 videos × 30–180s, or 2–10 images, never mixed |

Implementation detail lives in `fynd-video-playback-implementation-plan.md`.

## Completed (evidence-backed)

| Milestone | Evidence |
|---|---|
| Auth + global username (Day 2) | e2e 27/27, gate + legacy accounts |
| Discovery/search/nearby (Day 3) | day3 batches, feed unified |
| Vendor onboarding/stores/listings (Day 4 batches A/B) | batchA/B specs, 74+45 backend tests |
| Engagement (reactions/comments/saves/notifications) | engagement spec, 40 unit tests |
| Store Ratings & Reviews (open model) | day4-reviews spec, migration applied |
| Day 4.6 security audit | `day4-6-ratings-security-audit.md` |
| Day 4.7 remediation (9 findings) | `day4-7-remediation-report.md`, new migration |
| Day 4.8 platform regression + UAT | `day4-8-platform-regression-uat-report.md`, 257/261 e2e |
| Messaging + blocking | 30 unit tests + day4-8 journey |
| Day 5 Creator Studio audit | `day5-creator-studio-audit.md` — verdict: functionally complete, P2/P3 hardening list (CS-01…CS-11) |
| Reaction toggle fix + floating meaning label | `reaction-toggle-and-animation-fix.md` — viewer-sync stomp + busy race fixed; 9/9 + 21/21 e2e, 153 vitest (uncommitted work) |
| Brand logo update (light/dark + size) | `FyndLogo.tsx` + `fynd-logo-light.png` (uncommitted work) |
| Cross-persona UAT on dedicated test env | `fynd-cross-persona-uat-report.md` — 285 executed, 282 pass, 0 app-bug failures; `fynd-test` worktree live |

## In progress

| Milestone | Status |
|---|---|
| Uncommitted work landing | Reaction fix, logo update and related specs are uncommitted in `loop-neara` — commit before branching further work |
| Video Posts API retirement | Batch 1 executed — module/schema/code removed + TEST-verified (`fynd-video-posts-api-retirement-plan.md` §11); **only main-DB `migrate deploy` remains, awaiting approval** |
| Shared video playback architecture | Plan written (`fynd-video-playback-implementation-plan.md`) — not started |
| Creator video duration enforcement (5–180s) | Decision made; `creator-posts.service.ts` has no duration check yet |

## Consolidated roadmap (no dates — sequencing only)

### Day 1 — Marketplace experience and account lifecycle
*(was Wave 1 — close the product core; now includes the approved
video playback workstream)*

1. **Creator Studio hardening** *(Day 5 audit carry-over)*
   - CS-01 `follow()` must honor `UserBlock` (P2 trust boundary)
   - CS-02 post-level report surface (schedule with Day-2 moderation)
   - CS-03 followers cursor, CS-04 `listMine` pagination, CS-05
     per-kind image size cap, CS-06 dead viewerId fields, CS-07 upload
     progress, CS-08 per-post metrics on manager cards
   - **NEW: creator video duration 5–180s server-side** (CS-11
     resolved — enforce like listings do via Cloudinary duration)
2. **Account lifecycle completion** *(P1 — blocks launch)*
   - Password recovery (MailService-ready), password change, email
     change + verification flag, account deletion, session/JWT
     revocation design, `/account/settings` home.
   - Authentication security items from the security audit (helmet
     timing re-baselined into Day 3 hardening; JWT revocation stays here).
3. **Video Posts API retirement** *(Batch 1 executed — near complete)*
   - Module/controller/service/DTOs/specs removed; `VideoPost` model +
     enum + back-relations dropped via migration
     `20261212215443_retire_video_posts`; verified on `loop_neara_test`.
   - Remaining: apply migration to `loop_neara` (approval-gated) +
     manual Cloudinary folder sweep.
4. **Shared video playback foundation** *(NEW — approved)*
   - Shared reusable `<VideoPlayer>` for Creator + Vendor content
     (models stay separate); muted visibility-based autoplay, one
     active feed player, sound toggle, play/pause, loop/replay,
     progress + seek, fullscreen, playback speed, captions when
     available, thumbnail/preload strategy, data-saving, buffering/
     error states, playback error monitoring.
   - Phase order per `fynd-video-playback-implementation-plan.md`:
     foundation → feed coordination → controls → Creator/Vendor
     integration → perf/reliability → UAT.
5. **Message + reply notifications** *(P1 product gap)*
   - Add MESSAGE (+ REVIEW_REPLY) `NotificationType`s, wire into
     services, preference surface.
6. **Notification centre and preferences**
   - `NotificationPreference` model + `notify()` gate (feeds CS-09/CS-10).
7. **Messaging enhancements** *(deferred scope, retained)*
   - Media/attachment messages remain post-launch candidates;
     near-term: inbox UI e2e, unread polish.
8. **Reviews P3 backlog** *(Day 4.6 carry-over)*
   - REV-02 mine-status, REV-04 edited semantics, UI-01/02, UX-01,
     PERF-01 + remaining e2e/UI coverage.
9. **Creator Studio remaining work** *(CS-09 settings section,
   CS-10 notification prefs — depend on item 6)*
10. **Regression and UAT** *(repeat — cross-persona env `fynd-test`
    now exists for this; re-run suite after reaction fix commits)*

### Day 2 — Admin, Trust, Safety and Legal
*(was Wave 2 + legal item from Wave 5)*

11. **Admin foundation** *(P1 enabler)*
    - `User.role`, admin guard, separate admin auth surface, audit-log
      model.
12. **User, Vendor, Store and Creator management**
    - Admin CRUD/review surfaces for all four entities.
13. **Moderation pipeline** *(consumes existing reports + CS-02)*
    - Report queue, status transitions, HIDDEN/REMOVED actions,
      reporter feedback; covers reviews/replies/comments/messages/**posts**.
14. **Suspensions, reinstatement and appeals**
    - Admin-set suspension, appeals, enforcement log; business
      verification flow (PENDING_VERIFICATION finally wired).
15. **Support**
    - Help centre, support tickets, prohibited-content policy, safety
      escalation.
16. **Terms and privacy documentation**
    - Policy pages, consent records.
17. **Data retention and privacy operations**
    - Data export + erasure (extends account deletion), retention/DPA/
      processor/breach docs.

### Day 3 — Christmas Market, Infrastructure and Launch
*(was Waves 3 + 5 — seasonal + readiness)*

18. **Christmas Market & Events** *(original seasonal objective
    preserved — see re-baseline note below)*
    - Event/organiser/application models, approval flow, vendor
      applications and approvals, vendor directories, event
      discovery + landing pages; reuses stores, listings, geo,
      categories.
19. **Store/vendor following** *(if required — decision pending)*
    - StoreFollow model + Following tab expansion.
20. **Security hardening**
    - helmet/security headers, admin-surface penetration review.
21. **Monitoring and error tracking**
    - Sentry or equivalent; playback-performance metrics wired into
      the same pipeline (Day-1 player exposes events).
22. **Production configuration**
    - Deployment config (Render or chosen platform), HTTPS/domain.
23. **Backups and recovery**
    - Configured backups + retention, recovery/rollback runbook.
24. **Production email**
    - Resend key in prod env; notification email path optional on top.
25. **Final regression, UAT and controlled launch**
    - Media-upload e2e path, OAuth e2e, component-DOM test infra,
      cross-browser projects, load checks, staged rollout.

### Deferred / excluded (preserved)

- **Payments** — explicitly **excluded** from the launch roadmap
  (previously Wave 4). No scheduling commitment; revisit post-launch.
- Feed personalisation, rich search, media messages, creator
  analytics depth — post-launch unless re-prioritised.
- Day 4.6 P3 backlog items not listed above.

## Dependencies / critical path

```
Account lifecycle ──┐
                    ├──> Legal & Privacy ──> Launch readiness ──> Launch
Admin foundation ──>┤
Moderation ─────────┘         ▲
Suspension/appeals ───────────┘
Christmas Market ◄── (seasonal deadline — independent of admin path)
Payments ◄── (EXCLUDED — requires verified vendors + legal basics if revived)
Message/reply notifications ◄── (independent, cheap, high value — early Day 1)
Video playback foundation ◄── (independent of admin path; gates Creator
                              video-duration enforcement UX and feed UX)
Video-posts retirement ◄── (independent; do before traffic grows —
                            shrinks attack surface and test spend)
```

- Critical path to a *safe* launch: account lifecycle → admin +
  moderation → legal → production readiness.
- Events is the only item with an external deadline; it does not
  depend on admin work and can run in parallel.
- Video playback is the largest Day-1 engineering item; it is
  independent of admin/legal and can run alongside them.
- Payments depends on trust/legal basics — remains excluded, not
  scheduled.

## Christmas Market re-baseline

The original objective (marketplace live for the Christmas Market
season) was written against a pre-audit timeline. Current actual
status: **all Day-1/2/3 prerequisite engineering is incomplete** —
account lifecycle, admin, legal and production readiness are all
unbuilt, and the events feature itself is zero-implementation. The
2025-12 season has been missed. Re-baselined target: **next seasonal
window**, with Day 3 scoped to deliver events + launch readiness
together. The original milestones (event creation, organiser
management, vendor applications/approvals, directories, discovery)
are preserved unchanged in item 18 — only the date baseline moved.

## Contradictions flagged for resolution

1. **Christmas Market schedule vs zero implementation** — RESOLVED
   for planning: re-baselined above. Product should confirm whether
   events ship in the next window or drop.
2. **Store following** — Following tab scope is creator-only; the
   brief implies vendor content should appear there. Decide:
   StoreFollow feature or creator-only tab. *(still open)*
3. **video-posts** — RESOLVED: retire safely per decision 7; audit
   confirms 0 rows and zero consumers (`fynd-video-posts-api-retirement-plan.md`).
4. **Admin auth model** — must be designed before moderation work
   (role claim vs separate surface), or rework is guaranteed. *(still open)*
5. **PENDING_VERIFICATION** — either implement business verification
   (Day 2, item 14) or drop the enum state. *(still open — Day 2 owns it)*
6. ~~**Creator video duration**~~ — RESOLVED: 5–180s (decision 1),
   enforcement queued in Day 1 item 1.
7. **Playback captions source** — "captions support when available"
   implies a caption asset/source that does not exist today;
   scoping note in the playback plan. *(open)*

## Deferred (previously agreed, preserved)

- Day 4.6 backlog items listed in Day 1.
- Feed personalisation, rich search, media messages, creator
  analytics depth — post-launch unless re-prioritised.
