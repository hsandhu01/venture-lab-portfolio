import { validateScenario } from './scenarios.mjs';

export const ENGINE_VERSION = '1.0.0';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Stateless random draw: identical scenario, seed and command log reproduce every tick.
export function random(seed, day, channel = 0) {
  let t = (seed ^ Math.imul(day + 1, 0x9e3779b9) ^ Math.imul(channel + 1, 0x85ebca6b)) >>> 0;
  t = Math.imul(t ^ (t >>> 16), 0x21f0aaad);
  t = Math.imul(t ^ (t >>> 15), 0x735a2d97);
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
}

export function createRun(scenario, seed = 42) {
  const config = validateScenario(scenario);
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Seed must be a uint32.');
  return { engineVersion: ENGINE_VERSION, scenario: config, seed, day: 0, cash: config.startingCash, profit: 0, reputation: 65, history: [], commands: [], ended: false };
}

export function validateCommand(command, scenario) {
  if (!command || typeof command !== 'object' || Array.isArray(command)) throw new Error('Decision must be an object.');
  if (Object.keys(command).some(k => !['price', 'stock', 'marketing'].includes(k))) throw new Error('Unknown decision field.');
  const limits = { price: [Math.max(1, Math.round(scenario.basePrice * .5)), scenario.basePrice * 2], stock: [0, scenario.capacity], marketing: [0, 20000] };
  for (const [key, [min, max]] of Object.entries(limits)) {
    if (!Number.isSafeInteger(command[key]) || command[key] < min || command[key] > max) throw new Error(`${key} must be an integer from ${min} to ${max}.`);
  }
  return { price: command.price, stock: command.stock, marketing: command.marketing };
}

export function advance(run, input) {
  if (run.ended) throw new Error('This run has ended. Start a new run.');
  const s = run.scenario;
  const command = validateCommand(input, s);
  const committedCost = command.stock * s.unitCost + command.marketing + s.rent;
  if (committedCost > run.cash) throw new Error('You cannot afford stock, marketing and rent. Reduce your order or marketing.');
  const weather = random(run.seed, run.day) < .22 ? 'rain' : 'clear';
  const event = random(run.seed, run.day, 1) < .16 ? 'festival' : 'normal';
  const market = 1 + (random(run.seed, run.day, 2) * 2 - 1) * s.volatility / 100;
  const priceFactor = clamp((s.basePrice / command.price) ** 1.6, .15, 3);
  const reach = 1 + Math.sqrt(command.marketing / 100) * .07;
  const demand = Math.max(0, Math.round(s.baseDemand * market * priceFactor * reach * (.6 + run.reputation / 100) * (weather === 'rain' ? .72 : 1) * (event === 'festival' ? 1.5 : 1)));
  const sold = Math.min(command.stock, demand);
  const revenue = sold * command.price;
  const profit = revenue - committedCost;
  const cash = run.cash + profit;
  const lostSales = Math.max(0, demand - sold);
  const waste = command.stock - sold;
  const reputation = clamp(run.reputation + (lostSales > demand * .25 ? -4 : 2) + (command.price > s.basePrice * 1.5 ? -3 : 0), 10, 100);
  const row = { day: run.day + 1, ...command, weather, event, demand, sold, lostSales, waste, revenue, costs: committedCost, profit, cash, reputation };
  return { ...run, day: row.day, cash, profit: run.profit + profit, reputation, history: [...run.history, row], commands: [...run.commands, command], ended: row.day >= s.days || cash < s.rent };
}

export function replay(scenario, seed, commands) {
  if (!Array.isArray(commands) || commands.length > 60) throw new Error('Replay must contain at most 60 decisions.');
  return commands.reduce(advance, createRun(scenario, seed));
}

export function exportRun(run) {
  return { formatVersion: 1, engineVersion: ENGINE_VERSION, scenario: run.scenario, seed: run.seed, commands: run.commands, expected: { day: run.day, cash: run.cash, profit: run.profit, reputation: run.reputation } };
}

export function importRun(bundle) {
  if (!bundle || bundle.formatVersion !== 1 || bundle.engineVersion !== ENGINE_VERSION) throw new Error('Unsupported replay or engine version.');
  const run = replay(bundle.scenario, bundle.seed, bundle.commands);
  const actual = exportRun(run).expected;
  if (!bundle.expected || Object.keys(actual).some(key => actual[key] !== bundle.expected[key])) throw new Error('Replay mismatch: the recorded outcome differs from the reconstructed state.');
  return run;
}

// Explainable teaching policies are read-only; a future LLM receives these observations,
// and cannot issue game commands. These messages are deliberately not presented as AI.
export function coach(run) {
  const last = run.history.at(-1);
  if (!last) return { topic: 'Unit economics', text: `Each sale at the reference price contributes ${((run.scenario.basePrice - run.scenario.unitCost) / 100).toFixed(2)} dollars before rent and marketing. Can you cover your daily fixed costs?` };
  if (last.lostSales > 5) return { topic: 'Opportunity cost', text: `${last.lostSales} customers left empty-handed. Try stocking more tomorrow, but leave cash for rent.` };
  if (last.waste > last.stock * .3) return { topic: 'Inventory risk', text: `${last.waste} unsold units were written off. Reduce tomorrow’s stock and see how your margin changes.` };
  if (last.profit < 0) return { topic: 'Contribution margin', text: 'Sales did not cover today’s costs. Compare your price, unit cost and marketing spend before changing everything at once.' };
  return { topic: 'Controlled experiments', text: 'You made a profit today. Change one decision at a time to learn what improves it. A different seed will test whether your strategy holds up.' };
}

export function baselineDecision(run) {
  const s = run.scenario;
  const affordable = Math.max(0, Math.floor((run.cash - s.rent) / s.unitCost));
  return { price: s.basePrice, stock: Math.min(s.capacity, affordable, Math.round(s.baseDemand * 1.15)), marketing: 0 };
}

export function evaluateScenario(scenario, count = 100) {
  validateScenario(scenario);
  if (!Number.isInteger(count) || count < 1 || count > 10000) throw new Error('Evaluation count must be 1–10000.');
  const start = performance.now();
  const results = [];
  let ticks = 0;
  let replays = 0;
  for (let seed = 0; seed < count; seed++) {
    let run = createRun(scenario, seed);
    while (!run.ended) { run = advance(run, baselineDecision(run)); ticks++; }
    if (importRun(exportRun(run)).cash === run.cash) replays++;
    results.push({ seed, cash: run.cash, profit: run.profit, days: run.day, survived: run.day === scenario.days && run.cash >= scenario.rent });
  }
  const sorted = results.map(x => x.profit).sort((a, b) => a - b);
  return { count, ticks, replays, survivors: results.filter(x => x.survived).length, profitable: results.filter(x => x.profit > 0).length, medianProfit: sorted[Math.floor(count / 2)], minProfit: sorted[0], maxProfit: sorted.at(-1), durationMs: Math.round((performance.now() - start) * 100) / 100, results };
}
