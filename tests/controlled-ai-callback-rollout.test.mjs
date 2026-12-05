import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const worker=readFileSync("src/app/api/cron/ai-callbacks/route.ts","utf8");

test("automatic callback rollout requires explicit environment enablement",()=>{
 assert.match(worker,/ENABLE_AI_CALLBACKS/);
 assert.match(worker,/AI_CALLBACK_AGENT_VERSION/);
 assert.match(worker,/callbackVersion!==77/);
 assert.match(worker,/ENABLE_LIVE_CALLS|callingEnabled\("campaign"\)/);
 assert.match(worker,/AI_CALLBACK_ALLOWED_NUMBERS/);
 assert.match(worker,/AI_CALLBACK_ACTIVATED_AT/);
 assert.match(worker,/AI_CALLBACK_ALLOWED_DEALERSHIP_ID/);
 assert.match(worker,/AI_CALLBACK_CONTEXT_MODE/);
});
test("no blanket production callback activation or empty allowlist",()=>{
 assert.match(worker,/!uniqueAllowed.length\|\|uniqueAllowed.length>5/);
 assert.match(worker,/!uniqueAllowed.includes\(eligiblePhone\)\)continue/);
 assert.match(worker,/uniqueAllowed.includes\(number\)/);
 assert.match(worker,/uniqueAllowed.includes\(normalizePhone\(job.mobile\)\?\?""\)/);
});
test("old callbacks are never replayed after rollout begins",()=>{
 assert.match(worker,/gte\("created_at",activationDate.toISOString\(\)\)/);
 assert.match(worker,/gte\("requested_at",new Date\(now.getTime\(\)-30\*60_000\).toISOString\(\)\)/);
 assert.match(worker,/new Date\(job.created_at\).getTime\(\)<activationDate.getTime\(\)/);
});
test("do not send overlapping calls or bypass original authorization",()=>{
 assert.match(worker,/Another callback attempt is already unresolved/);
 assert.match(worker,/\.in\("ai_dispatch_status",\["claimed","submitted","unknown"\]\)/);
 assert.match(worker,/crm_contact_suppressions/);
 assert.match(worker,/crm_vehicle_outreach_suppressions/);
 assert.match(worker,/authorized_contact_for_crm/);
 assert.match(worker,/source_call_record_id/);
 assert.match(worker,/sarvamPost\(sarvamPath\("outbounds"\)/);
});
test("callback trace remains signed and CRM log reconciliation is idempotent",()=>{
 const hook=readFileSync("src/app/api/webhooks/sarvam/route.ts","utf8");
 assert.match(hook,/Invalid webhook signature/);
 assert.match(hook,/from\("voice_call_records"\)\.upsert\(callRecord/);
 assert.match(hook,/onConflict:"dealership_id,sarvam_attempt_id"/);
 assert.match(hook,/ai_last_outcome/);
});
