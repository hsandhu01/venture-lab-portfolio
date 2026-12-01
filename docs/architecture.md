# Architecture and decisions

## Reuse is the central constraint

The platform has three frontends inside one workspace and two sample businesses. Scenario names, costs, prices, capacity, volatility and duration live in data. `src/engine/runtime.mjs` contains no coffee-specific or art-specific economics. A designer can create a new economy without modifying runtime code. The current mechanics model perishable inventory businesses; a SaaS business with subscriptions or a factory with production chains would require a new mechanic and schema version, not a misleading rename.

The UI is browser-native JavaScript. This keeps the demo executable with no dependency installation and lets the same ES modules run in Node, browsers and Web Workers. The tradeoff is a manually rendered DOM and a single frontend entrypoint; a larger product should split its views and adopt established component and accessibility tooling.

## Runtime contract

`advance(previousState, decision)` returns the next snapshot and appends one command and one derived day row. It does not mutate the prior snapshot or supplied decision. Currency is integer cents; fractional demand is rounded at the market boundary. Revenue equals price × units sold; costs include the whole stock order, marketing and fixed overhead. Inventory expires daily, including in Print Club, which models one-day limited print drops rather than durable stock. No debt or credit is modeled. A plan must be affordable before revenue arrives.

Random draws are a stateless hash of `(seed, day, channel)`, never `Math.random()` or wall-clock time. Weather, event and demand draws have separate channels. This supports reproducibility when one UI request is retried. It does not provide cryptographically secure randomness. Engine changes that affect outcomes require an engine-version change, and older runs must remain on the old engine or receive a deliberate migration.

Terminal conditions are the configured day count or cash below the next day’s fixed costs. A business with enough for rent but little stock can continue at reduced capacity. If fixed costs are zero, the run still terminates at the configured day count. Reference price is not a guaranteed market price, and break-even sales in the UI refer to covering the planned daily spend at the selected sale price.

## Local authoritative server

The browser uses a sandbox for instant play. Starting a new run while the Node server is available creates an authoritative session. Only the server can advance that session; the client reconstructs its response for display. Imported replay bundles become browser-local runs. Credentials are kept in `sessionStorage`; a JSON replay in `localStorage` allows browser-mode recovery. The UI exposes the active mode.

SQLite stores the current snapshot and idempotency receipts. `BEGIN IMMEDIATE` encloses revision checking, simulation advancement, state update and receipt insert. The uniqueness constraint on `(session_id, command_id)` prevents a retry from applying twice; payload matching rejects accidental reuse for a different command. Hashes of capability tokens are stored, while raw tokens are returned only at creation. Session state and dedupe records survive process restart.

Node’s single event loop and synchronous SQLite transactions suit this local prototype. They also block other requests during writes. This is not a distributed session service. The server has a 32KB request limit, a 1,000-session cap and same-origin browser write checks, binds to loopback, and does not expose source files outside its static directories. There is no account recovery, token rotation, session expiry, TLS termination or general-purpose rate limiter. Do not expose the local server directly to the public internet.

On an ambiguous network failure, the UI retains the command ID for an identical retry within the current page. Refresh recovers authoritative state before further play. Receipt payload equality is textual after JSON serialization: a retry should reuse the exact body. A production client should use a canonical request format and persist an outbound-command queue.

## Authoring and promotion

Schema validation rejects additional fields, wrong types, invalid strings, non-integer/out-of-range values and negative reference contribution margins. Text is escaped when rendered in HTML. Browser inputs are convenience checks; the runtime and server validate independently.

An evaluation worker runs the fixed baseline policy in 100 worlds, replays each run, and reports actual outcomes. Evaluation input is captured and compared to the current draft; changing a field invalidates prior approval. Promotion to play requires 100% matching replays, ≥80% survival and ≥50% positive profit. Scenario evaluation cannot mutate the current game.

These thresholds are deliberately visible and modest. They do not test exploitability, optimal play, player enjoyment, causal learning gains or demographic outcomes. Next evaluations should compare policy families, including adversarial understocking/overpricing, and include learner playtests. Data validation is not human content review.

## Optional LLM boundary

`src/authoring.mjs` can call the Responses API. The model receives the designer’s bounded brief and the scenario contract, with no tools or active player state. Structured output is parsed and checked by the same independent schema validator. Refusals, incomplete output and invalid data fail closed; the draft is not replaced on failure. Generated data still needs a balance evaluation and explicit user launch. The model does not get to issue game commands.

The adapter uses a timeout, capped output tokens, one concurrent request, and a process request budget. A returned trace contains model, latency and token usage, without the API key or prompt. Live provider quality has not been measured; mocked tests verify protocol handling and application boundaries only. The hosted static build cannot call this route and never contains a provider key. Production needs user-level budgets, centralized traces, spend accounting, content controls and an incident-tested fallback.

The in-game coach is intentionally **rule-based**, with guidance grounded in actual lost sales, waste and profit. A future LLM coach should verbalize bounded observations, with read-only state, deterministic fallback, prompt/version attribution and evals for unsupported advice. There is no invented player analytics or model telemetry in the demo.

## A credible route to larger scale

The job posting mentions 100,000+ concurrent players. This repository makes no measured claim at that scale. A sequential CPU benchmark is not a concurrency benchmark.

For an initial production design, put stateless authenticated gateways in front of partitioned session workers, route each session to one owner, and persist accepted commands with an expected revision in durable storage. Treat the event stream as the source of truth and snapshots as replay acceleration. Persist idempotency outcomes with accepted commands. Separate LLM work and authoring evaluations from gameplay request latency. Queue telemetry with bounded buffers and isolate failures from simulation commits.

Then test the actual usage model: commands per player per minute, regional distribution, hot partitions, reconnect bursts, deployment handoff, durable-write latency, retries, and cross-region ownership conflicts. Report p50/p95/p99 acceptance latency, rejected stale revisions, replay drift, event loss, memory per session, write amplification and cost. Capacity is established by those measurements and failure drills, not a number on an architecture diagram.
