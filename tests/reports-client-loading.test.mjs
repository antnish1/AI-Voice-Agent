import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
test("reports load after browser mount and retain authenticated no-store API",()=>{
 const page=read("src/app/(portal)/reports/page.tsx"),api=read("src/app/api/reports/data/route.ts");
 assert.match(page,/^"use client"/);
 const shared=read("src/components/portal-data.tsx");
 assert.match(page,/endpoint="\/api\/reports\/data\?mode=summary"/);
 assert.match(page,/onRefresh=\{refresh\}/);
 assert.match(shared,/cache:"no-store"/);
 assert.match(shared,/controller\.abort\(\)/);
 assert.match(shared,/onClick=\{reload\}/);
 assert.doesNotMatch(page,/requireMembership|SERVICE_ROLE_KEY|server-only/);
 assert.match(api,/await requireMembership\(\)/);
 assert.match(api,/private, no-store/);
 assert.match(api,/if\(!membership\).*403/);
 assert.match(api,/dealershipView\?\[id\]/);
});
test("sync, import and lifecycle refresh request new client data",()=>{
 const dir=read("src/app/(portal)/reports/reports-directory.tsx");
 assert.match(dir,/onRefresh\(\)/);
 assert.match(dir,/<SarvamImport[^>]*onRefresh=\{onRefresh\}/);
 assert.match(dir,/<CampaignLifecycleRefresh onRefresh=\{onRefresh\}/);
});
