import assert from 'node:assert/strict';
import test from 'node:test';
import { createHmac, randomBytes } from 'node:crypto';
import { APP_ID, GAME_ORIGIN, PATH, MAX_BYTES, handle, windowLimit } from '../backend/vk-auth/core.mjs';
import { createVerifierServer } from '../backend/vk-auth/node.mjs';
import worker from '../backend/vk-auth/worker.mjs';

// Random key for this test process only. Synthetic VK fields, not a live user or credential.
const key = randomBytes(32).toString('hex');
function launch(extra = {}) {
  const f = {vk_user_id:'123', vk_platform:'desktop_web', vk_language:'ru', vk_app_id:APP_ID,
    vk_access_token_settings:'', vk_ts:String(Math.floor(Date.now()/1000)), ...extra};
  for (const k of Object.keys(f)) if (f[k] === undefined) delete f[k];
  const s = Object.keys(f).sort().map(k => k+'='+encodeURIComponent(f[k])).join('&');
  return new URLSearchParams({...f, sign:createHmac('sha256',key).update(s).digest('base64url')});
}
const req = (body, extra={}) => new Request('https://test.invalid'+PATH, {method:'POST',body,
  headers:{'Content-Type':'application/x-www-form-urlencoded', Origin:GAME_ORIGIN,...extra}});
const check = body => handle(req(body),key,()=>true);
test('real HTTP handler: signed Unicode, blank fields, encoded delimiter and distinct ordering',async t => {
  const server = createVerifierServer(key);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(()=>new Promise(r=>server.close(r)));
  const p = launch({vk_ref:'тест / &+%='});
  const url = 'http://127.0.0.1:'+server.address().port+PATH;
  const raw = new URLSearchParams([...p].reverse()).toString();
  const res = await fetch(url, {method:'POST',body:raw, headers:{Origin:GAME_ORIGIN,'Content-Type':'application/x-www-form-urlencoded'}});
  assert.equal(res.status,200); assert.deepEqual(await res.json(),{ok:true});
  assert.equal(res.headers.get('Access-Control-Allow-Origin'),GAME_ORIGIN);
  assert.equal(res.headers.get('Cache-Control'),'no-store'); assert.equal(res.headers.has('Set-Cookie'),false);
});
test('tampered identity, malformed signature and absent signature rejected',async()=>{
  for(const fn of [p=>p.set('vk_user_id','456'),p=>p.set('sign','corrupt'),p=>p.delete('sign'),p=>p.delete('vk_platform'),
    p=>p.append('vk_user_id','456'),p=>p.append('sign',p.get('sign')),p=>p.set('access_token','not-allowed')]){
    const p=launch(); fn(p); const r=await check(p.toString()); assert.equal(r.status,401); assert.deepEqual(await r.json(),{ok:false});
  }
});
test('wrong app and stale/future authenticated timestamps rejected',async()=>{
  for(const extra of [{vk_app_id:'123'},{vk_ts:'1710000000'},{vk_ts:String(Math.floor(Date.now()/1000)+1000)},{vk_ts:''}]){
    assert.equal((await check(launch(extra).toString())).status,401);
  }
});
test('no credential, unknown origin, size and rate limits',async()=>{
  assert.equal((await handle(req(''),'',()=>true)).status,503);
  const badOrigin=await handle(req('',{Origin:GAME_ORIGIN+'.invalid'}),key,()=>true);
  assert.equal(badOrigin.status,403); assert.equal(badOrigin.headers.has('Access-Control-Allow-Origin'),false);
  const tooLarge=await handle(req('x'.repeat(MAX_BYTES+1)),key,()=>true); assert.equal(tooLarge.status,413);
  assert.equal((await handle(req(''),key,()=>false)).status,429);
  let now = 0; const l = windowLimit(1,()=>now);
  assert.equal(l(),true); assert.equal(l(),false); now=60000; assert.equal(l(),true);
});
test('OPTIONS matches production origin only, no credentials; no parameters accepted in URLs',async()=>{
  const response=await handle(new Request('https://test.invalid'+PATH,{method:'OPTIONS',headers:{Origin:GAME_ORIGIN,'Access-Control-Request-Method':'POST'}}),key,()=>true);
  assert.equal(response.status,204); assert.equal(response.headers.get('Access-Control-Allow-Origin'),GAME_ORIGIN);
  assert.equal(response.headers.has('Access-Control-Allow-Credentials'),false);
  assert.equal((await handle(new Request('https://test.invalid'+PATH+'?x=1',{headers:{Origin:GAME_ORIGIN}}),key,()=>true)).status,404);
});
test('Worker adapter: success from a shared verifier, closed without rate limiter',async()=>{
  assert.equal((await worker.fetch(req(launch().toString()),{VK_APP_SECRET:key,LAUNCHES:{limit:async()=>({success:true})}})).status,200);
  assert.equal((await worker.fetch(req(launch().toString()),{VK_APP_SECRET:key})).status,503);
});

test('documented earlier schema: signature still required with no timestamp',async()=>{
  assert.equal((await check(launch({vk_ts:undefined}).toString())).status,200);
  const p=launch();p.delete('vk_ts');
  assert.equal((await check(p.toString())).status,401);
});
test('Yandex index.handler: direct HTTP/plain, base64, rejected input and per-origin CORS',async()=>{
  const {handler}=await import('../backend/vk-auth/index.js');
  const oldSecret=process.env.VK_APP_SECRET, oldId=process.env.VK_APP_ID;
  try {
    process.env.VK_APP_SECRET=key; process.env.VK_APP_ID=APP_ID;
    const e={httpMethod:'POST',headers:{Origin:GAME_ORIGIN,'Content-Type':'application/x-www-form-urlencoded'},requestContext:{},queryStringParameters:{},body:launch().toString(),isBase64Encoded:false};
    for(const item of [e, {...e,isBase64Encoded:true,body:Buffer.from(e.body).toString('base64')}]){
      const r=await handler(item); assert.equal(r.statusCode,200); assert.deepEqual(JSON.parse(r.body),{ok:true});
      assert.equal(new Headers(r.headers).get('Access-Control-Allow-Origin'),GAME_ORIGIN);
    }
    assert.equal((await handler({...e,body:e.body.replace('desktop_web','mobile_web')})).statusCode,401);
    assert.equal((await handler({...e,isBase64Encoded:true,body:'!'})).statusCode,400);
    assert.equal((await handler({...e,body:'x'.repeat(MAX_BYTES+1)})).statusCode,413);
    assert.equal((await handler({...e,headers:{...e.headers,Origin:'https://else.invalid'}})).statusCode,403);
    assert.equal((await handler({...e,httpMethod:'OPTIONS',headers:{...e.headers,'Access-Control-Request-Method':'POST'}})).statusCode,204);
    assert.equal((await handler({...e,queryStringParameters:{vk_user_id:'123'}})).statusCode,400);
    process.env.VK_APP_ID='123'; assert.equal((await handler(e)).statusCode,503);
  } finally {
    for(const [k,v] of Object.entries({VK_APP_ID:oldId,VK_APP_SECRET:oldSecret})) {
      if(v===undefined) delete process.env[k]; else process.env[k]=v;
    }
  }
});
