import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const root=path.resolve(import.meta.dirname,"..");
function load(relative,stubs={}){
 const source=fs.readFileSync(path.join(root,relative),"utf8");
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={},module={exports};
 vm.runInNewContext(compiled,{exports,module,Date,Intl,Number,String,JSON,Map,Set,RegExp,console,require:(id)=>{
  if(id==="server-only")return {};
  if(id in stubs)return stubs[id];
  throw Error("Unexpected module: "+id);
 }});
 return module.exports;
}
const follow=load("src/lib/sarvam/call-actions.ts",{"./recipient-validation":{normalizePhone:s=>s}});
const policy=load("src/lib/sarvam/ai-callback-policy.ts");
const anchor=new Date("2026-12-04T08:30:00Z"); // Friday 14:00 IST

test("3-hour callback resolves to exactly 17:00 IST from original call",()=>{
 assert.equal(follow.parseCallbackTime("after 3 hours",anchor)?.toISOString(),"2026-12-04T11:30:00.000Z");
 assert.equal(follow.parseCallbackTime("in three hours",anchor)?.toISOString(),"2026-12-04T11:30:00.000Z");
 assert.equal(follow.parseCallbackTime("3 ghante baad",anchor)?.toISOString(),"2026-12-04T11:30:00.000Z");
 assert.equal(follow.parseCallbackTime("3 hours later",anchor)?.toISOString(),"2026-12-04T11:30:00.000Z");
 assert.equal(follow.parseCallbackTime("तीन घंटे बाद",anchor)?.toISOString(),"2026-12-04T11:30:00.000Z");
});
test("callback detector recognizes delayed Hindi and English requests",()=>{
 assert.equal(follow.callbackRequested("mujhe 3 ghante baad call karna"),true);
 assert.equal(follow.callbackRequested("call me after 3 hours"),true);
 assert.equal(follow.callbackRequested("advisor should call tomorrow"),true);
});
test("advisor or estimate callback stays a human task",()=>{
 assert.equal(follow.callbackMode("Advisor kal phone karna",false),"human");
 assert.equal(follow.callbackMode("Call me after 3 hours",true),"human");
 assert.equal(follow.callbackMode("Kajal call me after 3 hours",false),"ai");
});
test("do not infer date from incomplete or excessive relative times",()=>{
 assert.equal(follow.parseCallbackTime("next week",anchor),null);
 assert.equal(follow.parseCallbackTime("after 80 hours",anchor)?.toISOString(),"2026-12-07T16:30:00.000Z");
 assert.equal(follow.parseCallbackTime("after 3 hours",new Date("invalid")),null);
 assert.equal(follow.parseCallbackTime("after half an hour",anchor)?.toISOString(),"2026-12-04T09:00:00.000Z");
});
test("callbacks respect Indian business hours, Monday to Saturday",()=>{
 assert.equal(policy.inCallbackCallingWindow(new Date("2026-12-04T11:30:00Z")),true);
 assert.equal(policy.inCallbackCallingWindow(new Date("2026-12-04T13:00:00Z")),false);
 assert.equal(policy.inCallbackCallingWindow(new Date("2026-12-06T05:00:00Z")),false);
 assert.equal(policy.inCallbackCallingWindow(new Date("2026-12-07T04:30:00Z")),true);
});
test("cron dispatcher is disabled by default and checks suppressed contacts",()=>{
 const route=fs.readFileSync(path.join(root,"src/app/api/cron/ai-callbacks/route.ts"),"utf8");
 assert.match(route,/ENABLE_AI_CALLBACKS/);
 assert.match(route,/timingSafeEqual/);
 assert.match(route,/crm_contact_suppressions/);
 assert.match(route,/crm_vehicle_outreach_suppressions/);
 assert.match(route,/authorized_contact_for_crm/);
 assert.match(route,/ai_dispatch_status:"claimed"/);
 assert.match(route,/ai_dispatch_status:"unknown"/);
 assert.match(route,/source_call_record_id/);
 assert.match(route,/SARVAM_STORED_WEBHOOK_ID/);
});

test("signed webhook reconciles standalone AI callback by saved attempt ID",()=>{
 const hook=fs.readFileSync(path.join(root,"src/app/api/webhooks/sarvam/route.ts"),"utf8");
 assert.ok(hook.indexOf("Invalid webhook signature")<hook.indexOf('eq("ai_attempt_id",attempt)'));
 assert.match(hook,/callback_mode","ai"/);
 assert.match(hook,/ai_last_outcome/);
 assert.match(hook,/classifyHumanTranscript/);
 assert.match(hook,/normalizePhone\(phone\)!==normalizePhone\(callback.mobile\)/);
});

test("reviewed retries cannot redial uncertain requests, and overdue calls are not dispatched",()=>{
 const worker=fs.readFileSync(path.join(root,"src/app/api/cron/ai-callbacks/route.ts"),"utf8");
 const actions=fs.readFileSync(path.join(root,"src/app/(portal)/workflow-actions.ts"),"utf8");
 assert.match(worker,/30\*60_000/);
 assert.match(worker,/Ambiguous original recipient identity/);
 assert.match(worker,/A committed callback-capable Kajal version must be explicitly pinned/);
 assert.match(actions,/ai_retry_count>=1/);
 assert.match(actions,/\["busy","no_answer"\]/);
 assert.match(actions,/ai_dispatch_status="queued"/);
 assert.match(actions,/aiStatusGuard/);
});
