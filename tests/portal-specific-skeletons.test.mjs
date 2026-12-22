import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/components/portal-skeleton.tsx","utf8");
const css=readFileSync("src/components/portal-skeleton.css","utf8");
test("key CRM pages have dedicated responsive loaders instead of generic KPI tables",()=>{
 for(const [kind,component] of [["call-logs","CallLogsSkeleton"],["appointments","AppointmentsSkeleton"],["customers","CustomersSkeleton"],["campaign-progress","CampaignProgressSkeleton"],["documents","DocumentsSkeleton"]]){
  assert.ok(ui.includes('kind==="'+kind+'"?<'+component+'/>'),kind);
  assert.ok(ui.includes('function '+component+'()'),component);
 }
 for(const kind of ["callbacks","driver-assignments","pickup-drop"])assert.ok(ui.includes('"'+kind+'"'),kind);
 assert.match(ui,/OperationsSkeleton kind=\{kind\}/);
 assert.match(ui,/SummaryRow count=\{kind==="driver-assignments"\?3:4\}/);
 assert.match(ui,/ps-new-dashboard-days/);
 assert.match(ui,/length:35/);
 assert.match(css,/\.ps-new-dashboard-appointments\{/);
 assert.match(css,/@media\(max-width:750px\)/);
});
test("existing Campaigns, Campaign Review, Reports, Dashboard and Settings skeletons remain available",()=>{
 for(const kind of ["campaign-outbound","campaigns","reports","dashboard"])assert.ok(ui.includes('kind==="'+kind+'"?'),kind);
 assert.ok(ui.includes('settings?<div className="ps-settings">'));
 assert.ok(ui.includes('agents?<><Metrics count={4}/><Cards/>'));
 assert.match(ui,/aria-busy="true"/);
});
