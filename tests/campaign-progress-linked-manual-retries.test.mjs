import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("src/app/(portal)/campaigns/[id]/progress/page-data.ts","utf8");
test("progress loads retry provider IDs scoped to the original campaign and dealership",()=>{
 assert.match(source,/from\("voice_campaign_manual_retry_requests"\)/);
 assert.match(source,/retryReader=createClient\(retryUrl,retryKey/);
 assert.match(source,/retryReader\.from\("voice_campaign_manual_retry_requests"\)/);
 assert.match(source,/\.eq\("campaign_id",id\)\.eq\("dealership_id",dealer\)/);
 assert.match(source,/\.in\("sarvam_campaign_id",providerCampaignIds\)/);
});
test("progress treats confirmed retry booking references as appointments",()=>{
 assert.match(source,/from\("crm_appointments"\)/);
 assert.match(source,/call.appointment=appointments.some/);
 assert.match(source,/normalizePhone\(a.mobile\)===normalizePhone\(call.phone\)/);
});
test("retry attempts remain individually visible",()=>{
 assert.match(source,/campaignCalls\.push\(/);
 assert.match(source,/group\[i\]\.attemptNumber=i\+1/);
});
