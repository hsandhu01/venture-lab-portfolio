# Engineering verification

Venture Lab uses shared runtime checks, API integration tests, scenario evaluations and browser checks to validate its behavior.

## Quality checks

| Failure mode | Mechanism | Evidence |
| --- | --- | --- |
| Economy code drifts between games | One runtime consumes scenario data | Both sample scenarios use the same engine; evaluations run each in CI. |
| Money is silently created or lost | Integer cents and explicit accounting | Every tick of 400 runs checks cash conservation and inventory/demand identities. |
| Duplicate network delivery spends twice | Transactional command receipts | Concurrent duplicate delivery test; restart retains receipts. |
| A stale client overwrites state | Expected revision check | API test expects `409` for a stale revision. |
| A failed command consumes a tick | Transaction rollback | Rejected input can retry at the same revision and command ID. |
| A designer launches untested edits | Eval input matching and promotion thresholds | Browser QA changes fixed costs and verifies launch is disabled. |
| A scenario provider returns invalid data | Structured data and independent validation | Mocked provider tests reject extra fields, negative cash and losing unit economics. |
| Provider timeout, refusal or incomplete response | Bounded request and failure handling | Adapter tests cover each response class. |
| Interface fails at small widths | Browser checks and screenshots | 390px viewport checks on Play, Studio, Recorder and About. |

## Verification results

The initial implementation passed 21 automated tests and 400 scenario evaluations. Every final replay matched, and accounting/replay invariants were also checked at each simulation tick across 400 runs.

Browser checks exercised both businesses, session restoration, editor changes invalidating previous evaluations, worker evaluations, replay inspection and mobile layouts. Core tests, evaluations and static builds run in GitHub Actions.

## Remaining validation

Live provider quality, independent code review, real player feedback and distributed network capacity remain unverified. The local CPU benchmark excludes network and storage costs and does not establish concurrent-player capacity. See `architecture.md` for the production path and current limits.
