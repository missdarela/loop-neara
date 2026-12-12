# FYND — Master Roadmap Reconciliation

Consolidates all known milestones without replacing prior decisions.
Sources: Day 4.6 audit, Day 4.7 remediation, Day 4.8 regression/UAT
reports, this master audit. Christmas Market and Admin Dashboard
roadmaps are referenced in the brief but **not present in the repo** —
their placement below preserves the intent (events before/at season,
admin before launch) without inventing dates.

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

## In progress

| Milestone | Status |
|---|---|
| Day 5 — Creator Studio Audit | scheduled next; not started |

## Consolidated roadmap (no dates — sequencing only)

### Wave 1 — close the product core (before new features)

1. **Day 5: Creator Studio Audit** *(committed next milestone)*
   - Read-only audit of creator surface; add `/creator/settings` +
     analytics gap analysis; legacy VideoPost decision (see 2).
2. **Account lifecycle completion** *(P1 — blocks launch)*
   - Password recovery (MailService-ready), password change, email
     change + verification flag, account deletion, session/JWT
     revocation design, `/account/settings` home.
3. **video-posts consolidation** *(decision + small work)*
   - Audit rows → retire module or keep legacy reads.
4. **Message + reply notifications** *(P1 product gap)*
   - Add MESSAGE (+ REVIEW_REPLY) `NotificationType`s, wire into
     services, preference surface.
5. **Ratings & Reviews P3 backlog** *(Day 4.6 carry-over)*
   - REV-02 mine-status, REV-04 edited semantics, UI-01/02, UX-01,
     PERF-01 + remaining e2e/UI coverage.

### Wave 2 — trust, safety & admin (unblocks marketplace quality)

6. **Admin foundation** *(P1 enabler)*
   - `User.role`, admin guard, separate admin auth surface, audit-log
     model.
7. **Moderation pipeline** *(consumes existing reports)*
   - Report queue, status transitions, HIDDEN/REMOVED actions,
     reporter feedback; covers reviews/replies/comments/messages.
8. **Suspension & enforcement**
   - Admin-set suspension, appeals, enforcement log; business
     verification flow (PENDING_VERIFICATION finally wired).
9. **Trust & support surface**
   - Help centre, support tickets, prohibited-content policy, safety
     escalation.

### Wave 3 — marketplace expansion

10. **Christmas Market & Events** *(seasonal priority — retain
    original schedule if season permits; otherwise plan next season)*
    - Event/organiser/application models, approval flow, vendor
      directories, event discovery + landing pages; reuses stores,
      listings, geo, categories.
11. **Store/vendor following** *(if required — decision pending)*
    - StoreFollow model + Following tab expansion.

### Wave 4 — monetisation

12. **Payments** *(full feature, planned)*
    - Provider selection, payment records, vendor fees/subscriptions,
      webhooks, refunds, reconciliation, financial reporting.

### Wave 5 — legal, launch readiness & polish (continuous → launch)

13. **Legal & privacy** *(P1 before any real users)*
    - Policy pages, consent records, data export + erasure (extends
      account deletion), retention/DPA/processor/breach docs.
14. **Production readiness**
    - Deployment config (Render or chosen platform), HTTPS/domain,
      helmet/security headers, monitoring + error tracking, backups +
      retention, prod email (Resend key), recovery/rollback runbook.
15. **Integration, regression & UAT** *(repeat per wave)*
    - Media-upload e2e path, OAuth e2e, component-DOM test infra,
      cross-browser projects, load checks.
16. **Launch.**

## Dependencies / critical path

```
Account lifecycle ──┐
                    ├──> Legal & Privacy ──> Launch readiness ──> Launch
Admin foundation ──>┤
Moderation ─────────┘         ▲
Suspension/appeals ───────────┘
Events ◄── (seasonal deadline — independent of admin path)
Payments ◄── (requires verified vendors + legal basics)
Message/reply notifications ◄── (independent, cheap, high value — do early in Wave 1)
```

- Critical path to a *safe* launch: account lifecycle → admin +
  moderation → legal → production readiness.
- Events is the only item with an external deadline; it does not
  depend on admin work and can run in parallel.
- Payments depends on trust/legal basics — sequence last before
  launch, not earlier.

## Contradictions flagged for resolution

1. **Christmas Market schedule vs zero implementation** — the brief
   references an original schedule; repo has no code or doc. Either
   re-baseline the season target or accept Wave-3 placement.
2. **Store following** — Following tab scope is creator-only; the
   brief implies vendor content should appear there. Decide:
   StoreFollow feature or creator-only tab.
3. **video-posts** — codebase spends 31 unit tests + API surface on a
   module nothing calls. Retire vs. legacy-serve — needs data audit.
4. **Admin auth model** — must be designed before moderation work
   (role claim vs separate surface), or rework is guaranteed.
5. **PENDING_VERIFICATION** — either implement business verification
   or drop the enum state; currently dead schema surface.

## Deferred (previously agreed, preserved)

- Day 4.6 backlog items listed in Wave-1.5.
- Feed personalisation, rich search, media messages, creator
  analytics depth — post-launch unless re-prioritised.
