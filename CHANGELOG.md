# Changelog

All notable changes to the BoardSync frontend. Versions follow [Semantic Versioning](https://semver.org/); the format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.0.0] - final release (tagged by the PM after the last merge to `main`)

Release notes: [`docs/releases/v1.0.0.md`](docs/releases/v1.0.0.md).

### Added

- Sprint 8: demo environment section in the README (KAN-71), socket hook tests (KAN-62), propagation timing e2e (KAN-63), Jira error-path tests (KAN-61).
- Sprint 7: members panel (KAN-49), Node 22 LTS and Vitest 3 (KAN-52), README with FR/NFR traceability (KAN-55), Jira sync-log panel (KAN-59), coverage gates (KAN-66).
- Sprint 6: realtime reconnect (KAN-39), card panel (KAN-42), conflicts UI (KAN-45, KAN-48), CI gates (KAN-51), auth tests (KAN-56), Playwright journeys (KAN-58), performance and compatibility (KAN-65), defect log (KAN-70).
- Sprint 5 and earlier: Jira connect and import, realtime board, card modal, labels, comments, deadlines (KAN-31, KAN-40, KAN-43); boards and drag and drop (KAN-29, KAN-30, KAN-34, KAN-35, KAN-21..25); shell and auth (KAN-3..KAN-12).

### Fixed

- KAN-71: `jira.sync.failed` notifications show readable text and link to the Jira sync page (defect OPS-2).
