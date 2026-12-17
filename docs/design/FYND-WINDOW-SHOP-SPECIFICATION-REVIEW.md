# FYND Window Shop Design Specification — Review & Validation

**Reviewed document:** `docs/design/FYND-WINDOW-SHOP-DESIGN-SPECIFICATION.md`
**References:** `docs/audits/FYND-WINDOW-SHOP-DESIGN-AUDIT.md`, `docs/audits/FYND-WINDOW-SHOP-DESIGN-AUDIT-ADDENDUM-PROMO-ADS.md`
**Review type:** Read-only product/UX/technical validation. Original specification not modified.

---

## 1. Executive assessment

The specification is unusually well-grounded: it was built directly from verified code findings, keeps confirmed/decided/recommended/pending states visually distinct, and correctly refuses to assume any billing, analytics or promotion infrastructure. Spot-checks against the codebase confirm its factual claims (`GET /listings/:slug/related` exists; messages expose only per-conversation `unreadCount`; feed tabs `foryou/nearby/products/services/stores/following` exist as described).

The main weaknesses are concentrated in three places: (a) the desktop stage sizing does not account for real laptop viewport heights at 9:16, (b) the rail's scope is ambiguous when the centre switches between theatre and grid tabs, and (c) several states and edge cases (price edits vs. active deals, cursor-safe ad injection mechanics, keyboard accessibility) are asserted but not specified. None are structural — all are resolvable with targeted revisions before implementation.

## 2. Overall readiness rating

**READY WITH REVISIONS**

The spec is a sound foundation for implementation once the Critical/High items in §4–§6 below are resolved. It is not ready to hand to an engineer unchanged.

## 3. Verified strengths ✅

- **Factual accuracy.** No claim of existing functionality that doesn't exist; every "MISSING"/"DEFER" item was independently confirmed in the audits and re-verified during this review (e.g. no global messages unread endpoint — `messages.service.ts` computes per-conversation counts only; `listings.controller.ts:81` confirms the related endpoint).
- **Honest labelling discipline.** The spec explicitly prohibits presenting interleaved-newest as personalisation, requires always-visible "Sponsored" badges, and forbids decorative chips — consistent with the audits' findings.
- **Mobile preservation.** Correctly identifies the existing snap-scroll feed as already matching the reference and refuses to port desktop chrome downward.
- **Feature separation.** Promo Deals (My Listings, no spend) vs. Promote Video (Promotions, paid) are cleanly separated in data model, workflow, status machines, admin surfaces and shopper labels — matching the confirmed product decision.
- **Admin reuse without assumption.** Both new admin queues are specified as *proposed*, reusing AdminGuard/moderation-audit patterns without claiming they exist.
- **Eligibility gating.** Correctly ties deal/campaign actions to `PUBLISHED` + `ACTIVE` vendor/store semantics already in the codebase (`assertVendorActive`).

## 4. Critical issues — must resolve before implementation

| # | Severity | Spec section | Issue | Recommendation |
|---|---|---|---|---|
| C1 | **Critical** | §4.3, §4.6 | **9:16 stage cannot fit common laptop viewports.** At 480 px wide the video is ~853 px tall. On a 1366×768 laptop (browser chrome leaves ~640–700 px) the stage must shrink to ~380 px wide or crop — the spec says "max-height constrained to viewport" but doesn't define the sizing rule, so two engineers will implement two different behaviours. | Specify an explicit rule, e.g. `stageWidth = min(480px, (viewportHeight − chrome) × 9/16)` with a minimum floor, and state whether the video letterboxes, scales, or the layout collapses to the existing grid below a height threshold. Decide now — it affects the whole centre-column layout. |
| C2 | **High** | §4.1 vs §4.3 | **Rail scope ambiguity across tabs.** The spec says the three-column layout applies to `foryou/nearby/following` "only" and browse tabs "keep the existing responsive grid" — but the rail contains links to Products/Services/Stores. If the rail unmounts when switching to a browse tab, navigation context is lost mid-session; if it persists, the "browse tabs keep existing layout" statement is contradicted. | Clarify: the Window Shop shell (rail + top bar) should persist for **all** feed tabs; only the centre region swaps between theatre (immersive tabs) and grid (browse tabs). This matches how the feed already works (one page, tab state). Rewrite §4.1 accordingly. |
| C3 | **High** | §4.4, §7.3 | **Active-deal vs. listing-price-edit conflict unspecified.** A deal stores a promo price relative to the listing price. If a vendor later edits `listing.price` below `dealPrice`, or raises it so the discount becomes meaningless, nothing in the spec says what happens. | Add a rule: on listing price update, if `dealPrice >= new price` (or discount < threshold), the deal transitions to a defined state (e.g. auto-`SUSPENDED`/needs re-review) rather than silently displaying an invalid offer. State the threshold rule as a pending product decision if needed. |
| C4 | **High** | §8.3, §13.2 | **Sponsored injection mechanics vs. cursor pagination unresolved.** Feed uses cursor pagination; sponsored items have no natural cursor position. "Inject inside the listings source stream at deterministic positions" is a risk note, not a mechanism. Naive injection either duplicates items across pages or breaks cursors. | Specify the mechanism in Phase 3 design: e.g. post-process each page response, splice sponsored items after organic position N using a deterministic slot index per page, never persisting them in cursor state, and dedupe by campaign ID per session. Add a requirement that sponsored items carry a synthetic ID namespace so infinite-scroll dedupe can't collide with organic IDs. |

## 5. Recommended UX improvements

| # | Severity | Spec section | Issue | Recommendation |
|---|---|---|---|---|
| U1 | Medium | §4.3 | Item navigation deferred as "scroll-snap **or** prev/next — pick one during implementation." A spec should decide; leaving it open invites rework. | Recommend **prev/next chevrons + keyboard arrows** for the desktop theatre (matches desktop interaction model; scroll-snap is a touch idiom). Mobile keeps its existing snap feed. Decide in spec. |
| U2 | Medium | §4.3, §4.4 | No accessibility requirements for the theatre or panel: focus order, `aria-current` on feed position ("Item 3 of 24"), keyboard access to like/comment/save, focus trap/return for comments panel, reduced-motion respect for autoplay. | Add an accessibility subsection: arrow-key navigation, visible focus rings, screen-reader item counter, `prefers-reduced-motion` autoplay opt-out (autoplay prefs system exists — extend it). |
| U3 | Medium | §5 | Mobile spec is preservation-only. Missing: safe-area inset handling for the action rail on notched devices, behaviour when a Promo Deal/Sponsored badge must render on small screens (badge legibility at 390 px), and whether the comments sheet needs a "related" affordance now that desktop has a panel. | Add three short mobile-state rules: safe-area padding on the rail, minimum badge size/contrast spec, and an explicit "From This Store" entry point on mobile (listing detail link) so feature parity isn't silently desktop-only. |
| U4 | Medium | §7.2 | Deal form is listed but not specified: no mention of validation (promo price > 0, end > start, max duration), no "preview" of how the badge/price will render, no duplicate-submission protection. | Add form validation rules and a live preview row; require one-active-deal-per-listing enforcement server-side (spec implies it, doesn't state it). |
| U5 | Low | §8.2 | Campaign form defers all targeting/duration/budget specifics pending business decisions — correct — but doesn't say what the form shows *meanwhile* or that v1 may ship with placement scope only. | State explicitly: v1 campaign form = listing picker + placement scope + schedule; budget/package/targeting fields are hidden until pricing is decided, not shown disabled. |
| U6 | Low | §4.4 | "Related" tab says v1 "may show next feed items instead" — this risks shipping a fake "related" label. | Either rename the v1 tab to something honest ("Up next") or drop it; never label sequential feed items as related. |
| U7 | Low | §6.2, §8.2 | Two entry points to Promote Video (Promotions area + My Listings row action) is good, but the spec doesn't say whether a listing with a video but IMAGE-only mode is eligible for Window Shop placement. | Add eligibility matrix: which listing modes/types may be promoted in which placements (ties to open decision §14.8 — keep consistent). |

## 6. Technical feasibility concerns

| # | Severity | Spec section | Concern | Recommendation |
|---|---|---|---|---|
| T1 | High | §4.6 | **Single-mount rule extension is non-trivial.** The existing `useMediaQuery` pattern mounts one breakpoint tree. Adding a theatre that swaps card composition per tab *and* per breakpoint multiplies mount states (mobile feed / tablet / desktop-theatre / desktop-grid × 6 tabs). Risk of video remounts on tab switch or breakpoint cross. | Require an explicit mount-state matrix in Phase 1 design and a rule that switching between immersive and browse tabs on desktop does not remount shared chrome; test video continuity across tab switches. |
| T2 | Medium | §7.4, §8.5 | Deal/campaign state machines need server-side time evaluation ("active only within window") — read-time filtering is specified for shoppers, but vendor/admin lists also need consistent "effective status" computation or they'll disagree (e.g. PENDING_REVIEW past end date). | Specify a single `effectiveStatus(now)` derivation used by all surfaces, computed server-side. |
| T3 | Medium | §4.4 | "From This Store" requires the current stage item to expose a store slug. Verified: listing items do; creator posts don't (spec already hides the tab for them — good). But feed items also include non-store listings? Confirmed listing cards carry slug; fine — just ensure the panel fetches lazily and caches per store to avoid refetch on every item. | Add caching note (per-store memoisation) — minor perf, prevents N+1 on scroll. |
| T4 | Low | §10.4 | "All new actions auth-gated server-side" — correct; but rail hides auth items for anonymous users, meaning anonymous desktop users lose Messages/Notifications/Following/Saved entirely. Spec intends this (same as SiteMenu) — just confirm it's deliberate, since the rail is more prominent than the popover. | Confirm product intent: anonymous rail shows public items only (recommended — matches current behaviour). |

## 7. Scope & MVP recommendations

The Phase 0–4 roadmap is realistic and correctly ordered, but two adjustments are recommended:

- **Phase 1 is the only true MVP-critical phase** for the redesign. Within it, **cut "Related" and "From This Store" panel tabs if schedule-pressed** — Comments alone justifies the panel; the store tab is a nice-to-have that needs lazy fetching and caching. Everything else in Phase 1 (rail, stage, header search entry) is core.
- **Phase 2 (Promo Deals) is correctly independent** and is the cheapest real commercial feature — it should be the first *feature* phase after Phase 1, as spec implies. No changes needed.
- **Phase 3 must not leak into MVP.** The spec already gates it behind a pending payment decision — reinforce by stating Phase 3 cannot begin until the payment approach (§14.1) is decided, since campaign status semantics (does `ACTIVE` require payment?) depend on it.
- **Phase 4 (analytics/billing) correctly last** — and "Popular Searches"/"Trending" remain DEFER until it exists; do not let any Phase 1–3 work create the impression they can ship earlier.
- **FYND Picks, Christmas Market:** correctly DEFER — keep them out of all phase scopes until separately approved.
- **Messages unread count:** small, real, and cheap — recommend pulling it into Phase 1 (it's a missing endpoint + badge, not a feature). Spec currently leaves it floating; assign it explicitly.

## 8. Pending product decisions (owner input required)

Unchanged from spec §14, restated by priority:

1. **Payment approach for Promote Video** — blocks Phase 3 campaign-status semantics entirely.
2. **Deal-vs-price-edit rule** (C3) — needs a product answer: auto-suspend? require re-review?
3. **Campaign pricing/packages** — none defined; UI stays generic.
4. **Ad placements beyond Window Shop** (incl. whether Following feed carries ads).
5. **Service-listing deal-type restrictions** (`servicePricingType` interplay).
6. **FYND Picks / Trending / Popular Searches / Christmas** — all need data/curation decisions first.
7. **Anonymous rail contents** — confirm public-only is intended (T4).

## 9. Section-by-section review

| Spec § | Verdict | Notes |
|---|---|---|
| §1 Exec summary | ✅ Sound | Accurate, properly scoped |
| §2 Product principles | ✅ Sound | "Real over decorative" is the right governing rule |
| §3 Audit summary | ✅ Verified | Claims spot-checked against code — accurate |
| §4 Desktop layout | ⚠️ Needs revision | C1 (stage sizing), C2 (rail scope), U1/U2 (nav decision, a11y), U6 (Related tab) |
| §5 Mobile | ⚠️ Minor gaps | U3 (safe-area, badge legibility, mobile store entry) |
| §6 Nav & dashboard | ✅ Sound | My Listings/Promotions split correctly implemented |
| §7 Promo Deals | ⚠️ Needs revision | C3 (price-edit conflict), U4 (form spec), state machine solid otherwise |
| §8 Promote Video | ⚠️ Needs revision | C4 (injection mechanics), U5/U7 (form scope, eligibility matrix) |
| §9 Admin experience | ✅ Sound | Reuse pattern correct; consider bulk-review later |
| §10 Design system | ✅ Sound | Tokens/typography/badges well-specified; add focus-ring spec (U2) |
| §11 Classification table | ✅ Sound | Honest; nothing deferred is implied shipped |
| §12 Roadmap | ⚠️ Minor | Assign messages-unread to Phase 1; gate Phase 3 on payment decision |
| §13 Risks | ✅ Good | C4 elevates risk #2 to a spec requirement |
| §14 Open decisions | ✅ Complete | Prioritised in §8 above |

## 10. Prioritised revision checklist

**Before implementation can start (Critical/High):**

1. **C1** — Define stage sizing rule for short viewports (explicit formula + collapse behaviour).
2. **C2** — Clarify rail persists across all feed tabs; only centre swaps theatre↔grid.
3. **C3** — Specify deal behaviour when listing price changes (or mark as pending decision).
4. **C4** — Specify sponsored-injection mechanism compatible with cursor pagination.

**Before Phase 1 build (Medium):**

5. **U1** — Decide desktop item navigation (recommend chevrons + arrow keys).
6. **U2** — Add accessibility requirements (focus, item counter, reduced motion).
7. **U3** — Add mobile safe-area/badge/mobile-store-entry rules.
8. **T1** — Require mount-state matrix for breakpoint×tab combinations.
9. Assign **messages unread endpoint** explicitly to Phase 1 scope.

**Before Phase 2/3 build (Medium/Low):**

10. **U4** — Deal form validation + live preview + server-side one-active-deal rule.
11. **U5/U7** — Campaign form v1 scope + listing-mode eligibility matrix.
12. **U6** — Rename or drop the "Related" v1 tab.
13. **T2** — Single server-side `effectiveStatus(now)` for deals/campaigns.

**Owner decisions needed (parallel track):**

14. Payment approach (§14.1), deal/price-edit rule, campaign pricing, ad placement defaults, service-deal rules, anonymous rail contents.

---

*Review completed read-only. No application code, schema, migrations, data, configuration or the original specification were modified. No commits, pushes or deployments performed.*
