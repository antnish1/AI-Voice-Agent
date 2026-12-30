import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
test("directory caching remains scoped to the authenticated portal and excludes privileged forms",()=>{
 const ui=read("src/components/portal-data.tsx"),layout=read("src/app/(portal)/layout.tsx");
 assert.match(ui,/CACHEABLE_MODULES=new Set\(\[/);
 assert.match(ui,/!qs.has\("create"\)&&\(!campaignId\|\|\["campaign-outbound","campaign-progress"\].includes\(module\)\)/);
 assert.match(ui,/cache:"no-store"/);
 assert.match(ui,/response.status===401\|\|response.status===403/);
 assert.match(ui,/pagehide/);
 assert.doesNotMatch(ui,/addEventListener\("visibilitychange"/);
 assert.match(layout,/PortalCacheProvider key=\{JSON.stringify\(\[user.id,membership.dealership_id,membership.role,isItAdmin\]\)\}/);
 assert.doesNotMatch(ui.match(/const CACHEABLE_MODULES=.*;/)[0],/"settings"|"users"|"voice-profiles"/);
});
test("reports use existing full paginated row counts and parallel independent enrichment",()=>{
 const r=read("src/app/api/reports/data/route.ts");
 assert.doesNotMatch(r,/const countsPromise/);
 assert.match(r,/customers:people.length,campaigns:listed.length,imports:batches.length,pending:listed.filter/);
 assert.match(r,/Promise.all\(\[dealershipOptionsPromise,loadTestReports\]\)/);
 assert.match(r,/Promise.all\(\[loadCallRecipientDetails\(supabase,calls\),resolveReportAgentVersions/);
});
test("call log transcript is not serialized in directory rows and remains available in details",()=>{
 const r=read("src/app/(portal)/call-logs/page-data.ts");
 const ui=read("src/app/(portal)/call-logs/call-logs-directory.tsx");
 const detail=read("src/app/api/reports/call-detail/route.ts");
 assert.match(r,/dealership_id,transcript,\.\.\.call/);
 assert.match(r,/transcript:null,callCategory:reportCallCategory\(r\)/);
 assert.match(ui,/callId=\{transcriptOpen.id\}/);
 assert.match(detail,/await requireMembership\(\)/);
 assert.match(detail,/recoverTranscript/);
});
test("navigation prefetch is triggered by intent, not every sidebar entry",()=>{
 const link=read("src/components/loading-link.tsx");
 assert.match(link,/prefetch=\{intentPrefetch\?false:props.prefetch\}/);
 assert.match(link,/onMouseEnter=\{e=>\{onMouseEnter\?\.\(e\);prepare/);
 assert.match(link,/router.prefetch\(destination.pathname\+destination.search\)/);
});

test("tab revalidation preserves mounted forms and filters",()=>{
 const ui=read("src/components/portal-data.tsx");
 assert.doesNotMatch(ui,/const onVisibility=/);
 assert.match(ui,/const reload=useCallback\(\(\)=>\{cache\?\.clear\(\);setRevision\(v=>v\+1\);\}/);
});

test("page cache keeps a longer reusable window and preserves stale data after failed refresh",()=>{
 const source=read("src/lib/portal-page-cache.ts");
 assert.match(source,/PORTAL_CACHE_TTL_MS=300_000/);
 assert.match(source,/PORTAL_CACHE_FRESH_MS=15_000/);
 assert.doesNotMatch(source,/catch\(error=>\{if\(pending.get\(key\)===task\)entries.delete\(key\)/);
});
