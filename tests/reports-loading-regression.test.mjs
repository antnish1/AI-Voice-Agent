import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const page=read("src/app/(portal)/reports/page.tsx");
const directory=read("src/app/(portal)/reports/reports-directory.tsx");
const route=read("src/app/api/reports/data/route.ts");
const versions=read("src/lib/sarvam/report-agent-versions.ts");
const roster=read("src/lib/sarvam/call-recipient-details.ts");
test("default page defers provider lookups and export rosters",()=>{
 assert.ok(page.includes('endpoint="/api/reports/data?mode=summary"'));
 assert.ok(route.includes('links,launches,configs,mode==="full"'));
 assert.ok(versions.indexOf("if(!allowRemote)return resolved")<versions.indexOf("await Promise.all(groups"));
 assert.ok(route.includes('const includeExport=mode==="full"||mode==="export"'));
 assert.ok(route.includes("includeExport&&"));
});
test("agent tab and campaign export request separate data on demand",()=>{
 assert.ok(directory.includes('tab!=="agent"||agentReady'));
 assert.ok(directory.includes('fetch("/api/reports/data?mode=agent"'));
 assert.ok(directory.includes('mode:"export",dealershipId:c.dealership_id,campaignId:c.id'));
 assert.ok(directory.includes('detailedRows([...payload.exportRecipientRecords,...payload.campaignRecords.filter(r=>r.callId)]'));
});
test("export mode keeps dealership and campaign scope",()=>{
 assert.ok(route.includes("!authorizedDealerIds.includes(exportDealerId)"));
 assert.ok(route.includes("c.dealership_id===exportDealerId"));
 assert.ok(roster.includes('campaignId?query.eq("campaign_id",campaignId):query'));
 assert.ok(route.includes('mode!=="export"||r.campaignId===exportCampaignId'));
});
test("loading shows honest placeholders and recovers from timeout",()=>{
 const skeleton=read("src/components/portal-skeleton.tsx");
 const shared=read("src/components/portal-data.tsx");
 assert.ok(shared.includes('<PortalSkeleton module={module} title={title}/>'));
 assert.ok(skeleton.includes('role="status" aria-live="polite" aria-busy="true" aria-label={"Loading "+(title??"page")}'));
 assert.ok(skeleton.includes('aria-hidden="true" className="ps-content"'));
 assert.ok(skeleton.includes('kind==="reports"?<ReportsSkeleton/>'));
 assert.ok(shared.includes('window.setTimeout(abort,45000)'));
 assert.ok(shared.includes("window.clearTimeout(timer)"));
});
