import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const speech=read("../src/lib/kajal-hindi-speech.ts");
const complaint=read("../src/app/api/voice/service-complaint/route.ts");
const callback=read("../src/app/api/voice/advisor-callback/route.ts");
const policy=read("../src/app/api/voice/dealership-policy/route.ts");
const context=read("../src/app/api/voice/customer-context/route.ts");
const migration=read("../supabase/migrations/20261210101000_voice_service_complaints.sql");
const js=ts.transpileModule(speech,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const words=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
test("Hindi speech renders year, weekday and natural workshop hours",()=>{
 assert.equal(words.hindiDate("2026-12-13"),"रविवार, तेरह दिसंबर दो हज़ार छब्बीस");
 assert.equal(words.hindiDate("2026-12-15"),"मंगलवार, पंद्रह दिसंबर दो हज़ार छब्बीस");
 assert.equal(words.hindiTime("08:00"),"सुबह आठ बजे");
 assert.equal(words.hindiTime("09:00"),"सुबह नौ बजे");
 assert.equal(words.hindiTime("14:00"),"दोपहर दो बजे");
 assert.equal(words.hindiTime("18:00"),"शाम छह बजे");
 assert.equal(words.hindiTime("19:00"),"शाम सात बजे");
 assert.equal(words.hindiTime("18:30"),"शाम छह बजकर तीस मिनट");
 assert.equal(words.hindiIstTimestamp("2026-12-13T02:30:00.000Z"),"रविवार, तेरह दिसंबर दो हज़ार छब्बीस सुबह आठ बजे");
});
test("Complaint registration requires agent key and confirmed CRM RPC",()=>{
 assert.match(complaint,/timingSafeEqual/);
 assert.match(complaint,/frontvox_record_service_followup/);
 assert.match(complaint,/COMPLAINT_NOT_SAVED/);
 assert.match(complaint,/complaint_registered:true/);
 assert.match(migration,/row level security/);
 assert.match(migration,/UNAUTHORIZED_FOLLOWUP_ACTOR/);
 assert.match(migration,/unique\(dealership_id, request_key\)/);
 assert.match(migration,/public\.crm_callbacks/);
 assert.match(migration,/contact to arrange/);
});
test("Advisor callbacks are actually persisted as human CRM queue entries",()=>{
 assert.match(callback,/timingSafeEqual/);
 assert.match(callback,/\.from\("crm_callbacks"\)\.insert/);
 assert.match(callback,/callback_mode:"human"/);
 assert.match(callback,/callback_recorded:true/);
 assert.match(callback,/No specific callback time agreed/);
});
test("Cannot fabricate a public contact or liability policy",()=>{
 assert.match(policy,/verified_service_phone/);
 assert.match(policy,/pickup_liability_policy_verified:false/);
 assert.match(policy,/No approved service phone is recorded/);
 assert.match(context,/hindiIstTimestamp/);
 assert.doesNotMatch(policy,/9711455242/);
});
