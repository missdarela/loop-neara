# FYND — DATA BREACH RESPONSE PROCEDURE

**Version:** 1.0
**Status:** INTERNAL — NOT FOR PUBLICATION
**Audience:** Founder (sole operator until incorporation/staffing)
**Legal basis:** Nigeria Data Protection Act 2023 (NDPA) — notification duties **[LAWYER REVIEW: confirm trigger threshold and timelines before relying on this procedure]**

---

## 1. Purpose

Define how FYND detects, contains, assesses, notifies and records personal-data breaches, and how incidents are reviewed afterwards.

A **personal data breach** is any incident where personal data is accidentally or unlawfully destroyed, lost, altered, disclosed or accessed without authorisation — e.g. leaked credentials, exposed database, stolen session tokens, misconfigured public bucket, provider breach affecting FYND data.

## 2. Roles

- **Incident owner:** Founder (detect → contain → assess → notify → record).
- **Escalation:** Nigerian data-protection counsel + NDPC (where notification is required).
- Until FYND incorporates, the founder holds all roles; reassess on staffing.

## 3. Procedure

### Phase 1 — Detect & contain (immediate)

1. **Detect.** Sources: error monitoring, host/security alerts, user reports, provider notifications, suspicious logs.
2. **Stop the bleeding.** Depending on the incident:
   - Rotate compromised secrets (`JWT_SECRET`, DB credentials, `RESEND_API_KEY`, Cloudinary keys) — update env + redeploy.
   - Disable the affected feature/endpoint.
   - Revoke sessions if token material leaked (rotate `JWT_SECRET` invalidates all user JWTs).
   - Take the affected system offline if needed.
3. **Preserve evidence.** Screenshot logs, export relevant records, note timestamps — before cleanup.

### Phase 2 — Assess (within 24 h)

Record in the **Breach Register** (`FYND-INTERNAL-DATA-PROTECTION-POLICY-REVISED.md` §9.2):

- What data categories were involved (credentials, emails, messages, media, location, etc.)
- Whose data (how many users, which categories)
- How the breach happened and whether it is ongoing
- Whether data was actually accessed/exfiltrated or only exposed
- Likelihood and severity of harm to data subjects
- Whether a **processor** (Cloudinary, Resend, Google, OSM, host, DB) was the source — if so, their notification obligations may apply too

### Phase 3 — Notify (per counsel-confirmed NDPA requirements)

- **NDPC:** notify where the breach is likely to result in risk to data subjects' rights — **confirm exact duty, threshold and deadline with counsel** [LAWYER REVIEW].
- **Affected users:** notify where risk to rights and freedoms exists; use the privacy/support contact once published.
- **Processors/contracts:** check provider DPAs for mutual notification duties.
- Document every notification (date, channel, content) in the register.

### Phase 4 — Recover & review

1. Restore service safely; verify no residual exposure.
2. Post-incident review (within 7 days): root cause, what worked, what failed.
3. Update this procedure, the access/secrets register, and relevant technical controls.
4. If the incident reveals a gap in the internal policy or retention schedule, update those documents.

## 4. Standing precautions (reduce breach likelihood)

- Secrets only in env vars; never in repo, logs, or frontend bundles. (Verified: no secrets in tracked files.)
- `JWT_SECRET` rotation procedure documented in `FYND-ACCESS-CONTROL-AND-SECURITY-POLICY.md`.
- Rate limiting + auth gates on all user endpoints; validation pipe whitelist.
- Passwords bcrypt-12; verification tokens SHA-256 hashed; no plaintext credential storage.
- Production DB credentials never in frontend env.

## 5. Register

Use the Breach Register template in the internal policy §9.2. Retain completed entries per the retention schedule (proposed ≥3 years — [LAWYER REVIEW]).

## 6. Open items before launch

- [ ] Counsel confirms NDPA breach-notification trigger, deadline and NDPC contact channel.
- [ ] Publish privacy/support contact so user notification has a destination.
- [ ] Confirm host/provider security-alert channels (F1/F2).
