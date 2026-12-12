import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const prior=readFileSync("supabase/migrations/20261205_campaign_review_retry_limits.sql","utf8");
const fix=readFileSync("supabase/migrations/20261212183000_campaign_schedule_3_retries_5_minutes.sql","utf8");
const body=(sql)=>sql.slice(sql.indexOf("CREATE OR REPLACE FUNCTION"));

test("schedule RPC migration allows exactly 3 retries at 5-minute intervals",()=>{
 assert.match(fix,/v_retries NOT BETWEEN 0 AND 3/);
 assert.match(fix,/v_interval NOT IN \(5,30,60,120\)/);
 assert.doesNotMatch(fix,/v_retries NOT BETWEEN 0 AND 2/);
 assert.match(fix,/private_review_schedule\.save_schedule/);
});

test("schedule migration alters only the retry limits, preserving all authorization and launch controls",()=>{
 const reverted=body(fix)
  .replace("v_interval NOT IN (5,30,60,120)","v_interval NOT IN (30,60,120)")
  .replace("v_retries NOT BETWEEN 0 AND 3","v_retries NOT BETWEEN 0 AND 2");
 assert.equal(reverted,body(prior));
 assert.match(fix,/auth\.uid\(\)/);
 assert.match(fix,/voice_campaign_launches/);
 assert.match(fix,/interval '30 days'/);
 assert.match(fix,/Schedule is locked/);
});

test("existing web editor and provider policy both accept the same three-by-five retry values",()=>{
 const review=readFileSync("src/app/(portal)/campaigns/campaign-review.tsx","utf8");
 const retry=readFileSync("src/lib/sarvam/campaign-retry-policy.ts","utf8");
 assert.match(review,/\[0,1,2,3\]\.includes\(draft\.max_retries\)/);
 assert.match(review,/\[5,30,60,120\]\.includes\(draft\.retry_interval_minutes\)/);
 assert.match(retry,/RETRY_COUNTS=\[0,1,2,3\]/);
 assert.match(retry,/RETRY_INTERVALS=\[5,30,60,120\]/);
});

test("early source follow-up dates can be overridden only for an explicitly approved KIA campaign",()=>{
 const source=readFileSync("src/app/api/sarvam/launch/route.ts","utf8");
 assert.match(source,/allow_early_kia_outreach\?:boolean/);
 assert.match(source,/version>=108&&setup\.allow_early_kia_outreach!==true/);
 assert.match(source,/blocked_recipient_rows:earlyKiaRows\.slice\(0,30\)/);
 assert.match(source,/privacyIssues\.length/);
 assert.match(source,/confirmedLaunch!==true/);
 assert.match(source,/frontvox_reserve_direct_launch/);
});
