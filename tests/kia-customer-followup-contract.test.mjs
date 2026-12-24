import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=(name)=>readFileSync(new URL("../"+name,import.meta.url),"utf8");

test("KIA follow-up requires shared agent auth and tenant-specific configured identity",()=>{
 const code=source("src/app/api/voice/kia-followup/route.ts");
 assert.match(code,/VOICE_BOOKING_AGENT_KEY/);
 assert.match(code,/timingSafeEqual/);
 assert.match(code,/VOICE_KIA_FOLLOWUP_DEALERSHIP_ID/);
 assert.match(code,/VOICE_KIA_FOLLOWUP_ACTOR_ID/);
 assert.match(code,/(?:\/kia\/i|\/kia\/i\.test)/);
 assert.doesNotMatch(code,/VOICE_BOOKING_DEALERSHIP_ID|VOICE_BOOKING_ACTOR_ID/);
 assert.match(code,/KIA_TENANT_NOT_VERIFIED/);
});
test("KIA customer must have explicitly opted in, not be suppressed and have approved follow-up date",()=>{
 const code=source("src/app/api/voice/kia-followup/route.ts");
 assert.match(code,/CUSTOMER_FOLLOWUP_CONSENT_REQUIRED/);
 assert.match(code,/KIA_CUSTOMER_CONSENT_NOT_VERIFIED/);
 assert.match(code,/crm_contact_suppressions/);
 assert.match(code,/do_not_call/);
 assert.match(code,/validFutureIstDate/);
 assert.match(code,/CUSTOMER_DO_NOT_CALL/);
 assert.match(code,/followup_date/);
 assert.match(code,/customer_approval_statement/);
 assert.match(code,/customer_approved!==true/);
 assert.match(code,/INVALID_CUSTOMER_FOLLOWUP_TIME/);
});
test("KIA follow-up writes a real CRM callback with an id, but never promises an automated AI call",()=>{
 const code=source("src/app/api/voice/kia-followup/route.ts");
 assert.match(code,/db\.from\("crm_callbacks"\)\.insert/);
 assert.match(code,/followup_recorded:true,followup_id:inserted\.data\.id/);
 assert.match(code,/status:"pending"/);
 assert.match(code,/callback_mode:"human"/);
 assert.match(code,/ai_dispatch_status:"none"/);
 assert.match(code,/automated_call_scheduled:false/);
 assert.match(code,/preferred_callback_at:at/);
 assert.match(code,/customer_followup_date:date/);
 assert.match(code,/requested_at:new Date\(\)\.toISOString\(\)/);
 assert.match(code,/EXISTING_FOLLOWUP_DATE_REQUIRES_STAFF_REVIEW/);
});
test("date-only follow-ups and idempotency are persisted and shown correctly",()=>{
 const sql=source("supabase/migrations/20261212170000_kia_customer_followup_date_and_dedupe.sql");
 assert.match(sql,/add column if not exists customer_followup_date date/);
 assert.match(sql,/add column if not exists customer_followup_request_key text/);
 assert.match(sql,/create unique index if not exists crm_callbacks_customer_followup_request_key_uq/);
 const code=source("src/app/api/voice/kia-followup/route.ts");
 assert.match(code,/createHash\("sha256"\)/);
 assert.match(code,/customer_followup_request_key:requestKey/);
 const ui=source("src/app/(portal)/workflow-manager.tsx");
 const data=source("src/app/(portal)/callbacks/page-data.ts");
 assert.match(ui,/next_callback_date/);
 assert.match(ui,/time not agreed/);
 assert.match(data,/cb\.customer_followup_date/);
});
test("KIA source follow-up dates are validated input but not an SMR launch restriction",()=>{
 const template=source("src/lib/sarvam/recipient-template.ts");
 const integrity=source("src/lib/sarvam/cohort-integrity.ts");
 const launch=source("src/app/api/sarvam/launch/route.ts");
 assert.match(template,/customer_followup_target_date/);
 assert.match(integrity,/KIA verified service reminder schedule flag must be TRUE/);
 assert.match(integrity,/customer_followup_target_date must be an actual YYYY-MM-DD date/);
 assert.doesNotMatch(launch,/earlyKiaRows/);
 assert.match(launch,/hasCallingWindow\(start,end,schedule\.days/);
 assert.match(launch,/privacyIssues\.length/);
});

test("campaign-certified imported KIA customers can use the verified tool without a second consent-status update",()=>{
 const code=source("src/app/api/voice/kia-followup/route.ts");
 assert.match(code,/customer_import_rows/);
 assert.match(code,/source_data\?\.entry_type==="Campaign"/);
 assert.match(code,/customer_import_batches/);
 assert.match(code,/campaigns"\)\.select\("id"\)/);
 assert.match(code,/\.eq\("status","APPROVED"\)/);
 assert.match(code,/voice_campaign_input_snapshots/);
 assert.match(code,/consent_status\)\.toLowerCase\(\)!=="unverified"/);
 assert.match(code,/suppressionLookup\.data\?\.length/);
 assert.match(code,/matching\[0\]\.do_not_call/);
});
test("KIA future date validation uses locale-independent Asia/Kolkata formatToParts",()=>{
 const code=source("src/app/api/voice/kia-followup/route.ts");
 assert.match(code,/const local=part\("year"\)\+"-"\+part\("month"\)\+"-"\+part\("day"\)/);
 assert.doesNotMatch(code,/\.format\(new Date\(\)\)/);
});


test("SMR uses configured dealership phone and campaign schedule authorization",()=>{
 const code=source("src/lib/sarvam/service-recipients.ts");
 const route=source("src/app/api/sarvam/recipients/route.ts");
 assert.match(route,/select\("name,contact,mobile"\)/);
 assert.match(route,/dealer\.contact\|\|dealer\.mobile\|\|""/);
 assert.match(code,/const officialPhone=normalizePhone\(dealershipPhone\)/);
 assert.match(code,/fields\.service_schedule_verified="TRUE"/);
 assert.match(code,/fields\.dealership_official_phone=officialPhone\?\?""/);
 assert.match(code,/if\(allowed&&dealershipPhone&&\(!officialPhone\|\|officialPhone===number\)\)/);
 assert.match(code,/fields\.dealership_official_phone=officialPhone\?\?""/);
});
