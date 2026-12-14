import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("human callbacks save a separate verified preferred time",()=>{
 const api=file("src/app/api/voice/advisor-callback/route.ts");
 const migration=file("supabase/migrations/20261212132000_voice_callback_preferred_time.sql");
 assert.match(migration,/add column if not exists preferred_callback_at timestamptz/);
 assert.match(api,/preferred_callback_at:at/);
 assert.match(api,/\.is\("preferred_callback_at",null\)/);
 assert.match(api,/delivery_guaranteed:false/);
 assert.match(api,/CALLBACK_TIME_CONFLICT|CALLBACK_TIME_NOT_SAVED/);
});
test("existing manager request reuses a complaint-linked human task",()=>{
 const api=file("src/app/api/voice/advisor-callback/route.ts");
 const helper=file("src/lib/callback-integrity.ts");
 assert.match(api,/matchingCallbackTask\(x\.notes,prefix,canonicalReason,canonicalReference\)/);
 assert.match(api,/CALLBACK_CASE_NOT_VERIFIED/);
 assert.match(api,/\.eq\("callback_mode","human"\)/);
 assert.match(helper,/saved\.startsWith\("Complaint "\+reference\+":"\)/);
 assert.match(api,/duplicate_request:true/);
});
test("website distinguishes missing preference from requested-at timestamp",()=>{
 const helper=file("src/lib/callback-integrity.ts");
 const loader=file("src/app/(portal)/callbacks/page-data.ts");
 const ui=file("src/app/(portal)/workflow-manager.tsx");
 assert.match(helper,/customerPreferredCallbackAt/);
 assert.match(loader,/next_callback:customerPreferredCallbackAt\(cb\)/);
 assert.match(ui,/Time to be agreed/);
 assert.doesNotMatch(loader,/next_callback:cb\.requested_at/);
});
test("a date-only callback does not display requested_at as an agreed calling time",()=>{
 const source=file("src/lib/callback-integrity.ts");
 assert.match(source,/customer_followup_date\?:string\|null/);
 assert.match(source,/if\(record\.customer_followup_date\)return null/);
 assert.match(source,/if\(record\.preferred_callback_at\)return record\.preferred_callback_at/);
});
test("verified campaign callback extraction does not imply success",()=>{
 const actions=file("src/lib/sarvam/call-actions.ts");
 const scheduler=file("src/app/api/cron/ai-callbacks/route.ts");
 assert.match(actions,/preferred_callback_at:callbackAt\?\.toISOString\(\)\?\?null/);
 assert.match(actions,/customer_followup_date:callbackDate/);
 assert.match(actions,/source_call_record_id:call\.id/);
 assert.match(scheduler,/AI_CALLBACK_ALLOWED_NUMBERS/);
 assert.match(scheduler,/ENABLE_AI_CALLBACKS/);
 assert.match(scheduler,/AI_CALLBACK_AGENT_VERSION/);
});
test("complaint correction is scoped to exact dealership mobile vehicle and reference",()=>{
 const api=file("src/app/api/voice/service-complaint/route.ts");
 assert.match(api,/export async function PATCH/);
 assert.match(api,/\.eq\("dealership_id",dealer\)\.eq\("mobile",mobile\)/);
 assert.match(api,/\.eq\("vehicle_registration_number",vehicle\)\.eq\(\/\^C\[0-9\]\{5\}\$\/\.test\(reference\)\?"short_reference":"reference",reference\)/);
 assert.match(api,/statement_hash:hash/);
 assert.match(api,/callback_created:false/);
});
test("complaint-first route retains verified booking context",()=>{
 const api=file("src/app/api/voice/customer-context/route.ts");
 const routing=file("src/lib/voice-crm-routing.ts");
 assert.match(api,/confirmedBooking=exact\.find\(a=>a\.status==="confirmed"\)/);
 assert.match(api,/The complaint does not cancel this booking/);
 assert.match(routing,/A complaint may coexist with an existing CONFIRMED booking/);
});
test("QA playground remains IT-only and distinct from campaign call ingestion",()=>{
 const qa=file("src/app/api/reports/qa-playground/route.ts");
 const ui=file("src/app/(portal)/reports/test-call-reports.tsx");
 assert.match(qa,/requireItSuperUser\(\)/);
 assert.match(qa,/x\.is_debug_call===1/);
 assert.match(qa,/NO_CAMPAIGN_ID/);
 assert.doesNotMatch(qa,/\.insert\(/);
 assert.match(ui,/<QAPlaygroundCalls\/>/);
});
test("Kajal v107 plan preserves v106 and rejects invented callback promises",()=>{
 const guide=file("docs/kajal-v107-callback-integrity.md");
 assert.match(guide,/Do not edit the working Kajal v106 draft/);
 assert.match(guide,/NEVER say.*दस मिनट बाद कॉल/);
 assert.match(guide,/frontier_request_advisor_callback/);
});
