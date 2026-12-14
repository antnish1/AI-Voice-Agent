import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const upload=readFileSync("src/app/(portal)/campaigns/campaign-cohort-upload.tsx","utf8");
const page=readFileSync("src/app/(portal)/campaigns/campaign-review.tsx","utf8");
const route=readFileSync("src/app/api/sarvam/recipients/route.ts","utf8");

test("existing draft receives private cohort upload without creating a duplicate campaign",()=>{
 assert.match(upload,/form\.set\("campaignId",campaignId\)/);
 assert.match(upload,/form\.set\("serviceTemplate","yes"\)/);
 assert.match(upload,/form\.set\("certifyConsent","yes"\)/);
 assert.doesNotMatch(upload,/createCampaign","yes"/);
 assert.match(route,/if\(existing\.status!=="DRAFT"\)/);
 assert.match(route,/if\(!it\)campaignQuery=campaignQuery\.eq/);
 assert.match(route,/frontvox-campaign-cohorts/);
});

test("review screen gates staging on an unlaunched draft",()=>{
 assert.match(page,/!readOnly&&!batch&&campaign\.status==="DRAFT"/);
 assert.match(page,/expectedRecipients=\{config\?\.recipient_preview\?\.total_rows\}/);
 assert.match(upload,/rows\.length-1!==expectedRecipients/);
 assert.match(upload,/!certified/);
});

test("staging never starts an outbound call, but refreshes CRM on a verified upload",()=>{
 assert.match(upload,/fetch\("\/api\/sarvam\/recipients"/);
 assert.match(upload,/result\.id!==campaignId\|\|!result\.staged/);
 assert.match(upload,/router\.refresh\(\)/);
 assert.doesNotMatch(upload,/\/api\/sarvam\/launch/);
 assert.doesNotMatch(upload,/configure_campaign|campaign-status/);
});
