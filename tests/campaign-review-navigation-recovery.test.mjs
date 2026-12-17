import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(path,"utf8");
const loader=read("src/app/(portal)/campaigns/[id]/outbound/page-data.ts");
const route=read("src/app/api/portal/page-data/[module]/route.ts");
const client=read("src/components/portal-data.tsx");
const page=read("src/app/(portal)/campaigns/[id]/outbound/page.tsx");
const skeleton=read("src/components/portal-skeleton.tsx");
const styles=read("src/components/portal-skeleton.css");
test("Only authorized, launched active/hold/ended/cancelled Campaign Review returns a navigation hint in API mode",()=>{
 assert.match(loader,/requireCampaignDetail\(id\)/);
 assert.match(loader,/if\(launches\.data\?\.sarvam_campaign_id&&\["Active","Hold","Ended","Cancelled"\]\.includes\(lifecycle\)\)/);
 assert.match(loader,/if\(apiMode\)return \{navigateTo:destination\};/);
 assert.match(loader,/redirect\(destination\)/);
 assert.match(route,/case "campaign-outbound": data=await load11\(\{params:Promise\.resolve\(\{id\}\),apiMode:true\}\);break;/);
 assert.match(page,/if\("navigateTo" in data\)return null;/);
});
test("Review navigates to authorized same-campaign Progress instead of displaying an error",()=>{
 assert.match(client,/module==="campaign-outbound"&&next&&typeof next==="object"&&"navigateTo" in next/);
 assert.match(client,/destination!=="\/campaigns\/"\+requestedId\+"\/progress"/);
 assert.match(client,/window\.location\.replace\(destination\)/);
 assert.match(client,/Campaign Review is unavailable/);
 assert.match(client,/module!=="campaigns"&&module!=="campaign-outbound"&&<p role="alert">/);
});
test("Campaign Review has a responsive skeleton and does not leave an empty loading screen",()=>{
 assert.match(skeleton,/function CampaignReviewSkeleton\(\)/);
 assert.match(skeleton,/kind==="campaign-outbound"\?<CampaignReviewSkeleton\/>/);
 assert.match(styles,/\.ps-campaign-review-summary\{display:grid/);
 assert.match(styles,/@media\(max-width:650px\)\{\.ps-campaign-review-summary/);
});
