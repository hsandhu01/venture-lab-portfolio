import { scenarios, fields, validateScenario } from './engine/scenarios.mjs';
import { advance, createRun, exportRun, importRun, coach, baselineDecision } from './engine/runtime.mjs';

const $ = (selector) => document.querySelector(selector);
const main = $('#main');
const escape = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
const number = x => new Intl.NumberFormat('en-US').format(x);
let run = createRun(scenarios[0]);
let draft = structuredClone(scenarios[0]);
let draftEval = null;
let consoleEval = null;
let evaluating = false;
let serverAvailable = false;
let authoringAvailable = false;
let authoringTrace = null;
let session = null;
let busy = false;
let pendingCommand = null;
let tab;
let notificationTimer;
try {
  const saved = localStorage.getItem('venture-lab.run.v1');
  if (saved) run = importRun(JSON.parse(saved));
} catch { /* A corrupt or outdated save starts a fresh run. */ }

function notify(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(notificationTimer);
  notificationTimer = setTimeout(() => $('#toast').classList.remove('visible'), 5000);
}
function save() {
  try { localStorage.setItem('venture-lab.run.v1', JSON.stringify(exportRun(run))); }
  catch { notify('Browser storage is unavailable. Export your replay to keep it.'); }
}
function download(value, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function badge(text, color = 'neutral') { return `<span class="badge ${color}">${escape(text)}</span>`; }
function stat(label, value, note, className = '') { return `<div class="stat ${className}"><span class="eyebrow">${label}</span><strong>${value}</strong><small>${note}</small></div>`; }
function heading(kicker, title, description, actions = '') { return `<div class="page-heading"><div><p class="eyebrow blue">${kicker}</p><h1>${title}</h1><p class="intro">${description}</p></div><div class="heading-actions">${actions}</div></div>`; }
function field(key, label, value, { min, max, step = 1, type = 'number', hint = '' } = {}) {
  return `<label class="field"><span>${label}</span><input name="${key}" type="${type}" value="${escape(value)}" ${min !== undefined ? `min="${min}"` : ''} ${max !== undefined ? `max="${max}"` : ''} step="${step}" required>${hint ? `<small>${hint}</small>` : ''}</label>`;
}
function chart(values, label, blue = false) {
  const min = Math.min(...values) * .9;
  const max = Math.max(...values) * 1.1 + 1;
  const points = values.map((v, i) => `${20 + i * 560 / Math.max(1, values.length - 1)},${110 - (v - min) * 85 / (max - min)}`);
  return `<svg class="chart ${blue ? 'chart-blue' : ''}" viewBox="0 0 600 140" role="img" aria-label="${escape(label)}"><path class="chart-grid" d="M20 25H580 M20 65H580 M20 110H580"/><polygon class="chart-area" points="20,120 ${points.join(' ')} ${20 + (values.length - 1) * 560 / Math.max(1, values.length - 1)},120"/><polyline class="chart-line" points="${points.join(' ')}"/>${points.map(p => { const [x,y] = p.split(','); return `<circle cx="${x}" cy="${y}" r="3"/>`; }).join('')}<text x="20" y="138">START</text><text x="540" y="138">DAY ${values.length - 1}</text></svg>`;
}
function scene() {
  const coffee = run.scenario.product === 'coffee';
  const last = run.history.at(-1);
  const rain = last?.weather === 'rain';
  return `<div class="scene ${rain ? 'rainy' : ''}"><div class="scene-caption">${badge('YOUR LITTLE EMPIRE', 'glass')}<span>${rain ? 'Rainy skies' : 'A fresh opportunity'} · Midtown</span></div><svg viewBox="0 0 640 275" aria-label="Illustration of your ${coffee ? 'coffee cart' : 'print studio'} on a city street" role="img">
    <defs><pattern id="windows" width="35" height="34" patternUnits="userSpaceOnUse"><rect x="12" y="8" width="12" height="17" rx="2" fill="#b8c4e4"/></pattern><pattern id="awning" width="36" height="30" patternUnits="userSpaceOnUse"><rect width="18" height="30" fill="#243de5"/><rect x="18" width="18" height="30" fill="#fff"/></pattern></defs>
    <circle cx="497" cy="44" r="26" fill="#fbd46d"/><path d="M0 70h115v135H0z" fill="#cdd5e9"/><path d="M20 70h95v135H20z" fill="url(#windows)"/><path d="M105 110h75v95h-75z" fill="#dbe1ee"/><path d="M490 62h150v143H490z" fill="#cdd5e9"/><path d="M510 62h130v143H510z" fill="url(#windows)"/><path d="M0 205h640v70H0z" fill="#c4d0b4"/><path d="M0 229h640v46H0z" fill="#bac5ae"/><path d="M0 244h640" stroke="#dfe6d6" stroke-width="3" stroke-dasharray="22 18"/>
    <ellipse cx="324" cy="234" rx="153" ry="12" fill="#889a7d" opacity=".25"/><path d="M218 90h205v131H218z" fill="#fafbf6"/><path d="M226 97h190v30H226z" fill="#e5eaca"/><text x="322" y="118" fill="#21352d" font-size="16" font-weight="800" text-anchor="middle" font-family="system-ui">${coffee ? 'CORNER COFFEE' : 'THE PRINT CLUB'}</text>
    <path d="M210 130h222l-10 32H220z" fill="url(#awning)"/><path d="M223 166h90v45h-90z" fill="#c5dcce"/><path d="M233 173h70v31h-70z" fill="#7ca28d"/><path d="M332 167h75v53h-75z" fill="#e7e8df"/><path d="M341 174h57v40h-57z" fill="#b7c9be"/>
    ${coffee ? '<path d="M258 181h24v20h-24z M282 185h6v10h-6" fill="#fff"/><path d="M263 177q-5-6 0-11m9 11q-5-6 0-11" fill="none" stroke="#fff" stroke-width="2"/>' : '<rect x="246" y="176" width="40" height="25" fill="#f2c96f"/><circle cx="266" cy="188" r="9" fill="#d4784f"/>'}
    <path d="M214 220h214v9H214z" fill="#344b3c"/><rect x="441" y="182" width="39" height="44" rx="3" fill="#3c5748"/><text x="460" y="200" text-anchor="middle" font-family="system-ui" font-size="8" fill="white">OPEN</text><path d="M450 207h20m-20 6h15" stroke="#afc7b6" stroke-width="2"/>
    <path d="M151 170v54" stroke="#6a7a5b" stroke-width="6"/><circle cx="151" cy="150" r="28" fill="#74985e"/><circle cx="141" cy="143" r="20" fill="#90b778"/><path d="M542 165v59" stroke="#6a7a5b" stroke-width="6"/><circle cx="542" cy="148" r="33" fill="#74985e"/><circle cx="530" cy="139" r="23" fill="#90b778"/>
    <g class="customer"><circle cx="186" cy="192" r="8" fill="#c7875f"/><path d="M177 203h18v23h-18z" fill="#e79a53"/><path d="M181 226v12m10-12v12" stroke="#314d45" stroke-width="5"/></g><g class="customer second"><circle cx="506" cy="194" r="8" fill="#8e5a40"/><path d="M497 205h18v23h-18z" fill="#7975bd"/><path d="M501 228v11m10-11v11" stroke="#314d45" stroke-width="5"/></g>
    ${rain ? Array.from({length:18}, (_,i) => `<path d="M${30+i*34} ${20+(i%4)*25}l-6 14" stroke="#8fa7c4" stroke-width="2"/>`).join('') : ''}
  </svg><div class="scene-bottom"><span><span class="open-dot"></span>${run.ended ? 'Season complete' : 'Ready for business'}</span><span>${coffee ? 'Coffee & good decisions' : 'Independent art. Real margins.'}</span></div></div>`;
}

function play() {
  const s = run.scenario;
  const last = run.history.at(-1);
  const tip = coach(run);
  const decision = last ? { price: last.price, stock: last.stock, marketing: last.marketing } : baselineDecision(run);
  main.innerHTML = heading('THE ENTREPRENEURSHIP SANDBOX', 'Your next big thing<br>starts small<span class="blue">.</span>', 'Build a business. Make the calls. Learn what turns an idea into profit.', '<button class="button secondary" data-action="export-run">Export replay</button>') +
    `<div class="scenario-bar"><div class="scenario-identity"><span class="product-icon">${s.product === 'coffee' ? '☕' : '▨'}</span><div><h2>${escape(s.name)}</h2><p>${escape(s.description)}</p></div></div><div class="run-switch"><label class="sr-only" for="preset">Choose a business</label><select id="preset">${scenarios.map(x => `<option value="${x.id}" ${s.id === x.id ? 'selected' : ''}>${escape(x.name)}</option>`).join('')}${!scenarios.some(x=>x.id===s.id)?`<option value="custom" selected>${escape(s.name)}</option>`:''}</select><button class="button secondary" data-action="new-run">New run</button></div></div>
    <div class="stats">${stat('CASH IN THE BANK', money(run.cash), `${money(s.startingCash)} starting capital`)}${stat('TOTAL PROFIT', money(run.profit), run.day ? `After ${run.day} day${run.day === 1 ? '' : 's'} of business` : 'Your story starts today', run.profit < 0 ? 'negative' : 'positive')}${stat('REPUTATION', `${run.reputation}<span class="stat-unit"> / 100</span>`, 'Earn trust. Keep customers coming back.')}${stat('YOUR RUN', `${run.day}<span class="stat-unit"> / ${s.days} days</span>`, `Reproducible world · seed ${run.seed}`)}</div>
    <div class="play-grid"><div class="left-column">${scene()}<section class="panel cash-panel"><div class="panel-heading"><h2>Follow the money</h2><span class="muted">Cash balance</span></div>${chart([s.startingCash, ...run.history.map(x=>x.cash)], `Cash balance over ${run.day} days: ${money(run.cash)}`)}</section><section class="coach"><span class="coach-icon">✳</span><div><p class="eyebrow">FIELD NOTES · ${escape(tip.topic)}</p><p>${escape(tip.text)}</p><small>Adaptive, rule-based coaching</small></div></section></div>
    <section class="panel decision-panel"><div class="panel-heading"><h2>${run.ended ? 'The results are in' : `Make your move`}</h2>${badge(run.ended ? 'RUN COMPLETE' : `DAY ${run.day + 1}`, 'blue-badge')}</div>
    ${run.ended ? `<div class="end-state"><span class="end-icon">${run.profit > 0 ? '✦' : '◈'}</span><h3>${run.profit > 0 ? 'An idea became a business.' : 'Every experiment teaches you.'}</h3><p>You finished with ${money(run.cash)} in cash and ${money(run.profit)} in net profit. Replay your decisions or try another strategy.</p><button class="button primary" data-action="new-run">Try a new run</button><a href="#console">Inspect this run</a></div>` :
    `<p class="muted decision-intro">Set today’s plan, then open for business. Inventory expires at the end of each day.</p><form id="decisions"><label class="range-field" for="price"><span>Price per ${escape(s.product === 'coffee' ? 'cup' : 'print')}<output id="price-output">${money(decision.price)}</output></span><input id="price" name="price" type="range" min="${Math.round(s.basePrice * .5)}" max="${s.basePrice * 2}" step="1" value="${decision.price}"><small>Reference price ${money(s.basePrice)} · cost ${money(s.unitCost)}</small></label>
    <label class="range-field" for="stock"><span>Stock for the day<output id="stock-output">${decision.stock} units</output></span><input id="stock" name="stock" type="range" min="0" max="${s.capacity}" value="${decision.stock}"><small>Capacity ${s.capacity} · pay for every unit you order</small></label>
    <label class="range-field" for="marketing"><span>Marketing spend<output id="marketing-output">${money(decision.marketing)}</output></span><input id="marketing" name="marketing" type="range" min="0" max="20000" step="100" value="${decision.marketing}"><small>Reach more customers. Keep an eye on your costs.</small></label>
    <div class="budget"><div><span>Daily fixed costs</span><strong>${money(s.rent)}</strong></div><div><span>Total committed</span><strong id="commitment"></strong></div><div><span>Break-even sales</span><strong id="breakeven"></strong></div></div><p class="form-error" id="decision-error" role="alert"></p><button class="button primary full" id="advance" type="submit">Open for day ${run.day + 1}</button><p class="footnote">One day. Three decisions. Your business.</p></form>`}
    ${last ? `<div class="yesterday"><p class="eyebrow">LAST DAY’S SNAPSHOT</p><div><span>${last.sold} sold</span><span>${last.waste} unsold</span><strong class="${last.profit >= 0 ? 'green' : 'red'}">${money(last.profit)}</strong></div><small>${last.weather === 'rain' ? 'Rain reduced foot traffic.' : 'Clear skies.'} ${last.event === 'festival' ? 'A local festival boosted demand.' : 'Normal market conditions.'}</small></div>` : ''}</section></div>
    <section class="panel ledger"><div class="panel-heading"><h2>Your business, day by day</h2><a href="#console">Open flight recorder</a></div>${ledger(run)}</section>`;
  $('#decisions')?.addEventListener('input', updateBudget);
  $('#decisions')?.addEventListener('submit', submitDecision);
  updateBudget();
}
function ledger(state) {
  if (!state.history.length) return '<div class="empty-state"><span>◷</span><p>Your first day is a blank page.</p><small>Open for business to see your revenue, costs and results here.</small></div>';
  return `<div class="table-wrap"><table><caption class="sr-only">Daily financial results</caption><thead><tr><th>Day</th><th>Market</th><th>Demand / sold</th><th>Revenue</th><th>Costs</th><th>Profit</th><th>Cash</th></tr></thead><tbody>${state.history.toReversed().map(row => `<tr><td><strong>${row.day}</strong></td><td>${row.weather === 'rain' ? 'Rain' : 'Clear'}${row.event === 'festival' ? ' + festival' : ''}</td><td>${row.demand} / ${row.sold}</td><td>${money(row.revenue)}</td><td>${money(row.costs)}</td><td class="${row.profit >= 0 ? 'green' : 'red'}">${money(row.profit)}</td><td>${money(row.cash)}</td></tr>`).join('')}</tbody></table></div>`;
}
function currentDecision() { return Object.fromEntries(Array.from(new FormData($('#decisions')), ([key, value]) => [key, Number(value)])); }
function updateBudget() {
  if (!$('#decisions')) return;
  const d = currentDecision();
  for (const key of ['price', 'stock', 'marketing']) $(`#${key}-output`).textContent = key === 'stock' ? `${d[key]} units` : money(d[key]);
  const total = d.stock * run.scenario.unitCost + d.marketing + run.scenario.rent;
  $('#commitment').textContent = money(total);
  $('#breakeven').textContent = `${Math.ceil(total / d.price)} units`;
  $('#decision-error').textContent = total > run.cash ? 'This plan exceeds your cash. Reduce stock or marketing.' : '';
  $('#advance').disabled = total > run.cash || busy;
}
async function api(route, body, token) {
  const response = await fetch(route, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(route === '/api/author' ? 35000 : 10000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? `Server returned ${response.status}`);
  return data;
}
async function submitDecision(event) {
  event.preventDefault(); if (busy) return;
  const decision = currentDecision(); busy = true; updateBudget();
  try {
    if (session) {
      if (!pendingCommand || JSON.stringify(pendingCommand.decision) !== JSON.stringify(decision)) pendingCommand = { commandId: crypto.randomUUID(), revision: run.day, decision };
      const response = await api(`/api/sessions/${session.id}/commands`, pendingCommand, session.token);
      run = importRun(response.replay); pendingCommand = null;
    } else run = advance(run, decision);
    save(); play(); notify(`Day ${run.day} complete. ${money(run.history.at(-1).profit)} profit.`);
  } catch (error) { if ($('#decision-error')) $('#decision-error').textContent = error.message; else notify(error.message); }
  finally { busy = false; updateBudget(); }
}
async function startRun(scenario, seed) {
  const next = createRun(scenario, seed);
  if (serverAvailable) {
    const created = await api('/api/sessions', { scenario, seed });
    session = { id: created.id, token: created.token };
    try { sessionStorage.setItem('venture-lab.session', JSON.stringify(session)); } catch { /* Export remains available. */ }
    run = importRun(created.replay);
  } else { session = null; run = next; }
  pendingCommand = null; save(); location.hash = 'play'; render();
  notify(`${scenario.name} is ready. A new business, a fresh start.`);
}

function studio() {
  main.innerHTML = heading('SCENARIO STUDIO', 'Great games start<br>with better questions<span class="blue">.</span>', 'Tune an economy, test the outcomes, and hand a playable business to someone new.', '<button class="button secondary" data-action="import-scenario">Import JSON</button><button class="button secondary" data-action="export-scenario">Export scenario</button>') +
  `<div class="studio-grid"><section class="panel"><div class="panel-heading"><h2>The building blocks</h2><span class="badge neutral">Schema v1</span></div><div class="preset-buttons">${scenarios.map(s=>`<button class="button secondary" data-preset="${s.id}">${escape(s.name)}</button>`).join('')}</div><form id="scenario-form"><div class="form-grid">${field('name', 'Business name', draft.name, {type:'text'})}${field('product', 'Product', draft.product,{type:'text'})}${field('description','The premise',draft.description,{type:'text'})}${field('days','Length of a run (days)',draft.days,{min:3,max:60})}${field('startingCash','Starting cash ($)',draft.startingCash/100,{min:100,max:100000,step:.01})}${field('basePrice','Reference price ($)',draft.basePrice/100,{min:1,max:1000,step:.01})}${field('unitCost','Cost per unit ($)',draft.unitCost/100,{min:.01,max:1000,step:.01})}${field('rent','Daily fixed costs ($)',draft.rent/100,{min:0,max:10000,step:.01})}${field('baseDemand','Base demand (units/day)',draft.baseDemand,{min:1,max:1000})}${field('capacity','Daily capacity (units)',draft.capacity,{min:1,max:2000})}${field('volatility','Market volatility (%)',draft.volatility,{min:0,max:80})}</div><p id="schema-message" class="form-error" role="status"></p></form></section>
  <div class="studio-right"><section class="panel studio-preview"><p class="eyebrow blue">THE ECONOMY AT A GLANCE</p><h2 id="draft-name">${escape(draft.name)}</h2><p id="draft-description">${escape(draft.description)}</p><div class="preview-math"><span>Contribution per sale</span><strong id="draft-margin">${money(draft.basePrice-draft.unitCost)}</strong><small id="draft-break">${Math.ceil(draft.rent/(draft.basePrice-draft.unitCost))} sales cover daily fixed costs</small></div><p class="muted">Changing these rules creates a new scenario. The current game keeps its original rules.</p></section>
  <section class="panel"><div class="panel-heading"><h2>Test before you play</h2>${badge('QUALITY GATE', 'blue-badge')}</div><p class="muted">Run a conservative baseline strategy across 100 reproducible worlds. These are balance signals, not proof of good game design.</p><button class="button primary full" data-action="evaluate-draft" ${evaluating?'disabled':''}>${evaluating ? 'Testing worlds…' : 'Test 100 worlds'}</button><div id="draft-results">${draftEval ? evalSummary(draftEval.report) : '<p class="footnote">No evaluation yet. Start with a baseline.</p>'}</div><button class="button secondary full" id="publish-scenario" data-action="publish-scenario" ${canPublish()?'':'disabled'}>Play this scenario</button><p class="footnote">Requires exact replays, 80% survival and 50% profitability.</p></section>
  <section class="panel ai-authoring"><div class="panel-heading"><h2>Start with a brief</h2>${badge('OPTIONAL AI','blue-badge')}</div><p class="muted">${authoringAvailable ? 'Describe a business. AI proposes rules for you to review, edit and evaluate.' : 'Available in the local server with your API key and model configured. The hosted demo supports manual authoring and JSON imports.'}</p><label class="field" for="design-brief"><span>Your design brief</span><textarea id="design-brief" minlength="10" maxlength="1500" rows="3" placeholder="A neighborhood flower shop teaching inventory risk…" ${authoringAvailable?'':'disabled'}></textarea></label><button class="button secondary full" data-action="generate-scenario" ${authoringAvailable?'':'disabled'}>Draft scenario with AI</button><p class="footnote">A proposal only. Evaluation is required before play.</p>${authoringTrace ? `<p class="muted">Last proposal: ${escape(authoringTrace.model)} · ${authoringTrace.latencyMs} ms · ${authoringTrace.outputTokens ?? '?'} output tokens</p>` : ''}</section>
  <section class="coach compact"><span class="coach-icon">✳</span><div><p class="eyebrow">THE DESIGNER’S LOOP</p><p>Make a hypothesis. Change one variable. Test it. Watch someone play.</p></div></section></div></div>`;
  $('#scenario-form').addEventListener('input', syncDraft);
}
function syncDraft() {
  const data = Object.fromEntries(new FormData($('#scenario-form')));
  const candidate = { ...draft };
  for (const [key,value] of Object.entries(data)) candidate[key] = key in fields ? Number(value) * (['startingCash','basePrice','unitCost','rent'].includes(key)?100:1) : value;
  for (const key of ['startingCash','basePrice','unitCost','rent']) candidate[key] = Math.round(candidate[key]);
  draft = candidate; draftEval = null;
  $('#draft-name').textContent = draft.name;
  $('#draft-description').textContent = draft.description;
  $('#draft-margin').textContent = money(draft.basePrice - draft.unitCost);
  $('#draft-break').textContent = draft.basePrice > draft.unitCost ? `${Math.ceil(draft.rent / (draft.basePrice-draft.unitCost))} sales cover daily fixed costs` : 'Every sale loses money at this price';
  try { validateScenario(draft); $('#schema-message').textContent = ''; }
  catch(error) { $('#schema-message').textContent = error.message; }
  $('#draft-results').innerHTML = '<p class="footnote">Rules changed. Run a fresh evaluation.</p>';
  $('#publish-scenario').disabled = true;
}
function passed(report) { return report.replays === report.count && report.survivors >= report.count * .8 && report.profitable >= report.count * .5; }
function canPublish() { return draftEval && draftEval.input === JSON.stringify(draft) && passed(draftEval.report); }
function evalSummary(report) {
  return `<div class="eval-summary">${badge(passed(report)?'BASELINE PASSED':'REVIEW THE ECONOMY',passed(report)?'green-badge':'orange-badge')}<dl><div><dt>Exact replays</dt><dd>${report.replays} / ${report.count}</dd></div><div><dt>Survived the season</dt><dd>${report.survivors} / ${report.count}</dd></div><div><dt>Profitable businesses</dt><dd>${report.profitable} / ${report.count}</dd></div><div><dt>Median net profit</dt><dd>${money(report.medianProfit)}</dd></div><div><dt>Simulation ticks</dt><dd>${number(report.ticks)}</dd></div><div><dt>Local evaluation time</dt><dd>${report.durationMs} ms</dd></div></dl></div>`;
}
async function evaluate(target) {
  if (evaluating) return;
  const scenario = validateScenario(target === 'draft' ? draft : run.scenario);
  const input = JSON.stringify(scenario);
  evaluating = true; render();
  let worker;
  try {
    const report = await new Promise((resolve,reject) => {
      worker = new Worker('./eval-worker.mjs', { type:'module' });
      const timer = setTimeout(()=>reject(new Error('Evaluation timed out.')),15000);
      worker.onmessage = ({data}) => { clearTimeout(timer); data.error ? reject(new Error(data.error)) : resolve(data.result); };
      worker.onerror = () => { clearTimeout(timer); reject(new Error('Could not start the evaluation worker.')); };
      worker.postMessage({ scenario, count:100 });
    });
    if (target === 'draft' && JSON.stringify(draft) === input) draftEval = { input, report };
    else if (target === 'console') consoleEval = { input, report };
    notify('Evaluation complete. All results come from this device.');
  } finally { worker?.terminate(); evaluating = false; render(); }
}
function recorder() {
  const bundle = exportRun(run);
  let matches;
  try { importRun(bundle); matches = true; } catch { matches = false; }
  main.innerHTML = heading('FLIGHT RECORDER', 'Every decision<br>leaves a trail<span class="blue">.</span>', 'Reconstruct a run, inspect its economics, and test whether a strategy survives a different world.', '<button class="button secondary" data-action="import-run">Import replay</button><button class="button primary" data-action="export-run">Export this run</button>') +
    `<div class="stats">${stat('REPLAY INTEGRITY',matches?'Exact match':'Mismatch','Recomputed from rules + seed + decisions',matches?'positive':'negative')}${stat('RECORDED DECISIONS',run.commands.length,'One accepted command per simulation day')}${stat('ENGINE VERSION',bundle.engineVersion,'Replay bundles pin the engine version')}${stat('WORLD SEED',run.seed,'Same inputs. Same outcome.')}</div>
    <div class="console-grid"><section class="panel"><div class="panel-heading"><h2>The event trail</h2>${badge(session?'Server persisted':'Browser local','neutral')}</div>${ledger(run)}<details><summary>Inspect the replay contract</summary><pre>${escape(JSON.stringify(bundle,null,2))}</pre></details></section><div><section class="panel"><div class="panel-heading"><h2>Test the wider picture</h2>${badge('MEASURED HERE','blue-badge')}</div><p class="muted">Run ${escape(run.scenario.name)} across 100 seeds using the baseline policy. Your own decisions stay intact.</p><button class="button primary full" data-action="evaluate-console" ${evaluating?'disabled':''}>${evaluating?'Testing worlds…':'Evaluate 100 worlds'}</button>${consoleEval && consoleEval.input === JSON.stringify(run.scenario)?evalSummary(consoleEval.report):'<p class="footnote">Results appear after you run an evaluation.</p>'}</section><section class="panel seed-panel"><h2>A different world</h2><p class="muted">Start a new run with the same rules and a seed you choose.</p><label class="field" for="seed"><span>World seed</span><input id="seed" type="number" min="0" max="4294967295" value="${run.seed}" step="1"></label><button class="button secondary full" data-action="seed-run">Start seeded run</button></section></div></div>`;
}
function about() {
  main.innerHTML = heading('UNDER THE HOOD', 'A small platform.<br>A complete loop<span class="blue">.</span>', 'An independent engineering portfolio by Harry Sandhu. Original mechanics and content; no affiliation with Founders School.') + `<div class="about-grid"><section class="panel"><h2>Play. Author. Verify.</h2><p>Two businesses use the same versioned, deterministic runtime. Designers change validated data. Players make decisions. The recorder rebuilds every outcome from those inputs.</p><div class="architecture"><span>Scenario data</span><b>+</b><span>Seed & decisions</span><b>=</b><span>Reproducible run</span></div><p>The browser demo keeps your game on this device. The repository also includes a local Node server with SQLite persistence, bearer session credentials, optimistic revisions, and transactional command deduplication.</p><a href="https://github.com/hsandhu01" target="_blank" rel="noreferrer">Harry’s GitHub profile</a></section><section class="panel"><h2>What this proves</h2><ul><li>One runtime supports different scenario economies.</li><li>Design changes pass a schema and measured balance gate.</li><li>Commands replay deterministically and invalid inputs fail.</li><li>Rule-based coaching adapts to observed player outcomes.</li></ul><h2>What comes next</h2><p>Real player research, authenticated production accounts, distributed session ownership, network load tests, and a measured LLM authoring integration. This demo does not claim 100,000-player capacity or live LLM behavior.</p><p class="muted">See the repository for architecture decisions, engineering verification, tests, and the demo walkthrough.</p></section></div>`;
}
function render() {
  $('#runtime-badge').textContent = session ? 'Authoritative local server' : serverAvailable ? 'Server ready · start a new run' : 'Browser sandbox';
  tab = ['play','studio','console','about'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'play';
  const labels = { play:'Play a simulation', studio:'Scenario studio', console:'Flight recorder', about:'The platform' };
  $('#workspace-name').textContent = labels[tab];
  document.title = `${labels[tab]} — Venture Lab`;
  document.querySelectorAll('[data-tab]').forEach(a=> { a.classList.toggle('active',a.dataset.tab===tab); if (a.dataset.tab === tab) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current'); });
  ({play,studio,console:recorder,about})[tab]();
}
async function importFile(kind) {
  const input = document.createElement('input'); input.type='file'; input.accept='.json,application/json';
  input.addEventListener('change',async()=> {
    try {
      const file = input.files[0]; if (!file) return;
      if (file.size > 100000) throw new Error('Choose a JSON file smaller than 100 KB.');
      const data = JSON.parse(await file.text());
      if (kind==='scenario') { draft = structuredClone(validateScenario(data)); draftEval=null; location.hash='studio'; }
      else { run=importRun(data); session=null; pendingCommand=null; try { sessionStorage.removeItem('venture-lab.session'); } catch {} save(); location.hash='console'; }
      render(); notify(kind==='scenario'?'Scenario imported. Test it before playing.':'Replay verified and imported.');
    } catch(error) { notify(error.message); }
  });
  input.click();
}
main.addEventListener('click',async event=> {
  const preset = event.target.closest('[data-preset]');
  if (preset) { draft=structuredClone(scenarios.find(s=>s.id===preset.dataset.preset)); draftEval=null; studio(); return; }
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!action) return;
  try {
    if(action==='export-run') download(exportRun(run),`${run.scenario.id}-seed-${run.seed}.json`);
    if(action==='new-run') {
      const selected = $('#preset')?.value;
      await startRun(!selected || selected === run.scenario.id ? run.scenario : scenarios.find(s=>s.id===selected) ?? run.scenario,run.seed);
    }
    if(action==='seed-run') await startRun(run.scenario,Number($('#seed').value));
    if(action==='export-scenario') download(validateScenario(draft),`${draft.id}.scenario.json`);
    if(action==='import-scenario') await importFile('scenario');
    if(action==='import-run') await importFile('run');
    if(action==='evaluate-draft') await evaluate('draft');
    if(action==='evaluate-console') await evaluate('console');
    if(action==='publish-scenario' && canPublish()) await startRun(validateScenario(draft),42);
    if(action==='generate-scenario' && authoringAvailable) {
      const button = event.target.closest('button'); const prompt = $('#design-brief').value;
      button.disabled=true; button.textContent='Drafting scenario…';
      try {
        const result = await api('/api/author',{prompt});
        draft=structuredClone(validateScenario(result.scenario)); draftEval=null; authoringTrace=result.trace;
        studio(); notify('AI proposal loaded. Review the rules and test 100 worlds.');
      } finally { if (button.isConnected) { button.disabled=false; button.textContent='Draft scenario with AI'; } }
    }
  } catch(error) { notify(error.message); }
});
window.addEventListener('hashchange',()=> {render(); window.scrollTo({top:0});});
render();
async function connectServer() {
  if (document.querySelector('meta[name="venture-lab-runtime"][content="static"]')) return; // static build: browser sandbox only
  try {
    const health = await api('/api/health');
    if (health.runtime !== 'authoritative-sqlite') return;
    serverAvailable=true;
    authoringAvailable=health.authoring;
    const saved = sessionStorage.getItem('venture-lab.session');
    if (saved) {
      session = JSON.parse(saved);
      const result = await api(`/api/sessions/${session.id}`,null,session.token);
      run=importRun(result.replay); save(); render();
    }
    $('#runtime-badge').textContent = session ? 'Authoritative local server' : 'Server ready · start a new run';
  } catch { session = null; /* Static hosting intentionally serves a browser-only sandbox. */ }
}
connectServer();
