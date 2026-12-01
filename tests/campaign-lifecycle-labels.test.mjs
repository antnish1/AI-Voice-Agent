import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const source=readFileSync("src/lib/campaign-display-status.ts","utf8");
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {campaignDisplayStatus:status,normalizeCampaignStatusFilter}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
test("campaign lifecycle uses confirmed launch and IST end, not call progress",()=>{const schedule={start_mode:"custom",start:"2026-12-01",from:"10:00",end:"2026-12-01",to:"18:00"};const before=Date.parse("2026-12-01T17:59:59+05:30"),end=before+1000;assert.equal(status("APPROVED","active",{schedule,launched:true,now:before}),"Active");assert.equal(status("APPROVED","active",{schedule,launched:true,now:end}),"Ended");assert.equal(status("APPROVED",null,{schedule,now:end}),"Pending");assert.equal(status("APPROVED","cancelled",{schedule,launched:true,now:end}),"Cancelled");assert.equal(status("APPROVED","active",{schedule,launchState:"needs_reconciliation",now:end}),"Needs Review");assert.equal(status("APPROVED","paused",{schedule,now:before}),"Hold");assert.equal(status("APPROVED","scheduled",{schedule,now:Date.parse("2026-12-01T09:59:00+05:30")}),"Pending");assert.equal(status("APPROVED","ended",{schedule,now:before}),"Ended");assert.equal(normalizeCampaignStatusFilter("Ongoing"),"Active");});
