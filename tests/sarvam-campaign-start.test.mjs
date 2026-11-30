import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const source=readFileSync("src/lib/sarvam/campaign-start.ts","utf8");
const exports={};Function("exports",ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(exports);
const {earliestCampaignStart,resolveCampaignStart,hasCallingWindow}=exports;
test("Now rounds up and keeps five minutes of lead time",()=>{
 const now=Date.parse("2026-11-30T06:32:32Z");
 assert.equal(new Date(earliestCampaignStart(now)).toISOString(),"2026-11-30T06:38:00.000Z");
 assert.equal(resolveCampaignStart(now-60000,now,"now"),earliestCampaignStart(now));
 assert.equal(resolveCampaignStart(now+600000,now,"now"),now+600000);
 assert.equal(resolveCampaignStart(now+60000,now,"custom"),now+60000);
});
test("calling windows respect IST, selected days and cutoff",()=>{
 assert.equal(hasCallingWindow(new Date("2026-11-30T06:38:00Z"),new Date("2026-11-30T12:30:00Z"),["Mon"],"12:03","18:00"),true);
 assert.equal(hasCallingWindow(new Date("2026-11-30T12:30:00Z"),new Date("2026-11-30T12:31:00Z"),["Mon"],"12:03","18:00"),false);
 assert.equal(hasCallingWindow(new Date("2026-11-30T06:38:00Z"),new Date("2026-11-30T12:30:00Z"),["Tue"],"12:03","18:00"),false);
 assert.equal(hasCallingWindow(new Date("2026-11-30T12:31:00Z"),new Date("2026-12-01T12:30:00Z"),["Tue"],"12:03","18:00"),true);
});
