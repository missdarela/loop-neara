# FYND Window Shop Design Specification — Revision Summary

**Spec revised:** `docs/design/FYND-WINDOW-SHOP-DESIGN-SPECIFICATION.md` (v1.0 → v2.0)
**Source:** `docs/design/FYND-WINDOW-SHOP-SPECIFICATION-REVIEW.md` — rating was **READY WITH REVISIONS**
**Audits:** `docs/audits/FYND-WINDOW-SHOP-DESIGN-AUDIT.md`, `docs/audits/FYND-WINDOW-SHOP-DESIGN-AUDIT-ADDENDUM-PROMO-ADS.md`

All Critical and High findings are resolved; applicable Medium UX/accessibility findings are addressed. Items requiring owner approval or engineering review are explicitly marked 🟡/🔧 — none are silently treated as decided.

---

## 1. Review findings → resolutions

### Critical

| Finding | Resolution | Spec section |
|---|---|---|
| **C1** — 480 px 9:16 stage (~853 px tall) can't fit 1366×768 laptops | Replaced fixed width with explicit sizing rule: `stageHeight = min(viewportH − chrome, max)`, `stageWidth = stageHeight × 9/16`, clamped 280–480 px; collapses to grid below floor; no page-level scroll in theatre mode. Worked examples added for 1366×768 (~315 px stage), 1440×900 (~383 px), 1920×1080 (~439 px + panel), 2560×1440 (480 px cap). Panel hides first when space is tight. | §4.3, §4.6, §13.11 |

### High

| Finding | Resolution | Spec section |
|---|---|---|
| **C2** — rail scope ambiguous across theatre/grid tabs | Resolved: the shell (rail + top bar) **persists across all six feed tabs**; only the centre region swaps theatre↔grid. Rail items pointing at browse tabs remain meaningful; no unmount on tab switch. | §4.1, §4.2 |
| **C3** — sponsored injection vs. cursor pagination undefined | Added a full product/architecture contract (§8.3): server-controlled placement, per-page deterministic slot splicing, synthetic `sponsored:` ID namespace, cursor tracks organic items only, no skips/dupes, ≤1 per 8 organic, never adjacent, session dedupe. Exact algorithm marked 🔧 engineering decision. | §8.3, §13.2 |
| **C4** — deal behaviour on listing price edits unspecified | Added §7.4 lifecycle table covering all six events (pending-edit revalidation, active-edit → `NEEDS_REVIEW`, price-integrity invariant, unpublished/ineligible, expiry, early end). `NEEDS_REVIEW` state added to the state machine. Policy flagged 🟡 for owner approval with recommended default. | §7.2–7.4, §9 |

### Medium UX/accessibility

| Finding | Resolution | Spec section |
|---|---|---|
| **U1** — item navigation left open | Decided: visible prev/next chevrons + Arrow-key navigation + wheel/trackpad on desktop; no scroll-snap on desktop; item counter via `aria-live`. | §4.3 |
| **U2** — no accessibility spec | New §10.4: keyboard map, focus indicators, SR labels/item counter, contrast, reduced-motion (extends `usePlaybackPrefs`), playback-control a11y, panel semantics. | §10.4 |
| **U3** — mobile safe-area gaps | Added safe-area rules: `env(safe-area-inset-*)` on rail/overlays/sheets, badge minimum spec (≥20 px, ≥4.5:1), mobile "From This Store" parity via listing detail. | §5 |
| **U4** — deal form unspecified | Form spec added: validation rules (promo < listing price, endsAt > startsAt, proposed 90-day cap 🟡), live shopper-preview row, server-side one-active-deal rule. | §7.2 |
| **U5** — campaign form scope unclear | v1 scope fixed: listing picker + placement scope + schedule only; budget/targeting fields hidden (not disabled) until pricing decided. | §8.2 |
| **U6** — "Related" tab could fake relevance | Renamed to **"Up next"** (honest sequential label); "From This Store" remains the only semantically-related tab and is listings-only. | §4.4, §11 |
| **U7** — listing-mode eligibility unclear | Eligibility rule added: PUBLISHED + promotable media + ACTIVE vendor/store; placement×mode matrix deferred as 🔧 Phase 3 engineering decision. | §6.2 |
| **T1** — mount-state matrix missing | Added §4.6 mount-state matrix table: exactly what persists/resets across item change, tab swap, and breakpoint cross. | §4.6 |
| **T2** — status derivation could diverge | Single server-side `effectiveStatus(now)` required for shopper/vendor/admin surfaces. | §7.3, §7.5 |
| **T3** — From This Store fetch churn | Per-store-slug session caching specified. | §4.4 |
| **T4** — anonymous rail contents | Proposal recorded: public items only (matches SiteMenu); marked 🟡 for owner confirmation. | §4.2, §14.7 |

### Roadmap (review §7 recommendations applied)

- Messages total-unread endpoint explicitly assigned to **Phase 1**.
- Phase 3 now explicitly **blocked on the payment-approach decision** (§14.1) — campaign status semantics depend on it.
- Deferred features (FYND Picks, Trending, Popular Searches, Christmas) confirmed absent from all phases.
- Phase 1 scope note: Comments + Up next + From This Store; "Related" cut if schedule-pressed (Comments alone justifies the panel).

---

## 2. What changed (summary by section)

- **§4.3 rewritten** — fluid stage sizing formula + worked viewport examples + decided navigation model.
- **§4.1/§4.2 clarified** — persistent shell across all tabs; anonymous rail proposal.
- **§4.4 revised** — "Up next" rename, caching, honest-label rule.
- **§4.6 expanded** — breakpoint table + mount-state matrix.
- **§5 expanded** — safe-area, badge spec, mobile parity note.
- **§7.2/§7.4 added** — form spec, `NEEDS_REVIEW` state, six-event lifecycle table.
- **§8.2/§8.3 added** — v1 campaign form scope, full sponsored pagination contract.
- **§9 updated** — `/admin/deals` gains `NEEDS_REVIEW` queue.
- **§10.3/§10.4 added** — badge specs, accessibility requirements.
- **§11/§12/§13/§14 updated** — classifications, roadmap gates, risks, decision list.

## 3. Issues remaining unresolved

**🟡 Owner approval required (11 items, §14):**
1. Promote Video payment approach — **blocks Phase 3**
2. `NEEDS_REVIEW` price-edit policy (recommended default provided)
3. Campaign pricing/packages
4. Ad placement defaults + Following-feed ads
5. Service-listing deal-type rules
6. Deal max duration (proposed 90 days)
7. Anonymous rail contents (proposed: public only)
8. Short-laptop stage floor (~315 px vs grid fallback)
9–11. FYND Picks / Trending / Popular Searches / Christmas Market — deferred pending data decisions

**🔧 Engineering review required:** sponsored slot algorithm, session-dedupe storage, sponsored DTO shape, `effectiveStatus` implementation, placement×listing-mode matrix, messages-unread endpoint shape.

## 4. Final readiness assessment

**READY** — with the explicit caveat that "ready" means *ready for Phase 0/1 implementation planning*. All Critical/High review findings are resolved in the document; remaining items are correctly quarantined as owner decisions (🟡) or engineering decisions (🔧) rather than hidden assumptions. Phase 2 can begin once the 🟡 deal-policy items are answered; Phase 3 cannot begin until the payment approach is decided.

---

*Documentation only. No application code, schema, migrations, data, configuration or audit/review documents were modified. No commits, pushes or deployments performed.*
