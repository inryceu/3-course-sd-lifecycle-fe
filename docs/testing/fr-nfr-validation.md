# FR/NFR validation (T-57 / KAN-68)

Validation in the Lab 6 sense: the finished system compared with the original requirements. State: backend `main` `a96edf4`, frontend `main` `6b8faec`, 29 Nov 2026. The README table ("FR/NFR Compliance") is the summary; this file holds the evidence and the explanation of every deviation.

Status values: **Pass** (verified as stated), **Partial** (part of the requirement is verified or implemented), **Fail** (not implemented). Backend links are absolute `blob/main` links to [`inryceu/3-course-sd-lifecycle-be`](https://github.com/inryceu/3-course-sd-lifecycle-be).

Two limits apply to the whole document:

- Jira is faked everywhere (stub gateway, signed webhook payloads). The [manual Jira sandbox checklist](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/docs/testing/jira-sandbox-manual-checklist.md) is written but **not executed**, so no requirement was verified against a real Jira write. FR-02 and FR-05 have read-only live checks from the [KAN-54 checklist](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/docs/verification/KAN-54-integration-checklist.md).
- Observed figures come from one laptop and one short window; they show that the mechanisms work, not production capacity.

## 1. Functional requirements

| ID | Status | Evidence | Deviation / explanation |
|---|---|---|---|
| FR-01 Registration and login (JWT, rate limits) | Pass | Backend [auth.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/auth.e2e-spec.ts), [security.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/security.e2e-spec.ts) (6th registration and 11th login from one client get 429); frontend [auth.spec.ts](../../e2e/auth.spec.ts) (register, log out, sign in; Chromium, Firefox, Edge); live check in section 3 (register, login, JWT decoded). Spec [user-auth](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/user-auth/spec.md). | None. |
| FR-02 Jira OAuth 2.0 (3LO), PKCE, state | Pass (read-only live) | [jira-oauth.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/jira-oauth.e2e-spec.ts) (PKCE verifier matches, tokens stored encrypted and never returned); KAN-54 live read of `GET /jira/connection` on the demo board (connected, site returned). Spec [jira-oauth-connection](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/jira-oauth-connection/spec.md). | The consent screen and token exchange were never run against Atlassian in a test; the e2e suite fakes the token endpoint. |
| FR-03 Boards with at least 3 columns | Pass | [boards.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/boards.e2e-spec.ts); frontend [board.spec.ts](../../e2e/board.spec.ts) (3 browsers); new boards get To Do / In Progress / Done. Spec [boards-columns](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/boards-columns/spec.md). | None. |
| FR-04 Cards, role-based permissions | Pass | Same suites as FR-03; frontend [viewer.spec.ts](../../e2e/viewer.spec.ts) (Viewer cannot edit). | None. |
| FR-05 Jira project link, status mapping, idempotent import | Pass (stub, read-only live) | [jira-import.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/jira-import.e2e-spec.ts), system test [jira-import.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/system/jira-import.e2e-spec.ts) (55 issues, 5 samples, median 1090 ms); KAN-54 live `GET /jira/projects` and `/jira/status-mappings`. Spec [jira-issue-import](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/jira-issue-import/spec.md). | No import against a real Jira project (sandbox checklist not executed). |
| FR-06 Board to Jira status sync, at most 5 s | Pass (stub) | [jira-status-sync.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/jira-status-sync.e2e-spec.ts), [cards-outbox.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/cards-outbox.e2e-spec.ts); [latency report](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/docs/testing/jira-sync-latency-report.md): move to stub median 186 ms, max 218 ms (budget 5000 ms, 5 samples). Spec [jira-status-sync](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/jira-status-sync/spec.md). | The stub answers instantly, so real Jira latency is not included. Failed writes are retried through the outbox (see NFR-REL-2). |
| FR-07 Jira to board sync via webhook | Pass (stub, live negative) | [jira-webhook.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/jira-webhook.e2e-spec.ts) (signature, dedup, watermark), system test [jira-inbound](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/system/jira-inbound.e2e-spec.ts): webhook to DB median 90 ms, to socket median 61 ms; KAN-54 live: unsigned delivery gives 401. Spec [jira-webhook-sync](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/jira-webhook-sync/spec.md). | The real Jira payload format is unconfirmed: all deliveries in tests are built from the documented format. |
| FR-08 Labels and comments | Pass | [labels-comments.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/labels-comments.e2e-spec.ts); KAN-54 live checks (default colour, duplicate gives 409, Viewer cannot comment). Spec [labels-comments](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/labels-comments/spec.md). | None. |
| FR-09 24-hour deadline reminders | Pass | [notifications.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/notifications.e2e-spec.ts); KAN-54 live: a card due in 2 h produced a `deadline.reminder` notification within 40 s. Spec [deadline-reminders](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/deadline-reminders/spec.md). | None. |
| FR-10 Comment mirroring to Jira | Partial | [jira-comment-sync.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/jira-comment-sync.e2e-spec.ts) (stub gateway, ADF body, synced flag, sync log). Spec [jira-comment-sync](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/jira-comment-sync/spec.md). | Mirroring works against the stub only. By spec a failed or timed-out comment write is not retried (`SHALL NOT retry`), so a comment written during a Jira outage stays unsynced. |
| FR-11 Real-time updates | Pass | [realtime.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/realtime.e2e-spec.ts); frontend [realtime-move.spec.ts](../../e2e/realtime-move.spec.ts) and [realtime-propagation.spec.ts](../../e2e/realtime-propagation.spec.ts); latency report: a move is seen in another browser in 87 ms (Chromium) and 297 ms (Firefox); KAN-54 live join/forbidden checks. Spec [event-bus](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/event-bus/spec.md). | None. |
| FR-12 Board members and roles | Pass | [members.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/members.e2e-spec.ts); frontend [viewer.spec.ts](../../e2e/viewer.spec.ts). Spec [board-members](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/board-members/spec.md). | None. |
| FR-13 Sync conflict detection, logging, notification | Pass (stub) | [jira-conflicts.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/jira-conflicts.e2e-spec.ts), component test [conflict.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/component/jira-sync/conflict.e2e-spec.ts); KAN-54 live: Admin 200, Member 403 on `GET /jira/conflicts`. Spec [jira-sync-conflicts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/jira-sync-conflicts/spec.md). | Conflicts are produced by stubbed Jira data only. |

## 2. Non-functional requirements

| ID | Status | Evidence | Deviation / explanation |
|---|---|---|---|
| NFR-PERF-1 Board with 100 cards loads in 2 s | Pass | [performance.spec.ts](../../e2e/performance.spec.ts) in the KAN-54 run: Chromium 451 ms, Firefox 381 ms, Edge 430 ms. The README section "Performance and compatibility" lists 5 further Chromium runs (210-417 ms). | Local full stack; CI runners are slower but the pass criterion is the 2000 ms budget. |
| NFR-PERF-2 Typical API request p95 up to 300 ms | Partial | Full k6 run of 29 Nov ([load-test.md](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/docs/testing/load-test.md), KAN-72, [backend PR #118](https://github.com/inryceu/3-course-sd-lifecycle-be/pull/118)), `mixed.js`, local full stack, one rate-limit client per VU: **250 VUs: typical p95 50 ms** (pass); **500 VUs: typical p95 465 ms** (fail), login p95 242 ms, 77 871 requests, 0 % failed, 0 rate-limited. Smoke (10 VUs): 31 ms. Spec [load-testing](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/load-testing/spec.md). | Met up to 250 concurrent users, not at the 500-user target. Backend CPU is the highest of all containers; card move and board detail were the slowest endpoints in a repeat run; the causes are not profiled (defect LT-1 in the Lab 6 test report). The stack and k6 shared one laptop, so a dedicated server was not measured. |
| NFR-PERF-3 Board and Jira propagation up to 5 s | Pass (stub) | See FR-06, FR-07, FR-11 and the [latency report](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/docs/testing/jira-sync-latency-report.md) (max 218 ms outbound, 103 ms inbound, 5 samples each). | Instant stub; five samples per journey are a smoke proof against the 5 s maximum. Real Jira latency not measured. |
| NFR-REL-1 Availability 99.5 % per month | Partial | Design measures and an observed window: section 4. | One month was not observed; only a short local window. |
| NFR-REL-2 Jira outage: changes queued, resynced within 1 min after recovery | Partial | Durable outbox (KAN-46, merged): [outbox code](https://github.com/inryceu/3-course-sd-lifecycle-be/tree/main/src/common/outbox), archived change `2026-11-26-jira-sync-outbox`, spec [jira-status-sync](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/jira-status-sync/spec.md) (capped backoff 1 s to 45 s, stale lock recovered within 60 s, dead letter after 24 h). Component test [jira-outbox-outage.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/jira-outbox-outage.e2e-spec.ts): "keeps 100 moves queued through a 5-minute outage, then drains them within 60 s"; a timed-out transition is not sent twice. | Met for status moves. Comment mirroring (FR-10) is not queued or retried by design, so the requirement is only partly met. |
| NFR-SEC-1 JWT lifetime up to 1 h | Pass | Executed, section 3.1: token `exp - iat = 3600`. Config guard in [validation.schema.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/src/config/validation.schema.ts) rejects `JWT_EXPIRES_IN` above 1 h. | None. |
| NFR-SEC-2 Jira tokens encrypted at rest (AES-256-GCM) | Pass | Section 3.3: code, 19 passing unit tests, e2e assertion. | The token table of the running stack was not read (its only connection is the live demo board). |
| NFR-SEC-3 HTTPS, TLS 1.2 or newer | Pass (record, not re-run) | Section 3.4: [TLS verification record](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/docs/tls-verification.md) of 24 Nov. | The production profile was not running during this validation, so TLS was not re-executed. Self-signed certificate; no CA certificate and no real Atlassian callback over HTTPS. |
| NFR-SEC-4 bcrypt cost at least 10 | Pass | Executed, section 3.2: stored hash prefix `$2b$10$`. | None. |
| NFR-SCA-1 Up to 500 concurrent users | Partial | Full k6 run of 29 Nov ([load-test.md](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/docs/testing/load-test.md), KAN-72, [backend PR #118](https://github.com/inryceu/3-course-sd-lifecycle-be/pull/118)): `mixed.js` held **500 VUs** for 3 min (0 failed requests, 0 rate-limited, 100 % checks); `websockets.js` held **500 Socket.IO connections for 5 min** through nginx (100 % connected and joined, 0 unexpected closes, 5 501 heartbeats answered, 3 836 room events delivered). | Capacity and correctness held on one laptop (no errors, no dropped sockets), but at 500 users the system is saturated: typical p95 is above the NFR-PERF-2 target (see that row), and the REST mix and the socket soak were run separately, not together. Realtime runs on one instance only (no Redis adapter), so scaling out is not possible yet. |
| NFR-MNT-1 Daily automated PostgreSQL backup | Pass (configured; no full cycle observed) | `backup` service in [docker-compose.full.yml](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/docker-compose.full.yml) (daily 03:00 Europe/Kyiv, 7-day retention, healthy only if a backup succeeded in 26 h; it also takes one at start), [db-backup.sh](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/scripts/db-backup.sh), [db-restore runbook](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/docs/runbooks/db-restore.md), spec [database-backup](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/openspec/specs/database-backup/spec.md). The `backup` container reported healthy during this validation. | No 03:00 cycle and no restore were observed in this validation. |
| NFR-UI-1 Responsive from 1280 px | Pass | No horizontal overflow at 1280 x 720 in [performance.spec.ts](../../e2e/performance.spec.ts) (KAN-54 run, 3 browsers). | Only the 1280 px width is checked. |
| NFR-COMP-1 Latest two versions of Chrome, Firefox, Edge | Partial | CI runs the current stable Chromium, Firefox and Edge. | The previous release is not run. Accepted deviation: Playwright installs one build per browser and a second matrix would double CI time (README, "Performance and compatibility"). |

## 3. Security checklist (executed 29 Nov 2026)

Run against the local full stack (`http://localhost:8090`) with a fresh user created for this check. Nothing else on the stack was touched and no Jira data was read or written.

### 3.1 JWT lifetime (NFR-SEC-1)

`POST /api/v1/auth/register`, then `POST /api/v1/auth/login` for the new user. The response has `"expiresIn":3600`; the decoded token payload is:

```json
{"sub":"<user id>","email":"<test user>","iat":1795975203,"exp":1795978803}
```

`exp - iat = 3600 s = 1 h`. The backend container has `JWT_EXPIRES_IN=1h`. Result: pass.

### 3.2 bcrypt cost (NFR-SEC-4)

Read-only query on the test user's own row (`users.passwordHash`):

```
 prefix  | len
---------+-----
 $2b$10$ |  60
```

`$2b$10$` is bcrypt with cost 10, the lower bound of the rule. The container has `BCRYPT_ROUNDS=10`, and the config schema accepts 10 to 15 only. Result: pass, at the minimum.

### 3.3 Jira tokens encrypted at rest (NFR-SEC-2)

- Code: [aes-gcm-token-cipher.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/src/modules/jira-sync/infrastructure/aes-gcm-token-cipher.ts) uses `aes-256-gcm`, a 32-byte key (the constructor throws otherwise), a random 96-bit IV per value, and stores `v1.<iv>.<tag>.<ciphertext>`.
- Unit test, run on backend `main` (`a96edf4`): `jest src/modules/jira-sync/infrastructure/aes-gcm-token-cipher.spec.ts` gives 19 passed, 0 failed, including "never contains the plaintext", "uses a fresh random IV so equal plaintexts give different ciphertexts", "detects a modified ciphertext", "detects a modified authentication tag" and "fails with the wrong key".
- e2e: [jira-oauth.e2e-spec.ts](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/test/jira-oauth.e2e-spec.ts) asserts that the stored PKCE verifier starts with `v1.` and that tokens "are stored encrypted and never returned".

Result: pass. Not done: reading the token table of the running stack, because its only connection is the live demo board.

### 3.4 TLS version (NFR-SEC-3)

The TLS profile (`docker-compose.prod.yml`) was not running, so this item was **not re-executed**. The [TLS verification record](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/docs/tls-verification.md) (24 Nov, OpenSSL client against the profile) shows TLS 1.0 and 1.1 refused (`tlsv1 alert protocol version`), TLS 1.2 (`ECDHE-RSA-AES256-GCM-SHA384`) and TLS 1.3 (`TLS_AES_256_GCM_SHA384`) accepted, the 80 to 443 redirect, and `wss://` working. The server configuration is [boardsync.conf](https://github.com/inryceu/3-course-sd-lifecycle-be/blob/main/nginx/conf.d/boardsync.conf) (TLS 1.2 and 1.3 only). Result: pass on the record, with the self-signed limits above.

## 4. Availability (NFR-REL-1)

**Design measures:** liveness `/api/v1/health/alive` and readiness `/api/v1/health/ready` (reports `database: up`); container healthchecks on every service of the full stack; migrations run before the backend starts; the Jira outbox so a Jira outage does not lose moves (NFR-REL-2); daily backups with a restore runbook.

**Observed uptime:** `GET /api/v1/health/ready` (through nginx on the local full stack) was polled every 3 s from 17:59:52Z to 18:09:53Z (about 10 minutes): 187 of 187 requests returned HTTP 200 with the database up, 0 failures or timeouts (100.0 %). All four containers had 0 restarts and were healthy throughout; the stack had been up for about 10 minutes before the window started.

This is a short local window, not a month. The requirement (99.5 % per month, about 3.6 h of allowed downtime) cannot be confirmed from it. No availability metric is collected over time and there is no monitoring service. Status: Partial.
