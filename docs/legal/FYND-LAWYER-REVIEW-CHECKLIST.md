# FYND — LAWYER REVIEW CHECKLIST

**Purpose:** hand-off checklist for Nigerian legal review of the FYND legal pack.
**Documents for review:** `FYND-TERMS-OF-SERVICE-REVISED.md` (v1.2), `FYND-PRIVACY-POLICY-REVISED.md` (v1.2), `FYND-INTERNAL-DATA-PROTECTION-POLICY-REVISED.md` (v1.0), `FYND-TECHNICAL-DATA-PROTECTION-AUDIT.md`.
**Framework focus:** Nigeria Data Protection Act 2023 (NDPA), NDPC regulations/guidance, Nigerian Copyright Act 2022, FCCPA/consumer protection, marketplace liability.

> Items marked **[STATUTE?]** need confirmation of whether the obligation applies at FYND's scale/stage. Items marked **[DRAFT ISSUE]** flag wording in the revised drafts. Items marked **[MISSING INFO]** need business facts only the founder can supply.

---

## A. Data protection & NDPA 2023

- [ ] **Controller/processor classification** — confirm FYND (founder, unincorporated) is the data controller; whether FYND acts as processor for any vendor/creator processing. **[STATUTE?]**
- [ ] **Registration** — does FYND require NDPC registration as a Data Controller/Processor of *Major Importance* before launch, or is it below thresholds? What are the volume/data-type tests? **[STATUTE?]**
- [ ] **DPO** — is a Data Protection Officer mandatory at current scale? If yes, can the founder hold the role? **[STATUTE?]**
- [ ] **DPIA** — is a Data Protection Impact Assessment required before launch given messaging, location data and UGC? If so, scope it. **[STATUTE?]**
- [ ] **Breach notification** — confirm NDPC notification duty, trigger threshold and timeline; validate the internal Breach Register procedure against it. **[STATUTE?]**
- [ ] **Data subject rights** — confirm NDPA timelines/mechanics for access, rectification, erasure, restriction, objection, portability; confirm the manual-request procedure satisfies them. **[STATUTE?]**
- [ ] **Erasure feasibility** — RESOLVED in code: self-service `DELETE /api/users/me` anonymisation shipped (P0). Remaining question for counsel: is the anonymised residual set (declaration timestamps, `emailVerifiedAt`, `deletedAt`, archived listings until purge job) NDPA-compliant? **[STATUTE?]**
- [ ] **Age assurance** — is an unchecked 18+ self-declaration checkbox sufficient for an adult-only service, or does NDPA/child-data guidance require more? Note: the checkbox **is implemented** (P0) — confirm the approved approach is legally sufficient.
- [ ] **Cross-border transfers** — confirm lawful transfer mechanisms for Cloudinary, Resend, Google, OpenStreetMap Nominatim, hosting and DB providers under NDPA; whether standard contractual clauses or other instruments are needed. **[STATUTE?]**
- [ ] **Processor contracts** — review DPAs needed with each provider; OSM Nominatim is a public service with no contract — confirm this is defensible or requires an alternative. **[STATUTE?]**
- [ ] **Location data** — assess whether storing precise lat/lng (vendor/listing) plus opt-in device location triggers heightened obligations or consent requirements. **[STATUTE?]**

## B. Terms of Service review

- [ ] **§3.1 age clause** — confirm wording once the checkbox ships; decide whether guest browsing of age-restricted content needs separate gating.
- [ ] **§12 UGC licence** — review the licence grant (host, store, reproduce, display, distribute, format, adapt) for overbreadth; confirm alignment with Copyright Act 2022; confirm the "reasonable period in backups" survival clause is enforceable.
- [ ] **§12.5–12.7 copyright procedure** — validate the notice/counter-notice process against Copyright Act 2022 requirements; nominate the copyright contact + postal address. **[MISSING INFO]**
- [ ] **§15 payments disclaimer** — confirm it adequately preserves consumer rights given vendors are independent; flag anything implying FYND guarantees transactions.
- [ ] **§17 termination/deletion** — confirm retention carve-out wording matches the Privacy Policy and internal retention schedule.
- [ ] **§19–20 disclaimers/indemnity** — confirm enforceability under Nigerian consumer protection law; indemnity may be partially void — advise.
- [ ] **§23 dispute resolution** — the "negotiation, mediation, arbitration or court" line is unresolved; advise a concrete mechanism or delete pending a decision.
- [ ] **Operating identity** — advise on personal liability exposure of operating unincorporated; recommended incorporation structure/timing.
- [ ] **§28 contacts** — supply all "To be provided" items before publication. **[MISSING INFO]**

## C. Privacy Policy review

- [ ] **Lawful bases (§5)** — confirm the consent/contract/legal-obligation/legitimate-interests framing matches actual processing (e.g. legitimate interests for security/fraud, contract for core features).
- [ ] **Provider naming (§6.2/§7)** — confirm it is acceptable to name Cloudinary, Resend, Google, OSM Nominatim publicly; complete the `[CONFIRM BEFORE PUBLICATION]` hosting/DB placeholders. **[MISSING INFO]**
- [ ] **§3.1 account data** — verify the corrected statement (no account email/phone verification) is accurate; confirm Google sign-in data description.
- [ ] **§3.10 technical data** — confirm IP/logging statement matches host logging reality once hosting is confirmed.
- [ ] **§8 retention** — align public wording with the internal retention schedule once lawyer-approved.
- [ ] **§16 transfers** — confirm the safeguard language is sufficient or needs mechanism-specific commitments.
- [ ] **Children (§13)** — consistent with TOS §3.1 once the implementation lands.
- [ ] **Contact block (§20)** — privacy contact, support contact, business address, NDPC reference all required pre-publication. **[MISSING INFO]**

## D. Internal policy & operations

- [ ] Confirm the [REQUIRED PROCEDURE] items (privacy requests, breach response, moderation rota, processor management, access control) are operationally adoptable by a founder-only team.
- [ ] Review the §7 retention schedule proposals; set legally defensible periods.
- [ ] Confirm register templates (§9) satisfy NDPC record-keeping expectations.
- [ ] Advise on NDPC registration timing relative to launch.

## E. Missing business information (founder must supply)

- [ ] Legal/trading name and contact email, phone, postal address.
- [ ] Production hosting provider(s) and regions (frontend, backend, database).
- [ ] Database backup arrangements (frequency, retention, restore evidence).
- [ ] Cloudinary account region and whether a DPA is available on the plan.
- [ ] Whether Resend will be enabled for launch (sender domain, region).
- [ ] Whether `ADMIN_EMAILS` / moderation responsibilities will be founder-only.
- [ ] Intended launch date and expected initial user/vendor volume (affects NDPC thresholds).

## F. Pre-publication technical dependencies (engineering, not legal)

- [x] ~~Implement 18+ self-declaration checkbox at registration~~ — DONE (P0, server-stamped + JWT gate).
- [x] ~~Implement account deletion~~ — DONE (P0, self-service anonymisation).
- [ ] Fill `[CONFIRM BEFORE PUBLICATION]` placeholders in the Privacy Policy. — P0, blocked on founder D-items.
- [ ] Publish privacy/legal/copyright contact details across TOS §28, PP §20, in-app footer. — P0, blocked on founder D-items.
- [x] ~~Account email verification~~ — DONE in code (P0); delivery pending Resend config (D-10).
- [ ] (Recommended) Email verification, security headers, `trust proxy`, message delete, retention jobs. — P1/P2

---

**END OF CHECKLIST**
