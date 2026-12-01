import { scenarios } from '../src/engine/scenarios.mjs';
import { evaluateScenario } from '../src/engine/runtime.mjs';
let failed = false;
for (const scenario of scenarios) {
  const { results, ...report } = evaluateScenario(scenario, 200);
  const passed = report.replays === report.count && report.survivors >= report.count * .8 && report.profitable >= report.count * .5;
  console.log(JSON.stringify({ scenario: scenario.id, passed, ...report }, null, 2));
  if (!passed) failed = true;
}
process.exitCode = failed ? 1 : 0;
