import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(path,"utf8");
test("normal campaign launches fail closed on committed callback-only Kajal V77",()=>{
 const launch=read("src/app/api/sarvam/launch/route.ts");
 const actions=read("src/app/(portal)/campaigns/actions.ts");
 assert.match(launch,/agent==="Conversatio-95f7d6e8-61a2"&&version===77/);
 assert.match(actions,/agentId==="Conversatio-95f7d6e8-61a2"&&version===77/);
 assert.match(launch,/Kajal V77 is callback-only/);
 assert.match(actions,/Kajal V77 is callback-only/);
});
test("standalone callback worker is pinned to V77 exactly with recipient and dealership allowlists",()=>{
 const worker=read("src/app/api/cron/ai-callbacks/route.ts");
 assert.match(worker,/callbackVersion!==77/);
 assert.match(worker,/AI_CALLBACK_ALLOWED_NUMBERS/);
 assert.match(worker,/AI_CALLBACK_ALLOWED_DEALERSHIP_ID/);
 assert.match(worker,/AI_CALLBACK_ACTIVATED_AT/);
});
test("future voice bookings distinguish reserved slots from staff workshop confirmation",()=>{
 const api=read("src/app/api/voice/appointments/route.ts");
 const sql=read("supabase/migrations/20261205_voice_booking_workshop_confirmation_requires_staff.sql");
 assert.match(sql,/\(p_source='staff_console'\)/);
 assert.match(sql,/workshop_confirmed/);
 assert.match(api,/select\("workshop_confirmed"\)/);
 assert.match(api,/workshop_confirmed:workshopConfirmed/);
 assert.match(api,/Workshop verification is still pending/);
 assert.match(api,/EXPLICIT_APPROVAL_REQUIRED/);
 assert.match(api,/COMPLETE_PICKUP_ADDRESS_REQUIRED/);
});
test("signed call webhook retains verified callback followthrough",()=>{
 const hook=read("src/app/api/webhooks/sarvam/route.ts");
 assert.match(hook,/processVerifiedCallActions\(admin,verifiedCall\)/);
 assert.match(hook,/Invalid webhook signature/);
 assert.match(hook,/onConflict:"dealership_id,sarvam_attempt_id"/);
});
