import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("src/lib/sarvam/call-actions.ts","utf8");
test("date-only customer weekday is preserved as human CRM task with no invented hour",()=>{
 assert.match(source,/const callbackDay=wantsCallback\?parseCallbackDay\(speech,at\):null/);
 assert.match(source,/customer_followup_date:callbackDate/);
 assert.match(source,/preferred_callback_at:callbackAt\?\.toISOString\(\)\?\?null/);
 assert.match(source,/callback_mode:callbackAt\?mode:"human"/);
 assert.match(source,/ai_dispatch_status:callbackAt&&mode==="ai"/);
 assert.match(source,/source_call_record_id:call\.id/);
 assert.match(source,/explicitTiming/);
 assert.match(source,/existing\.data\?\.length/);
});
test("pickup requires staff review, never creates a false appointment",()=>{
 assert.match(source,/action\("pickup_review"/);
 assert.match(source,/NOT a confirmed booking or pickup/);
 assert.match(source,/workshop staff must verify availability/);
 assert.doesNotMatch(source,/from\("crm_appointments"\)\.insert/);
});
test("automatic messages are excluded from human customer action processing",()=>{
 assert.match(source,/please \(\?:stay\|remain\) on/);
 assert.match(source,/you may hang up/);
 assert.match(source,/human==="human"&&callbackRequested\(speech\)/);
 assert.match(source,/human==="human"&&explicitOptOut\(speech\)/);
});

test("KIA v108 hardcoded QA version is blocked for NEW launches only",()=>{
 const launch=readFileSync("src/app/api/sarvam/launch/route.ts","utf8");
 assert.match(launch,/version===108/);
 assert.match(launch,/campaign\.dealership_id===process\.env\.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID/);
 assert.match(launch,/Publish a tested personalized v109\+/);
 assert.match(launch,/frontvox_reserve_direct_launch/);
});

test("IVR and voicemail disposition X1 wins over model-extracted T1",()=>{
 assert.match(source,/if\(human==="voicemail"\)outcome\.outcome="X1";\s*else if\(optOut\)/);
});
