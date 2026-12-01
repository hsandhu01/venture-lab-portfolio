# Venture Lab

**A playable entrepreneurship sim, a designer’s economy editor, and a deterministic replay console — all on one reusable runtime.**

Built by Harry Sandhu as an independent technical portfolio. Original mechanics and content; not affiliated with Founders School.

[Play the live demo](https://venture-lab-hsandhu.sandhu007.chatgpt.site) · [Browse the source](https://github.com/hsandhu01/venture-lab-portfolio)

![Venture Lab gameplay workspace](docs/play-desktop.png)

## Run it

Node **24 LTS** recommended (minimum 22.13). No npm packages, accounts, or API keys are required for the core apps.

```sh
git clone https://github.com/hsandhu01/venture-lab-portfolio.git
cd venture-lab-portfolio
npm run dev
```

Open **http://localhost:4173**. The first screen can play in the browser immediately. Click **New run** to create an authoritative local server session; the runtime badge confirms the mode. The server binds to loopback and stores sessions in ignored `.data/venture.sqlite`.

```sh
npm test              # Runtime, server, persistence and mocked-provider tests
npm run eval          # 200 seeds per scenario; fails on balance/replay regressions
npm run build         # Portable static demo in dist/
npm run benchmark     # Sequential CPU microbenchmark, not network capacity
```

## Three apps, one platform

| App | Try this | Engineering evidence |
| --- | --- | --- |
| **Play a simulation** (`#play`) | Run Corner Coffee, then Print Club. Set price, inventory and marketing over 14 days. | Shared simulation code, integer-cent accounting, seeded market events, immutable ticks, adaptive rule-based coaching. |
| **Scenario studio** (`#studio`) | Change costs or demand, test 100 worlds, then play the changed economy. Export/import scenario JSON. | Validated data authoring, background-worker evaluations, an explicit balance gate and optional AI proposals. |
| **Flight recorder** (`#console`) | Export a run, reimport it, inspect the day ledger and test other seeds. | Engine-version-pinned command replay, outcome consistency checks and measured local evaluation results. |

The balance gate requires every replay to match, at least 80% of baseline businesses to survive, and at least 50% to be profitable. It is a regression signal for one policy, **not** a substitute for player research or an assertion that an economy is well designed.

## Optional AI scenario drafting

The **local server** can call the OpenAI Responses API with structured outputs. Choose a model available to your account that supports structured outputs; no model is silently selected. Configure credentials in your own environment, then restart:

```sh
export OPENAI_API_KEY='your-own-key'
export OPENAI_MODEL='your-supported-model'
npm run dev
```

In Scenario studio, enter a design brief under **Start with a brief**. The model proposes scenario data. The server validates it independently; you review and evaluate it before it can launch a game. An AI draft cannot alter an active run or execute code.

Requests have a 30-second timeout, a 1,500-character input limit, a 1,800-token output cap, one in-flight request, and at most 10 requests per server process. These are local-demo bounds, not a monetary spend guarantee. The UI reports model, latency and token usage when returned. API keys never enter the browser, SQLite records, static build, or repository. `store: false` is set on provider requests.

Provider protocol follows [OpenAI’s structured-output documentation](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses). **Live model behavior has not been verified**: tests use injected provider responses, including failures, invalid economies, refusals and incomplete output. The hosted static demo has no AI credentials and keeps AI generation disabled.

## Authoritative local runtime

| Endpoint | Behavior |
| --- | --- |
| `GET /api/health` | Runtime and authoring availability; no secrets. |
| `POST /api/sessions` | Validate scenario and seed; return session ID and bearer capability. |
| `GET /api/sessions/:id` | Authenticate capability; recover a saved run. |
| `POST /api/sessions/:id/commands` | Authenticate, check revision, validate decision, advance and save in a SQLite transaction. |
| `POST /api/author` | Optional bounded provider call; return validated proposal data and usage trace. |

Example command body (send the session token in `Authorization: Bearer ...`):

```json
{
  "commandId": "unique-retry-key",
  "revision": 0,
  "decision": { "price": 600, "stock": 45, "marketing": 0 }
}
```

An identical retry returns its original receipt. Reusing that ID with another payload returns `409`. A new command at a stale revision also returns `409`. Failed commands roll back both state and receipt. Tokens are generated with 256 bits of randomness and only their hashes are stored on the server. This is capability-based local session isolation, not a production identity system.

## Verification

The initial implementation passed **21 automated tests** and **400 scenario evaluations** (5,600 ticks; every final replay matched). The runtime property test also checks accounting and replay at **every tick** across 400 runs. Tests cover server restart recovery, rejected-command rollback, duplicate concurrent delivery, credential isolation, stale revisions and provider failures.

Chrome QA exercised the browser game, server session recovery on reload, editor changes invalidating prior evaluations, launching the second business, replay inspection, worker evaluations, and 390px layouts on all views. Screenshots are in `docs/`. To repeat browser checks with an installed Chrome:

```sh
# In separate terminals, start npm run dev and:
google-chrome --headless --no-sandbox --remote-debugging-port=9222 --user-data-dir=/tmp/venture-chrome about:blank
node scripts/browser-check.mjs
```

The optional browser helper is for a local development machine; it is not part of CI and Chrome is not a package dependency. Core tests, scenario evaluations and the build run in GitHub Actions.

## Architecture and limits

```text
Scenario JSON + seed + decisions
                 |
       shared deterministic engine
          /          |          \
       game        studio      recorder
         |           |             |
  local SQLite   worker evals   replay import/export
```

See [architecture](docs/architecture.md), [engineering verification](docs/verification.md), and [the demo walkthrough](docs/demo-walkthrough.md).

This is a working portfolio prototype. The hosted build is a browser-local sandbox; the SQLite server and optional AI adapter run locally. It does **not** demonstrate 100,000 concurrent players, distributed netcode, real production traffic, commercial game operations, or a fully validated live LLM system. Replay consistency is not a cryptographic signature: a person who rewrites all replay inputs and expected outcomes can create a different consistent replay.

Before production: add real identity, session expiry and quotas, durable managed storage, distributed session ownership, integration telemetry, network load/failure testing, deployment rollback, content review, and playtests of the learning objectives. The design and tradeoffs are documented so these are concrete next steps.

## License

MIT. See [LICENSE](LICENSE).
