import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const palette=readFileSync("src/lib/call-status-badge.ts","utf8");
const report=readFileSync("src/lib/report-fields.ts","utf8");
test("shared call status grey Other and unknown fallback use amber gold without changing named statuses",()=>{
 assert.match(palette,/other:"#C88719"/);
 assert.match(palette,/return badgeColors\[status\]\?\?badgeColors\.other/);
 for(const pair of ['answered:"#087A54"','failed:"#C72C41"','busy:"#195BB7"','no_answer:"#7840B7"','cancelled:"#785765"'])assert.ok(palette.includes(pair));
});
test("reports answered categories without a specific classification use amber, preserving other categories",()=>{
 assert.match(report,/export function reportCategoryColor/);
 assert.match(report,/return "#C88719";/);
 for(const color of ["#087b55","#315ca8","#b33a3a"])assert.ok(report.includes(color));
});

test("conversation outcome badges have distinct solid colors without altering connection statuses",async()=>{
 const {default:ts}=await import("typescript");
 const js=ts.transpileModule(report,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 const {reportCategoryColor}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
 for(const [label,color] of [["Incomplete Conversation","#B45309"],["Outcome Unclassified","#0E7490"],["Customer Requested Hang-up","#BE185D"],["Self-visit Confirmed","#087b55"],["Callback Requested","#315ca8"],["Escalation Required","#b33a3a"],["Identity Not Verified","#C88719"]])assert.equal(reportCategoryColor("answered",label),color);
 for(const status of ["busy","no_answer","failed","other","cancelled"])assert.equal(reportCategoryColor(status,"Incomplete Conversation"),"");
});
