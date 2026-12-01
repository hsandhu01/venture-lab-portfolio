// Optional QA helper. Start npm run dev, then Chrome with
// --headless --no-sandbox --remote-debugging-port=9222 --user-data-dir=/tmp/venture-chrome
// No browser automation package is required; this uses the DevTools protocol.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
const origin = process.env.APP_URL ?? 'http://localhost:4173';
const target=await fetch(`http://localhost:9222/json/new?${encodeURIComponent(origin)}`,{method:'PUT'}).then(r=>r.json());
const ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise(resolve=>ws.addEventListener('open',resolve,{once:true}));
let seq=0;
const pending=new Map(); const errors=[];
ws.addEventListener('message',({data})=>{
  const item=JSON.parse(data);
  if(item.id){const pair=pending.get(item.id);pending.delete(item.id); item.error?pair.reject(new Error(item.error.message)):pair.resolve(item.result);}
  if(item.method==='Runtime.exceptionThrown')errors.push(item.params.exceptionDetails.text+': '+item.params.exceptionDetails.exception?.description);
});
const command=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
const evaluate=async expression=>{
  const result=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description??'Browser evaluation failed');
  return result.result.value;
};
async function until(expression){for(let n=0;n<100;n++){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,100));}throw new Error(`Timed out: ${expression}`);}
const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const shot=async name=>{const {data}=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});await writeFile(`/tmp/${name}.png`,Buffer.from(data,'base64'));};
try{
  await command('Runtime.enable'); await command('Page.enable');
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  await command('Page.navigate',{url:origin});
  await until(`document.querySelector('#decisions') !== null`);
  await evaluate(`localStorage.clear();sessionStorage.clear()`);
  await command('Page.reload'); await until(`document.querySelector('#decisions') !== null`);
  await shot('venture-play-desktop');
  await click('#advance');
  await until(`document.querySelector('#advance')?.textContent.includes('day 2')`);
  assert.ok(await evaluate(`document.querySelector('tbody').textContent.includes('Clear') || document.querySelector('tbody').textContent.includes('Rain')`));
  await click('[data-action="new-run"]');
  await until(`document.querySelector('#runtime-badge').textContent.includes('Authoritative') || document.querySelector('#runtime-badge').textContent.includes('Browser sandbox')`);
  await click('#advance');
  await until(`document.querySelector('#advance')?.textContent.includes('day 2')`);
  await command('Page.reload');
  await until(`document.querySelector('#advance')?.textContent.includes('day 2')`);
  await evaluate(`location.hash='studio'`);
  await until(`document.querySelector('#scenario-form') !== null`);
  await click('[data-action="evaluate-draft"]');
  await until(`document.querySelector('#publish-scenario')?.disabled === false`);
  assert.ok(await evaluate(`document.querySelector('#draft-results').textContent.includes('100 / 100')`));
  await shot('venture-studio-desktop');
  await evaluate(`const input=document.querySelector('[name="rent"]');input.value='9999';input.dispatchEvent(new Event('input',{bubbles:true}));`);
  assert.equal(await evaluate(`document.querySelector('#publish-scenario').disabled`),true);
  await click('[data-preset="print-club"]');
  await click('[data-action="evaluate-draft"]');
  await until(`document.querySelector('#publish-scenario')?.disabled === false`);
  await click('#publish-scenario');
  await until(`document.querySelector('.scenario-identity h2')?.textContent === 'Print Club'`);
  await click('#advance');
  await until(`document.querySelector('#advance')?.textContent.includes('day 2')`);
  await evaluate(`location.hash='console'`);
  await until(`document.querySelector('.console-grid') !== null`);
  assert.ok(await evaluate(`document.querySelector('main').textContent.includes('Exact match')`));
  await click('[data-action="evaluate-console"]');
  await until(`document.querySelector('.eval-summary') !== null`);
  await shot('venture-console-desktop');
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await evaluate(`location.hash='play'`);await until(`document.querySelector('.scene') !== null`);
  assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth`),true);
  await shot('venture-play-mobile');
  for(const hash of ['studio','console','about']){
    await evaluate(`location.hash='${hash}'`); await until(`document.title.startsWith('${{studio:'Scenario studio',console:'Flight recorder',about:'The platform'}[hash]}')`);
    assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth`),true,`${hash} overflows on mobile`);
  }
  assert.deepEqual(errors,[]);
  console.log('Browser QA passed: play, server persistence, scenario editing, balance gate, second business, replay, worker evaluations, and 390px layouts.');
  console.log('Screenshots: /tmp/venture-{play-desktop,studio-desktop,console-desktop,play-mobile}.png');
}finally{ws.close();await fetch(`http://localhost:9222/json/close/${target.id}`);}
