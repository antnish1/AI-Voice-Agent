import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const text=path=>readFileSync(path,"utf8");
const output=ts.transpileModule(text("src/lib/sarvam/campaign-retry-policy.ts"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const api={};Function("exports",output)(api);
test("safe default is absolutely no provider retries",()=>{
 const p=api.campaignRetryPolicy({max_retries:0,retry_interval_minutes:60});
 const config=api.sarvamRetryConfig(p);
 assert.equal(config.max_retries,0);assert.deepEqual(config.retry_interval_minutes,[]);
 assert.equal(config.retry_on.internal_error.enabled,false);
 assert.equal(config.retry_on.provider_error.enabled,false);
 assert.equal(config.retry_on.busy.enabled,false);
 assert.equal(config.retry_on.no_answer.enabled,false);
});
test("one, two or three retries use Sarvam native definitive busy, no-answer and failed outcomes",()=>{
 for(const n of [1,2,3]){
  const r=api.sarvamRetryConfig({max_retries:n,retry_interval_minutes:60});
  assert.equal(r.max_retries,n);
  assert.deepEqual(Array.from(r.retry_interval_minutes),Array(n).fill(60));
  assert.equal(r.retry_on.busy.enabled,true);
  assert.equal(r.retry_on.no_answer.enabled,true);
  assert.equal(r.retry_on.failed.enabled,true);
  assert.equal(r.retry_on.short_duration,undefined);
  assert.equal(r.retry_on.provider_error.enabled,false);
  assert.equal(r.retry_on.internal_error.enabled,false);
 }
});
test("three retries every five minutes only redial definitive connectivity failures",()=>{
 const p=api.campaignRetryPolicy({max_retries:3,retry_interval_minutes:5});
 const r=api.sarvamRetryConfig(p);
 assert.deepEqual(r.retry_interval_minutes,[5,5,5]);
 assert.deepEqual([r.retry_on.busy.enabled,r.retry_on.no_answer.enabled,r.retry_on.failed.enabled],[true,true,true]);
 assert.equal(r.retry_on.provider_error.enabled,false);
 assert.equal(r.retry_on.internal_error.enabled,false);
 assert.equal(r.retry_on.short_duration,undefined);
});
test("reject all unsupported or unsafe retry settings",()=>{
 for(const p of [{max_retries:4,retry_interval_minutes:60},{max_retries:-1,retry_interval_minutes:60},{max_retries:1,retry_interval_minutes:1},{max_retries:1,retry_interval_minutes:4},{max_retries:"bad",retry_interval_minutes:60},null])assert.throws(()=>api.campaignRetryPolicy(p));
});
test("new wizard forwards verified operator choices into authenticated backend and DB draft",()=>{
 const wizard=text("src/app/(portal)/campaigns/wizard.tsx");
 const endpoint=text("src/app/api/sarvam/recipients/route.ts");
 const draft=text("src/lib/sarvam/create-validated-campaign.ts");
 assert.match(wizard,/form.set\("maxRetries",String\(retryCount\)\)/);
 assert.match(wizard,/form.set\("retryIntervalMinutes",String\(retryMinutes\)\)/);
 assert.match(wizard,/Off — no retry/);
 assert.match(endpoint,/campaignRetryPolicy\(\{max_retries:Number\(form.get\("maxRetries"\)\?\?0\)/);
 assert.match(draft,/max_retries:approvedRetry.max_retries/);
 assert.match(draft,/retry_interval_minutes:approvedRetry.retry_interval_minutes/);
});
test("approved campaign launch sends configured retries to Sarvam and snapshots policy in immutable launch hash",()=>{
 const launch=text("src/app/api/sarvam/launch/route.ts");
 assert.match(launch,/retry_config:retryConfig/);
 assert.match(launch,/sarvamRetryConfig\(campaignRetryPolicy\(/);
 assert.match(launch,/sha256\(JSON.stringify\(\{launchBody,recipientPayloadHash\}\)\)/);
 assert.match(launch,/frontvox_reserve_direct_launch/);
 assert.doesNotMatch(launch,/retry_config:\{max_retries:0,retry_interval_minutes:\[\]\}/);
});
test("review preserves retry settings and campaign progress retains every attempt in the same campaign",()=>{
 const review=text("src/app/(portal)/campaigns/campaign-review.tsx");
 const page=text("src/app/(portal)/campaigns/[id]/progress/page-data.ts");
 const progress=text("src/app/(portal)/campaigns/campaign-progress.tsx");
 const records=text("src/app/(portal)/campaigns/campaign-call-records.tsx");
 assert.match(review,/max_retries:s\?\.max_retries\?\?0/);
 assert.match(review,/Maximum automatic retries/);
 assert.match(review,/\[0,1,2,3\]\.includes\(draft.max_retries\)/);
 assert.match(page,/\.eq\("sarvam_campaign_id",launch.sarvam_campaign_id\)/);
 assert.match(page,/group\[i\]\.attemptNumber=i\+1/);
 assert.match(records,/Attempt<\/th>/);
 assert.match(progress,/Retry policy:/);
});
