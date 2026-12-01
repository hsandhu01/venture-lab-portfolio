# A focused five-minute demo

This walkthrough demonstrates the platform’s gameplay, authoring tools and engineering checks. It is a recording aid for a technical portfolio demo.

## 0:00 — Give the thesis

“I built Venture Lab to show the loop I care about: a designer changes an economy, a player learns through decisions, and the engineering tools can explain every outcome. Two businesses run on the same engine.”

Add your own reason for wanting the role. Explain your interest in entrepreneurship and learning through simulations in your own words.

## 0:30 — Play

Open Corner Coffee. Point out contribution margin and daily fixed costs. Choose a price, stock and marketing spend, then advance a day. Explain the observed market, sales and waste. Deliberately overstock or overprice to demonstrate how an experiment changes results and how coaching responds. Say plainly that coaching is rule-based.

## 1:15 — Author

Open Scenario studio. Choose Print Club, change demand or costs, and test 100 worlds. Explain that these are balance evaluations of one baseline policy. Change a value after the results and show that Play is disabled until the new rules pass evaluation. Launch the scenario, demonstrating reuse without engine changes.

If you have configured and verified the optional model integration, record a real design brief generating a proposal, then review and evaluate it. Otherwise demonstrate manual authoring and explain that the provider boundary is implemented and mock-tested, with live quality still unverified. Do not present a manual/template response as a live model call.

## 2:15 — Debug

Open Flight recorder. Inspect a command and its financial result. Export the replay; import it and show the reconstructed outcome. Explain the difference between deterministic consistency and tamper-proof records. Run the evaluation and point to actual results, including the local timing.

## 3:00 — Show the engineering checks

Open the engine and its accounting/replay property test. Run `npm test` and `npm run eval`. Explain one boundary the tests protect. In the local server, show the expected revision, dedupe receipt and transaction. Make a small economy change and inspect its diff. Explain why the check would detect an error; do not just show green output.

## 4:00 — Make the production distinction

“The hosted demo runs locally in the browser. The repo has an authoritative SQLite implementation, but I have not load-tested distributed sessions at 100,000 concurrent players. I would measure command rates, durable-write latency, reconnect bursts and ownership transfer before making that claim.”

Discuss the path documented in `architecture.md`. Then give a concrete example from your own actual game or infrastructure work. Do not substitute this prototype for the posting’s requirement to have owned live-game infrastructure.

## Before sharing

- Review the implementation yourself and be able to change a mechanic and explain a transaction.
- Verify your older project links and deployed versions. Repository READMEs alone are not release evidence.
- Record the actual video and insert its link in the application yourself.
- Confirm your own ability to work a hybrid NYC schedule and US work authorization; these are personal eligibility questions, not project features.
- Use the public portfolio repository and live demo links from the README when sharing with reviewers.
