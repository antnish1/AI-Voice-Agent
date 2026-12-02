import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,statSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/campaigns/campaign-progress.tsx","utf8");
const css=readFileSync("src/app/(portal)/campaigns/campaign-progress.css","utf8");
const named=[
 ["Total Customers","All","users-users"],
 ["Calls Attempted","Attempted","agents-hero"],
 ["Connected","Connected","users-active"],
 ["No Answer","No Answer","agents-draft"],
 ["Busy","Busy","users-header"],
 ["Appointments","Appointments","agents-configured"],
 ["Remaining","Pending","agents-total"]
];
test("each Campaign Progress KPI has its own meaningful robot illustration",()=>{
 for(const [label,filter,art] of named){
  assert.ok(ui.includes(`label:"${label}"`),`missing KPI label ${label}`);
  assert.ok(ui.includes(`filter:"${filter}",art:"${art}"`),`incorrect artwork mapping ${label}`);
  const asset=readFileSync(`public/assets/artwork/${art}.webp`);
  assert.ok(asset.length>15000,`not a full resolution artwork ${art}`);
  assert.equal(asset.toString("ascii",0,4),"RIFF");
  assert.equal(asset.toString("ascii",8,12),"WEBP");
 }
 assert.equal(new Set(named.map(([, ,art])=>art)).size,7);
});
test("icons use direct complete images without modifying KPI filter logic",()=>{
 assert.match(ui,/src=\{"\/assets\/artwork\/"\+k\.art\+"\.webp"\}/);
 assert.match(ui,/className="cp-kpi-individual-robot"/);
 assert.doesNotMatch(ui,/k\.filter==="All"\?"customers":k\.filter==="Attempted"/);
 assert.match(ui,/onClick=\{\(\)=>\{setFilter\(k\.filter\);\}\}/);
 assert.match(css,/\.cp-kpi-individual-robot\{[^}]*object-fit:contain!important/);
});
