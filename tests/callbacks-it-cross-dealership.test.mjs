import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const pageView=readFileSync("src/app/(portal)/callbacks/page.tsx","utf8");
const page=readFileSync(new URL("../src/app/(portal)/callbacks/page-data.ts",import.meta.url),"utf8");
const manager=readFileSync(new URL("../src/app/(portal)/workflow-manager.tsx",import.meta.url),"utf8");
const actions=readFileSync(new URL("../src/app/(portal)/workflow-actions.ts",import.meta.url),"utf8");
test("IT super user shares the global campaign-visibility authorization pattern",()=>{
 assert.match(page,/isItSuperUser\(user\.id,user\.email\?\?""/);
 assert.match(page,/memberships\.some\(m=>m\.role==="super_admin"\)/);
 assert.match(page,/if\(!itUser\)\{/);
 assert.match(page,/callbacksQuery=callbacksQuery\.eq\("dealership_id",membership\.dealership_id\)/);
 assert.match(page,/actionsQuery=actionsQuery\.eq\("dealership_id",membership\.dealership_id\)/);
});
test("recent-only history cutoff is preserved for both queries",()=>{
 assert.equal((page.match(/\.gte\("created_at",CRM_LIVE_RECORDS_SINCE\)/g)||[]).length,2);
 assert.match(page,/callbacksQuery\.order\("requested_at"/);
 assert.match(page,/actionsQuery\.order\("created_at"/);
});
test("dashboard shows dealership names and uses record tenant for updates",()=>{
 assert.match(page,/dealershipNames=Object\.fromEntries/);
 assert.match(pageView,/dealershipNames=\{dealershipNames\}/);
 assert.match(manager,/dealershipNames\?\.\[r\.dealership_id\]/);
 assert.match(manager,/name="dealership_id" value=\{r\.dealership_id\}/);
 assert.match(actions,/requireMembership\(dealerId\)/);
 assert.match(actions,/\.eq\("dealership_id",dealerId\)/);
});
test("ordinary accounts continue getting only their own callback rows",()=>{
 assert.match(page,/if\(!itUser\)\{/);
 assert.match(page,/if\(!membership\)return null/);
 assert.match(pageView,/canManage=\{data.canManage\}/);
 assert.match(page,/canManage:canPrepare\(membership.role\)/);
});
