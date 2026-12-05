import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const worker=readFileSync("src/app/api/cron/ai-callbacks/route.ts","utf8");
const originalTest=readFileSync("src/app/api/sarvam/test-call/route.ts","utf8");

test("instant outbound uses Sarvam documented user_config with phone number only",()=>{
 assert.match(worker,/user_config:\{user_phone_number:number\}/);
 assert.doesNotMatch(worker,/user_config:\{[^\n]*app_variables/);
 assert.match(originalTest,/user_config:\{user_phone_number:number\}/);
 assert.match(worker,/webhook_config:\{webhook_id:process\.env\.SARVAM_STORED_WEBHOOK_ID\}/);
});
test("return-call mode fails closed unless pinned callback-only agent defaults and exact tenant configured",()=>{
 assert.match(worker,/AI_CALLBACK_CONTEXT_MODE!=="generic_v77"/);
 assert.match(worker,/AI_CALLBACK_ALLOWED_DEALERSHIP_ID/);
 assert.match(worker,/job\.dealership_id!==allowedDealership\)continue/);
 assert.match(worker,/callbackVersion<77/);
 assert.match(worker,/ENABLE_AI_CALLBACKS!=="true"/);
});
test("the full original campaign context is validated before making any generic callback",()=>{
 for(const v of ["authorized_contact_for_crm","source_call_record_id","Ambiguous original recipient identity","crm_contact_suppressions","crm_vehicle_outreach_suppressions","ai_dispatch_status:\"claimed\"","callback_mode:\"ai\""]){
  assert.ok(worker.includes(v),v);
 }
});
