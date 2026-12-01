import { scenarios } from '../src/engine/scenarios.mjs';
import { advance, baselineDecision, createRun } from '../src/engine/runtime.mjs';
const sessions = Number(process.argv[2] ?? 1000);
if (!Number.isInteger(sessions) || sessions < 1 || sessions > 100000) throw new Error('Use 1–100000 sessions.');
const start = performance.now();
let ticks = 0;
for (let seed = 0; seed < sessions; seed++) {
  let run = createRun(scenarios[seed % scenarios.length], seed);
  while (!run.ended) { run = advance(run, baselineDecision(run)); ticks++; }
}
const ms = performance.now() - start;
console.log(JSON.stringify({ kind: 'single-process sequential CPU microbenchmark; excludes network and storage', sessions, ticks, elapsedMs: Math.round(ms), ticksPerSecond: Math.round(ticks / (ms / 1000)), node: process.version }, null, 2));
