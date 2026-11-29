# Defect log and triage (T-59 / KAN-70)

Scope: auth, boards and frontend (triage 2026-11-21); Jira sync in its own section below (T-58 / KAN-69,
triage 2026-11-29). Severity scale: Highest (feature or
service does not work), High (wrong or unsafe behaviour on a main path), Medium (degraded behaviour,
accessibility, missing AC detail), Low (cosmetic, polish, test-only gap).

## Sources

1. Test campaigns: KAN-56 (T-45, auth coverage, FE and BE), KAN-57 (T-46, OpenAPI contract tests in
   backend e2e), KAN-58 (T-47, Playwright journeys), KAN-65 (T-54, performance and compatibility).
2. Code review findings on the open ticket PRs, fixed on the ticket branches on 2026-11-21: KAN-39,
   KAN-42, KAN-47, KAN-48.

The earlier statement "0 Highest/High defects" in the PR description was wrong: source 2 contains
2 Highest and 5 High defects. All of them are fixed on their branches (not yet merged) and each fix
has a test that failed before it.

## Summary

| Severity | Found | Fixed | Open | Deferred |
| --- | --- | --- | --- | --- |
| Highest | 2 | 2 | 0 | 0 |
| High | 5 | 5 | 0 | 0 |
| Medium | 21 | 21 | 0 | 0 |
| Low | 10 | 9 | 0 | 1 |

Status on 2026-11-29 (KAN-71, release v1.0.0): every fix above is merged to `dev` and `main` (Sprints 6-8)
and CI is green there, so "fixed on branch" now means fixed. The Medium and Low rows include OPS-1 and OPS-2 below.

Two campaign rows (TC-3, TC-9) found no defect and are not counted. "Fixed" means merged to `dev` and `main` with CI green there; OPS-1 and OPS-2 are fixed in the KAN-71 PRs.

## Defects from the test campaigns

| ID | Severity | Area | Defect | Ticket / fix | Status |
| --- | --- | --- | --- | --- | --- |
| TC-1 | Low | FE auth (test gap) | `register`, the silent `me()` restore, the stale-restore guard and a failed login were not asserted in `AuthContext` tests. Mutations of each passed the suite. | KAN-56, `aff3afa` | Fixed |
| TC-2 | Low | FE auth (test quality) | Auth tests rejected with a plain `Error`, spies leaked on assertion failure, three `no-unsafe-return` lint warnings. | KAN-56, `aff3afa` | Fixed |
| TC-3 | Low | BE auth | No gap found. Auth application services 94.3% and 90.0% lines, `jwt-auth.guard` 100%. Expired and tampered tokens and role violations are tested at unit and e2e level. | KAN-56 (no change) | Closed, no defect |
| TC-4 | Medium | BE contract tests | OpenAPI response validation sits in three setup helpers (register, create board, create card, happy path only). Error bodies and most endpoints are not validated. | KAN-57, backend `test/openapi-setup.ts` (merged in Sprint 6, backend PR 81) | Fixed: every supertest response in the e2e suites, error bodies included, is validated against `openapi.yaml`. Re-checked 2026-11-29 (KAN-71) |
| TC-5 | Medium | E2E performance | The 2 s load test ran in parallel with other journeys and could be rescued by the CI retry, so a slow run could pass. | KAN-65, `794f3f4` | Fixed |
| TC-6 | Medium | E2E performance | 100 cards were created concurrently in one column (position race, possible 429). | KAN-65, `794f3f4` | Fixed |
| TC-7 | Low | E2E performance | The layout check ran after the timing assertion, so one failure hid the other. | KAN-65, `794f3f4` | Fixed |
| TC-8 | Medium | Docs, E2E | Measurements and test conditions were not recorded or documented; the browser matrix scope was not stated. | KAN-65, `794f3f4`, `655e3e0` | Fixed |
| TC-9 | Low | E2E | No defect found in the Playwright journeys (auth, board, viewer) during KAN-58. | KAN-58 | Closed, no defect |

## Defects from review findings fixed on 2026-11-21

### KAN-47 (backend, security hardening) - fix `7468406`, revert `d225958`

| ID | Severity | Area | Defect | Status |
| --- | --- | --- | --- | --- |
| RV-1 | Highest | BE bootstrap | The sanitizing logger wrapped `Logger` and recursed forever once installed with `app.useLogger`; the app crashed on its first log line. | Fixed |
| RV-2 | High | BE auth | `@Throttle` on register and login named throttlers that do not exist, so the 100 per minute default applied and the auth limits never did. | Fixed |
| RV-3 | High | BE config | A commit removed the Jira webhook URL and the `manage:jira-webhook` scope from the env files. | Fixed (reverted) |
| RV-4 | Medium | BE logging | Log redaction missed JSON bodies, refresh tokens and client secrets; non-string messages threw. | Fixed |
| RV-5 | Medium | BE | One global rate bucket shared by all clients behind the proxy and by the Jira webhook. | Fixed (`TRUST_PROXY`, `@SkipThrottle`) |
| RV-6 | Medium | BE | Content-Security-Policy was disabled completely. | Fixed (default CSP, relaxed on `/docs` only) |
| RV-7 | Low | BE spec | The security-headers spec contradicted what the code sends (`X-XSS-Protection`). | Fixed |

### KAN-39 (frontend, realtime reconnect) - fix `f6bd835`

| ID | Severity | Area | Defect | Status |
| --- | --- | --- | --- | --- |
| RV-8 | High | FE realtime | The client stopped reconnecting after the attempt cap or a rejected handshake while the indicator still looked healthy. | Fixed |
| RV-9 | Medium | FE a11y | The connection indicator was a coloured dot without role or text. | Fixed |
| RV-10 | Medium | FE realtime | Filtering events by `actorId` also hid the author's other tabs and devices. | Fixed (`X-Socket-Id`) |
| RV-11 | Medium | FE realtime | Refetch and re-join were sent together, so a change in between could be missed. | Fixed |
| RV-12 | Low | FE boards | A remote event during a drag could snap the dragged card back. | Fixed |
| RV-13 | Medium | FE realtime | `member.removed` was not handled. | Fixed |

### KAN-42 (frontend, card panel) - fix `23650f4`

| ID | Severity | Area | Defect | Status |
| --- | --- | --- | --- | --- |
| RV-14 | High | FE cards | Failed saves and comments were silent and could discard the user's input. | Fixed |
| RV-15 | Medium | FE cards | Comments were never paged; older comments were unreachable. | Fixed |
| RV-16 | Medium | FE permissions | Comment Delete was offered to every Member and hidden from keyboard and touch users. | Fixed |
| RV-17 | Medium | FE cards | Labels could not be created, renamed or deleted from the panel (AC gap). | Fixed |
| RV-18 | Medium | FE a11y | Dialog had no initial focus, focus trap or focus return; popover and Esc handling were wrong. | Fixed |
| RV-19 | Medium | FE cards | Drafts were lost when another user edited the card. | Fixed |
| RV-20 | Medium | FE cards | The deadline was sent as a local date-time and on every save. | Fixed |
| RV-21 | Low | FE cards | No live update for `card.commented`, stale labels after `board.updated`, Jira link with a double slash. | Fixed |

### KAN-48 (frontend, deadline badges and Jira conflicts) - fix `57d4cb0`

| ID | Severity | Area | Defect | Status |
| --- | --- | --- | --- | --- |
| RV-22 | Highest | FE Jira sync | Resolve sent `JIRA` / `BOARD` instead of the contract values `jira` / `boardsync`, so every resolve was rejected. | Fixed |
| RV-23 | High | FE Jira sync | Already resolved conflicts were listed with live buttons; the list was not paged. | Fixed |
| RV-24 | Medium | FE boards | Cards in a DONE column showed "Overdue". | Fixed |
| RV-25 | Medium | FE Jira sync | The conflicts panel had no error or empty state and a failed resolve showed nothing. | Fixed |
| RV-26 | Medium | FE Jira sync | Resolving did not refresh the board query. | Fixed |
| RV-27 | Low | FE boards | Deadline badge was not recomputed over time; the deadline row did not wrap at 375 px. | Fixed |
| RV-28 | Low | FE notifications | `jira.conflict` notifications showed the raw type string. | Fixed |

## Realtime and operations review for v1.0.0 (KAN-71, 2026-11-29)

Open realtime/ops defects before the release: none of severity High or above. The realtime rows
(RV-8 to RV-13) are fixed and covered by KAN-62 (socket hook tests) and KAN-63 (propagation timing
e2e). The demo rehearsal and the restore drill (backend `docs/runbooks/demo.md`,
`docs/runbooks/db-restore.md`) found two new defects, both fixed in KAN-71:

| ID | Severity | Area | Defect | Ticket / fix | Status |
| --- | --- | --- | --- | --- | --- |
| OPS-1 | Medium | Ops, Compose | `docker-compose.full.yml` fixes container, network, volume and image names (`boardsync-full-*`, `boardsync-backend:full`), so a second copy of the stack (a demo, a drill) cannot run next to the team's stack and a build under another project name would replace the team's images. | KAN-71: overlay `docker-compose.demo.yml` resets the names and tags the images `:demo`; verified by running `boardsync-demo` next to `boardsync-full` | Fixed |
| OPS-2 | Low | FE notifications | A `jira.sync.failed` notification (outbox dead letter, KAN-46) showed the raw type string in the bell and opened the board instead of the Jira sync page, the same class as RV-28. | KAN-71: readable text with the issue key and error code, links to `/jira-sync`; test `notifications-bell.test.tsx` failed before the fix | Fixed |

Realtime and ops checks re-run on the final build in the rehearsal: a move made in one session
appeared in another open session after 53 ms; backup 0.8 s, restore drill back in service in 31 s.

## Deferred

| ID | Severity | Area | Defect | Decision | Owner |
| --- | --- | --- | --- | --- | --- |
| DF-1 | Low | FE responsive | Minor padding inconsistencies on the mobile view during window resize. | Deferred to the UI polish sprint; no Jira ticket yet. | PM to create a ticket |

## Jira sync defects (T-58 / KAN-69)

Scope: Jira gateway, OAuth and connection, token vault, import, status, webhook and comment sync, conflicts,
outbox, sync logs. Triage date: 2026-11-29. Sources: the KAN-54 integration checklist follow-ups, the
load-test notes (KAN-64, no Jira finding), and the review threads of backend PRs 90 (KAN-59), 93 (KAN-46),
102 (KAN-60), 104 (KAN-61) and 105 (KAN-53, no Jira finding). Backend fixes are on backend branch `KAN-69`
(tests `602d520`, fix `0569b35`, OpenSpec change `2026-11-29-jira-comment-outbox`).

| Severity | Found | Fixed | Fix later | Accepted | Closed earlier |
| --- | --- | --- | --- | --- | --- |
| High | 1 | 1 | 0 | 0 | 0 |
| Medium | 3 | 1 | 1 | 0 | 1 |
| Low | 7 | 0 | 3 | 4 | 0 |

| ID | Severity | Area | Defect | Source | Decision / fix | Status |
| --- | --- | --- | --- | --- | --- | --- |
| JS-1 | High | BE comment sync | Comment mirroring (KAN-44) called Jira directly from a fire-and-forget listener: during a Jira outage, or after a crash between the insert and the call, the mirror was lost (one `FAILED` log, never retried). Breaks NFR-REL-2. | PR 93 review (Should fix 6), KAN-54 follow-up 1 | Fixed: the comment and an `ADD_COMMENT` outbox row are written in one transaction; the outbox retries with backoff for 24 h and dead-letters with a `jira.sync.failed` notification to Admins and the author. A retried row first looks for the comment an unanswered POST created, so no duplicate Jira comment. Comment rows are never coalesced or superseded. Tests that failed before: 5 in `jira-comment-sync.e2e-spec`, 3 in `outbox.e2e-spec`. | Fixed on branch |
| JS-2 | Medium | BE outbox | The gateway throws `JiraRateLimitedError` for a 429 it does not absorb, but the outbox handler only mapped a `JiraClientError` 429, so `Retry-After` never reached the worker and the row could be retried sooner than Jira asked (spec scenario "Retry-After is honoured" not met). | PR 102 reply | Fixed in both handlers: `rate_limited`, retryable, `delayMs` from `Retry-After` (clamped by the worker). Unit test failed before. | Fixed on branch |
| JS-3 | Medium | BE Jira (verification) | The manual sandbox checklist (KAN-61 AC 3) was never executed; the stub response shapes are hand-written, so the real webhook payload, `/search/jql` paging and ADF bodies are unverified against Jira. | PR 104, PR 102 (Minor 6), KAN-54 follow-up 3 | Fix later: run `docs/testing/jira-sandbox-manual-checklist.md` once against a disposable Jira project (not the Demo board one); owner Pavlo, with the demo environment (KAN-71). | Open |
| JS-4 | Medium | BE notifications | Users were not told about failed syncs; failures were visible only in logs and `sync_logs`. | KAN-54 follow-up 2 | Closed by KAN-46 (dead-lettered moves notify Admins and the mover) and JS-1 (dead-lettered comments notify Admins and the author). Transient failures stay silent by design. | Closed |
| JS-5 | Low | BE sync logs | `GET /jira/sync-logs` with a cursor id that does not exist returns an empty 200 page instead of 400. | PR 90 reply | Fix later: validate the cursor row (Admin-only endpoint, no data exposure). | Open |
| JS-6 | Low | BE sync logs | Sync-log rows without a `mappingId` (an attempt for a card whose mapping is gone) are not listed by `GET /jira/sync-logs`, which filters on the mapping's board. | PR 90 (finding 10) | Fix later: store `boardId` on the log row. The Admin outbox list stays the authoritative view of failures. | Open |
| JS-7 | Low | BE outbox | Superseded outbox rows are stored as `SENT` with `result.outcome = superseded`, so `status=SENT` mixes them with delivered rows. | PR 93 (minor) | Accept: the outcome is in the row; a separate status is not worth a migration now. | Accepted |
| JS-8 | Low | BE status sync | `JiraStatusSyncService.syncCardMove` has no production caller after KAN-46 except the Admin "push BoardSync version" path. | PR 93 (pre-existing) | Accept: dead path left to keep diffs small; remove when the push path moves to the outbox. | Accepted |
| JS-9 | Low | BE comment sync | The duplicate check on a comment retry compares text: if the author renames themselves between attempts, or the issue receives more than 50 comments in between, the retry can post a second copy. | KAN-69 design | Accept: rare; documented in the module README and the OpenSpec design. | Accepted |
| JS-10 | Low | BE outbox | Comment and move rows of one card share the per-card order, so a dead move blocks the card's later comments until an Admin requeues it. | KAN-69 design | Accept: keeps the user's order in Jira; the dead row is listed and notified. | Accepted |
| JS-11 | Low | Tests | The "Jira event to UI" journey is proven in two halves (backend webhook to socket event, frontend socket event to UI), not in one run with a Jira stub in Compose. | PR 104 | Fix later with JS-3 (sandbox run covers it end to end). | Open |

Retest: backend `pnpm test:cov` (793 unit tests, all per-service coverage rules met) and `pnpm test:e2e`
(29 suites, 219 tests, every response validated against `openapi.yaml`) on the `KAN-69` branch; CI on the
backend PRs into `dev` and `main`.

## Retest

Each fix commit carries tests that failed without it (frontend: `pnpm test`; backend: unit and
`pnpm test:e2e`). Retest of all items after merge: CI on `dev` (typecheck, lint, unit, e2e,
Playwright matrix).
