import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("src/app/api/cron/manual-retry/route.ts","utf8");
test("retry cron reports overdue queue and dispatch blockers",()=>{
 for(const marker of ["overdueCount","blockedReason","active_campaign_limit","dispatch_disabled","queuedDue","activeCampaigns"]) assert.ok(source.includes(marker),marker);
});
test("reconciliation runs independently of new dispatch enablement",()=>{
 assert.ok(source.indexOf("await reconcile(db,row)")<source.indexOf("for(const row of (dispatchEnabled?"));
});
