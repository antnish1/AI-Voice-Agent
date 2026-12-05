import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const source=readFileSync("src/lib/sarvam/verified-spoken-dates.ts","utf8");
const transpiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const speech={};
Function("exports",transpiled)(speech);
test("the verified actual 2026 service dates are spoken as 2026, never 2016",()=>{
 const actual=speech.addVerifiedSpeechDates({last_service_date:"2026-06-10",service_schedule_verified:"TRUE",next_service_due_date:"2026-12-10",time_due_verified:"TRUE"});
 assert.equal(actual.last_service_date_spoken,"10 जून दो हज़ार छब्बीस");
 assert.equal(actual.next_service_due_date_spoken,"10 दिसंबर दो हज़ार छब्बीस");
 assert.doesNotMatch(actual.last_service_date_spoken,/सोलह/);
 assert.doesNotMatch(actual.next_service_due_date_spoken,/सोलह/);
});
test("populated dates need no verification flags; impossible and unsupported dates remain blocked",()=>{
 assert.equal(speech.verifiedSpokenDate("2026-06-10"),"10 जून दो हज़ार छब्बीस");
 assert.equal(speech.verifiedSpokenDate("2026-02-30",true),"");
 assert.equal(speech.verifiedSpokenDate("2020-02-29",true),"29 फ़रवरी दो हज़ार बीस");
 assert.equal(speech.verifiedSpokenDate("2049-01-01",true),"");
 assert.equal(speech.verifiedSpokenDate("",true),"");
});
test("no staged source date can be inferred from appointment option dates",()=>{
 const vars=speech.addVerifiedSpeechDates({last_service_date:"",service_schedule_verified:"FALSE",next_service_due_date:"",time_due_verified:"FALSE",call_plus_3_date:"2026-12-08"});
 assert.equal(vars.last_service_date_spoken,"");
 assert.equal(vars.next_service_due_date_spoken,"");
});
test("CRM launch snapshots contain the canonical derived spoken dates",()=>{
 const code=readFileSync("src/app/api/sarvam/launch/route.ts","utf8");
 assert.match(code,/version>=76\?addVerifiedSpeechDates\(variables\):variables/);
 assert.ok(code.indexOf("addVerifiedSpeechDates(variables)")<code.indexOf("recipientPayloadHash=sha256"));
 assert.match(code,/agentCohortSchemas\[agent\]\?\.\[version\]/);
 const schema=readFileSync("src/lib/sarvam/agent-cohort-schemas.ts","utf8");
 assert.match(schema,/for\(const version of \[76,77,78,79,80,81,82,83,84\]\)/);
 assert.match(schema,/last_service_date_spoken/);
 assert.match(schema,/next_service_due_date_spoken/);
});
test("callback worker stays disabled until a pinned V77 generic callback-only agent and tenant are configured",()=>{
 const worker=readFileSync("src/app/api/cron/ai-callbacks/route.ts","utf8");
 assert.match(worker,/ENABLE_AI_CALLBACKS/);
 assert.match(worker,/AI_CALLBACK_AGENT_VERSION/);
 assert.match(worker,/callbackVersion!==77/);
 assert.match(worker,/AI_CALLBACK_CONTEXT_MODE/);
 assert.match(worker,/AI_CALLBACK_ALLOWED_DEALERSHIP_ID/);
 assert.match(worker,/app_version:callbackVersion/);
 assert.match(worker,/user_config:\{user_phone_number:number\}/);
 assert.doesNotMatch(worker,/user_config:\{user_phone_number:number,app_variables/);
 assert.match(worker,/crm_vehicle_outreach_suppressions/);
 assert.match(worker,/crm_contact_suppressions/);
 assert.match(worker,/Ambiguous original recipient identity/);
 assert.match(worker,/ai_dispatch_status:"unknown"/);
 assert.match(worker,/SARVAM_STORED_WEBHOOK_ID/);
});
test("signed standalone return-call webhook saves call log before marking callback completed",()=>{
 const hook=readFileSync("src/app/api/webhooks/sarvam/route.ts","utf8");
 assert.ok(hook.indexOf("Invalid webhook signature")<hook.indexOf('eq("ai_attempt_id",attempt)'));
 assert.match(hook,/from\("voice_call_records"\)\.upsert\(callRecord/);
 assert.ok(hook.indexOf("upsert(callRecord")<hook.indexOf('const saved=await admin.from("crm_callbacks").update(update)'));
 assert.match(hook,/eq\("ai_attempt_id",attempt\)/);
});

test("June 1 / November 30 remain speakable when schedule and time flags are FALSE",()=>{
 const values=speech.addVerifiedSpeechDates({last_service_date:"2026-06-01",next_service_due_date:"2026-11-30",service_schedule_verified:"FALSE",time_due_verified:"FALSE"});
 assert.equal(values.last_service_date_spoken,"1 जून दो हज़ार छब्बीस");
 assert.equal(values.next_service_due_date_spoken,"30 नवंबर दो हज़ार छब्बीस");
 assert.equal(values.service_schedule_verified,"FALSE");
 assert.equal(values.time_due_verified,"FALSE");
});
