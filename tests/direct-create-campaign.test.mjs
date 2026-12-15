import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const page=read("src/app/(portal)/campaigns/new/page.tsx");
const direct=read("src/app/(portal)/campaigns/new/direct-campaign-wizard.tsx");
const list=read("src/app/(portal)/campaigns/campaign-list.tsx");
test("direct create campaign route does not load or redirect to campaign list",()=>{
 assert.doesNotMatch(page,/redirect\(|loadPageData|PortalData|CampaignList|\.from\("(?:campaigns|voice_call_records|voice_campaign_launches)"\)/);
 assert.match(page,/<DirectCampaignWizard/);
 assert.match(page,/\.from\("dealerships"\)\.select\("id,name"\)/);
});
test("direct create route preserves authenticated dealership scope",()=>{
 assert.match(page,/await requireMembership\(\)/);
 assert.match(page,/!membership\|\|!canCreateCampaign\(membership.role\)/);
 assert.match(page,/isItSuperUser\(/);
 assert.match(page,/if\(itUser\)/);
 assert.match(page,/else dealerships.push\(\{id:membership.dealership_id/);
 assert.match(page,/canOpenOutbound=\{itUser\}/);
});
test("direct popup reuses wizard and returns to campaigns on dismiss",()=>{
 assert.match(direct,/<CampaignWizard \{\.\.\.props\} onClose=\{close\}/);
 assert.match(direct,/router.replace\("\/campaigns"\)/);
 assert.match(list,/permitted&&wizardOpen&&<CampaignWizard/);
 assert.match(list,/if\(changed\)router.refresh\(\)/);
});
