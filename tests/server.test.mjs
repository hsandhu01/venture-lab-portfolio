import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from '../src/server.mjs';
import { scenarios } from '../src/engine/scenarios.mjs';

async function start(options) {
  const server=createServer(options); server.listen(0,'127.0.0.1'); await once(server,'listening');
  const base=`http://127.0.0.1:${server.address().port}`;
  const request=async(route,body,token,headers={})=>{
    const response=await fetch(base+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`} : {}),...headers},...(body?{body:JSON.stringify(body)}:{})});
    return { status:response.status, data:await response.json() };
  };
  const close=async()=>{ server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); };
  return {base,request,close};
}
const create=app=>app.request('/api/sessions',{scenario:scenarios[0],seed:42});
const decision={price:600,stock:45,marketing:0};

test('API persists an authoritative decision and replays an identical retry once',async()=>{
  const app=await start();
  try{
    const created=await create(app); assert.equal(created.status,201);
    const {id,token}=created.data;
    const command={commandId:'test-command',revision:0,decision};
    const [a,b]=await Promise.all([app.request(`/api/sessions/${id}/commands`,command,token),app.request(`/api/sessions/${id}/commands`,command,token)]);
    assert.equal(a.status,200); assert.deepEqual(a,b);
    const state=await app.request(`/api/sessions/${id}`,null,token);
    assert.equal(state.data.revision,1); assert.equal(state.data.replay.commands.length,1);
  }finally{await app.close();}
});
test('stale revisions and conflicting idempotency payloads are rejected',async()=>{
  const app=await start();
  try{
    const {id,token}=(await create(app)).data;
    const route=`/api/sessions/${id}/commands`;
    const command={commandId:'one',revision:0,decision};
    assert.equal((await app.request(route,command,token)).status,200);
    assert.equal((await app.request(route,{...command,commandId:'two'},token)).status,409);
    assert.equal((await app.request(route,{...command,decision:{...decision,stock:40}},token)).status,409);
  }finally{await app.close();}
});
test('failed commands roll back without consuming a revision or dedupe key',async()=>{
  const app=await start();
  try{
    const {id,token}=(await create(app)).data;
    const route=`/api/sessions/${id}/commands`;
    assert.equal((await app.request(route,{commandId:'retry',revision:0,decision:{...decision,stock:-1}},token)).status,400);
    assert.equal((await app.request(route,{commandId:'retry',revision:0,decision},token)).status,200);
  }finally{await app.close();}
});
test('session credentials isolate private state, and cross-origin writes fail',async()=>{
  const app=await start();
  try{
    const {id}=(await create(app)).data;
    assert.equal((await app.request(`/api/sessions/${id}`)).status,401);
    assert.equal((await app.request(`/api/sessions/${id}`,null,'wrong')).status,401);
    assert.equal((await app.request('/api/sessions',{scenario:scenarios[0],seed:1},null,{Origin:'https://evil.example'})).status,403);
  }finally{await app.close();}
});
test('saved sessions and command receipts survive a server restart',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'venture-test-')); const database=path.join(dir,'db.sqlite');
  let app=await start({database});
  try{
    const {id,token}=(await create(app)).data;
    const command={commandId:'durable',revision:0,decision};
    const accepted=await app.request(`/api/sessions/${id}/commands`,command,token);
    await app.close(); app=await start({database});
    const recovered=await app.request(`/api/sessions/${id}`,null,token);
    assert.equal(recovered.data.revision,1);
    assert.deepEqual(await app.request(`/api/sessions/${id}/commands`,command,token),accepted);
  }finally{await app.close(); await rm(dir,{recursive:true,force:true});}
});
test('static assets have correct MIME types and private source files are not served',async()=>{
  const app=await start();
  try{
    const html=await fetch(app.base+'/'); assert.equal(html.status,200); assert.match(html.headers.get('content-type'),/text\/html/);
    const module=await fetch(app.base+'/engine/runtime.mjs'); assert.match(module.headers.get('content-type'),/javascript/);
    assert.equal((await fetch(app.base+'/server.mjs')).status,404);
    assert.equal((await fetch(app.base+'/.env')).status,404);
    assert.equal((await app.request('/api/author',{prompt:'Build a flower shop'})).status,503);
  }finally{await app.close();}
});
