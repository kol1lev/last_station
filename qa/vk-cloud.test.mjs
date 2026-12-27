import assert from "node:assert/strict";
import test from "node:test";
import {CloudSaves} from "../src/vk-cloud.ts";
function device(){const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};}
function vk(){const values=new Map();return {values,keys:async()=>[...values.keys()],get:async ks=>Object.fromEntries(ks.map(k=>[k,values.get(k)||""])),set:async(k,v)=>{assert(v.length<=4095);values.set(k,v);}};}
const make=(p,s=device())=>new CloudSaves(p,s,x=>x.startsWith("SAVE:"),"test-profile");
test("actual codec roundtrip / cloud restore / preserve dirty local / explicit fork choice",async()=>{
  const port=vk(),a=make(port),b=make(port);
  await a.publish("SAVE:phase1");const first=await b.inspect(null);assert.equal(first.adopt.text,"SAVE:phase1");b.accept(first.adopt);
  await b.publish("SAVE:phase2");const fork=await a.inspect("SAVE:offline-work");assert.equal(fork.choices.length,1);assert.equal(fork.choices[0].text,"SAVE:phase2");
  await assert.rejects(a.publish("SAVE:offline-work"));await a.publish("SAVE:offline-work",fork.choices.map(x=>x.clock));
  const next=await b.inspect("SAVE:phase2");assert.equal(next.adopt.text,"SAVE:offline-work");
});
test("simultaneous devices keep both heads; interrupted writes preserve published manifest",async()=>{
  const port=vk(),a=make(port),b=make(port);await Promise.all([a.publish("SAVE:a"),b.publish("SAVE:b")]);
  const c=make(port),r=await c.inspect(null);assert.equal(r.choices.length,2);
  await c.publish("SAVE:a",r.choices.map(x=>x.clock));
  const set=port.set;port.set=async(k,v)=>{if(k.endsWith("_h"))throw Error("interrupted");await set(k,v)};
  await assert.rejects(c.publish("SAVE:interrupted"));assert.equal((await make(port).inspect(null)).adopt.text,"SAVE:a");
});
test("purge clears only game values, leaves no resurrectable offline save; partial failure is reported",async()=>{
  const port=vk(),a=make(port),b=make(port);await a.publish("SAVE:old");const r=await b.inspect(null);b.accept(r.adopt);
  port.values.set("other_app_setting","keep");
  const set=port.set;port.set=async(k,v)=>{if(!v&&k.endsWith("_h"))throw Error("offline");await set(k,v)};
  await assert.rejects(a.erase());await assert.rejects(b.publish("SAVE:old-offline"));port.set=set;await a.erase();
  assert.equal(port.values.get("other_app_setting"),"keep");assert.equal([...port.values].filter(([k,v])=>k.startsWith("ls2_")&&k!=="ls2_reset"&&v).length,0);
  assert.equal((await b.inspect("SAVE:old")).erased,true);await assert.rejects(b.publish("SAVE:old"));await b.acknowledgeReset();
  assert.deepEqual(await b.inspect(null),{choices:[]});
});
test("no cloud write for malformed or corrupted data on reading",async()=>{
  const port=vk(),a=make(port);await a.publish("SAVE:clean");const p=[...port.values.keys()].find(k=>k.match(/_0_0$/));port.values.set(p,"broken");
  await assert.rejects(make(port).inspect(null));
});
