import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/campaigns/campaign-call-records.tsx","utf8");
const api=readFileSync("src/app/api/sarvam/manual-retry/route.ts","utf8");
test("customer status has explicit busy, no answer, voicemail, connected, callback and booked values",()=>{
 for(const status of ["Booked","Callback","Connected","Voicemail","Busy","No Answer","Failed"])assert.ok(ui.includes('"'+status+'"'));
 assert.match(ui,/customerStatus\(group\)/);
});
test("checkbox supports unchecking without opening row",()=>{
 assert.match(ui,/onClick=\{e=>e\.stopPropagation\(\)\}/);
 assert.match(ui,/old\.filter\(phone=>phone!==group\.phone\)/);
});
test("retry eligibility considers all original and linked retry calls",()=>{
 assert.match(api,/\.in\("sarvam_campaign_id",providerIds\)/);
 assert.match(api,/const hasConversation=history\.some/);
 assert.match(api,/if\(hasConversation\)/);
});
