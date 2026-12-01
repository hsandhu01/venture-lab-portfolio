import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarios, validateScenario } from '../src/engine/scenarios.mjs';
import { advance, baselineDecision, coach, createRun, evaluateScenario, exportRun, importRun } from '../src/engine/runtime.mjs';

test('400 seeded runs preserve accounting and replay exactly across two scenarios', () => {
  for (const scenario of scenarios) for (let seed = 0; seed < 200; seed++) {
    let run = createRun(scenario, seed);
    while (!run.ended) {
      const before = structuredClone(run);
      run = advance(run, baselineDecision(run));
      const row = run.history.at(-1);
      assert.equal(run.cash, before.cash + row.revenue - row.costs);
      assert.equal(run.cash, scenario.startingCash + run.profit);
      assert.equal(row.sold + row.waste, row.stock);
      assert.equal(row.sold + row.lostSales, row.demand);
      assert.ok(row.sold >= 0 && row.sold <= scenario.capacity);
      assert.ok(Number.isSafeInteger(run.cash));
      assert.equal(before.day, run.day - 1);
      assert.deepEqual(importRun(exportRun(run)), run);
    }
  }
});
test('a decision never mutates its previous snapshot or the supplied command', () => {
  const run = createRun(scenarios[0]);
  const previous = structuredClone(run);
  const decision = baselineDecision(run);
  const next = advance(run, decision);
  assert.deepEqual(run, previous);
  decision.stock = 1;
  assert.notEqual(next.commands[0].stock, 1);
});
test('cash cannot be spent before it exists and rejected input preserves the run', () => {
  const run = createRun({ ...scenarios[0], startingCash: 10000 });
  assert.throws(() => advance(run, { price: 600, stock: 90, marketing: 20000 }), /afford/);
  assert.equal(run.day, 0);
  assert.equal(run.cash, 10000);
});
test('invalid decisions fail before advancing', () => {
  const run = createRun(scenarios[0]);
  for (const decision of [null, {}, { price:NaN,stock:10,marketing:0 }, { price:600,stock:-1,marketing:0 }, { price:600,stock:1.5,marketing:0 }, { price:600,stock:10,marketing:0,cash:10000 }]) {
    assert.throws(() => advance(run,decision));
    assert.equal(run.day,0);
  }
});
test('scenario schema rejects impossible economics, unknown fields and out-of-bounds values', () => {
  for (const patch of [{ days:100 }, { volatility:Infinity }, { unitCost:1000 }, { script:'alert(1)' }, { id:'../bad' }, { baseDemand:'45' }, { schemaVersion:2 }]) {
    assert.throws(() => validateScenario({ ...scenarios[0], ...patch }));
  }
});
test('terminal seasons cannot receive extra commands', () => {
  let run = createRun({ ...scenarios[0], days:3 });
  while (!run.ended) run=advance(run,baselineDecision(run));
  assert.throws(()=>advance(run,baselineDecision(run)),/ended/);
  assert.equal(run.day,3);
});
test('same strategy in different seeds sees different market outcomes', () => {
  const a = createRun(scenarios[0], 1), b = createRun(scenarios[0], 2);
  assert.notDeepEqual(advance(a,baselineDecision(a)).history, advance(b,baselineDecision(b)).history);
});
test('replay detects outcome edits, rejects engine drift and bounds command count', () => {
  const run=advance(createRun(scenarios[0]),{ price:600,stock:45,marketing:0 });
  const bundle=exportRun(run);
  assert.throws(()=>importRun({ ...bundle, expected:{...bundle.expected,cash:0} }),/mismatch/);
  assert.throws(()=>importRun({ ...bundle, engineVersion:'2.0.0' }),/version/);
  assert.throws(()=>importRun({ ...bundle, commands:Array(61).fill(bundle.commands[0]) }),/60/);
});
test('coaching responds to observed inventory problems without changing state', () => {
  const run=advance(createRun(scenarios[0]),{ price:1200,stock:90,marketing:0 });
  const snapshot=structuredClone(run);
  assert.equal(coach(run).topic,'Inventory risk');
  assert.deepEqual(run,snapshot);
});
test('default scenarios meet explicit balance thresholds; pathological balance does not', () => {
  for(const scenario of scenarios){
    const report=evaluateScenario(scenario,100);
    assert.equal(report.replays,100);
    assert.ok(report.survivors>=80);
    assert.ok(report.profitable>=50);
  }
  const bad=evaluateScenario({...scenarios[0],baseDemand:1,rent:30000},100);
  assert.ok(bad.profitable<50);
});
