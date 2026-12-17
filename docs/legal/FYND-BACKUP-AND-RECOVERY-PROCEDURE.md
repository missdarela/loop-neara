# FYND — BACKUP AND RECOVERY PROCEDURE

**Version:** 1.0
**Status:** INTERNAL — NOT FOR PUBLICATION
**Audience:** Founder
**Status of underlying capability:** **UNVERIFIED** — no backup arrangement confirmed yet (decision register D-04). This document defines the procedure to adopt once hosting/DB are confirmed.

---

## 1. Purpose

Ensure FYND can restore the platform and user data after data loss, corruption, ransomware or provider failure, and define recovery time/point objectives.

## 2. What must be backed up

| Asset | Content | Criticality |
|---|---|---|
| MySQL database | All users, stores, listings, messages, engagement, reviews, creator content metadata | **Critical** |
| Cloudinary media | Listing images/videos, avatars, store media, creator posts | **Critical** (re-upload impossible for users) |
| Environment/config | `.env` values (secrets — store encrypted, never in repo) | **Critical** |
| Code | Git repository (already versioned) | Covered by git remote |
| Registers (privacy/breach/access/moderation) | Legal/operational records | High — keep offline copy |

## 3. Proposed backup policy **[DECISION — founder + counsel]**

| Parameter | Proposal | Notes |
|---|---|---|
| DB backup frequency | Daily automated + pre-migration manual | Depends on host capabilities (F2/F3) |
| DB backup retention | 30 daily + 12 monthly | Align with any legal tail requirements |
| Media backup | Cloudinary-managed redundancy + periodic archive of critical assets | Full media mirror may be costly — decide scope |
| Off-site/region | Backups in a different region/provider than primary | Protects against provider-level loss |
| Encryption | Encrypted at rest (provider or client-side) | Secrets/env never in backups unencrypted |
| Access | Founder-only; store credentials in password manager | Document in access register |

## 4. Restore procedure

1. **Declare incident** — log in breach register if data loss involved personal-data exposure.
2. **Identify restore point** — latest clean backup before corruption/loss.
3. **Restore DB** — provision clean MySQL, import dump, verify row counts on key tables (`User`, `Listing`, `Message`, `Store`).
4. **Restore media** — Cloudinary assets: verify availability; restore from archive only for missing publicIds.
5. **Redeploy app** — point env at restored DB; rotate any secrets that may have been exposed.
6. **Verify** — smoke-test auth, listings, messaging, uploads; check `deletedAt`/verification flows.
7. **Record** — document incident, restore point used, duration, data loss window in breach/incident log.

## 5. Recovery objectives (propose, founder approves)

- **RPO (max data loss):** 24 h (daily backups) — tighten to ≤1 h if host supports binlog/PITR.
- **RTO (max downtime):** 48 h for full restore; define a "read-only degraded mode" expectation if shorter.

## 6. Testing

- **Quarterly restore drill:** restore latest backup into a scratch environment, verify integrity, record result.
- **After any schema migration:** verify backup precedes migration; test rollback path.
- First drill must happen **before public launch** once hosting is confirmed.

## 7. Open items

- [ ] F1/F2/F3: confirm hosting + DB provider and their native backup features.
- [ ] F4: choose backup storage/provider, region, retention.
- [ ] Confirm whether MySQL host supports point-in-time recovery.
- [ ] Schedule first restore drill; record evidence.
- [ ] Store an offline/encrypted copy of the legal registers.
