import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const portal=readFileSync("src/components/portal-data.tsx","utf8");
const skeleton=readFileSync("src/components/portal-skeleton.tsx","utf8");
const styles=readFileSync("src/components/portal-skeleton.css","utf8");
test("Campaigns loads with a specific skeleton rather than an empty panel",()=>{
 assert.match(skeleton,/kind==="campaigns"\?<CampaignsSkeleton\/>/);
 assert.match(skeleton,/function CampaignsSkeleton\(\)/);
 assert.match(skeleton,/length:7/);
 assert.match(skeleton,/<Rows count=\{8\}\/>/);
 assert.match(styles,/\.ps-campaign-metrics\{display:grid/);
 assert.match(styles,/@media\(max-width:650px\)/);
});
test("Campaigns retries transient requests only and has an honest recovery state",()=>{
 assert.match(portal,/const campaigns=module==="campaigns"/);
 assert.match(portal,/attempt>=2/);
 assert.match(portal,/\[429,500,502,503,504\]/);
 assert.match(portal,/response.status===401\|\|response.status===403/);
 assert.match(portal,/timeoutController.signal.aborted/);
 assert.match(portal,/previous=>module==="campaigns"&&previous\?\.scope===scope\?previous:null/);
 assert.match(portal,/Campaigns are temporarily unavailable/);
 assert.match(portal,/Your campaigns have not been changed/);
 assert.match(portal,/onClick=\{reload\}>Try again/);
 assert.match(portal,/module!=="campaigns"&&module!=="campaign-outbound"&&<p role="alert">/);
});
