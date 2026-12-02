import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,statSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/campaigns/campaign-progress.tsx","utf8");
const css=readFileSync("src/app/(portal)/campaigns/campaign-progress.css","utf8");
const named=[
 ["Total Customers","All","contacts"],
 ["Calls Attempted","Attempted","outgoing-call"],
 ["Connected","Connected","incoming-call"],
 ["No Answer","No Answer","missed-call"],
 ["Busy","Busy","call-pending"],
 ["Appointments","Appointments","calendar"],
 ["Remaining","Pending","scheduled-task"]
];
test("each Campaign Progress KPI has its own meaningful robot illustration",()=>{
 for(const [label,filter,art] of named){
  assert.ok(ui.includes(`label:"${label}"`),`missing KPI label ${label}`);
  assert.ok(ui.includes(`filter:"${filter}",art:"${art}"`),`incorrect artwork mapping ${label}`);
  assert.ok(readFileSync("scripts/prepare-artwork.mjs","utf8").includes(`"${art}"`));
 }
 assert.equal(new Set(named.map(([, ,art])=>art)).size,7);
});
test("icons use direct complete images without modifying KPI filter logic",()=>{
 assert.match(ui,/src=\{"\/assets\/robot-icons\/"\+k\.art\+"\.png"\}/);
 assert.match(ui,/className="cp-kpi-individual-robot"/);
 assert.doesNotMatch(ui,/k\.filter==="All"\?"customers":k\.filter==="Attempted"/);
 assert.match(ui,/onClick=\{\(\)=>\{setFilter\(k\.filter\);\}\}/);
 assert.match(css,/\.cp-kpi-individual-robot\{[^}]*object-fit:contain!important/);
});
