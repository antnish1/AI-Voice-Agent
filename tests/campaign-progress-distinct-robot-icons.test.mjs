import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,statSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/campaigns/campaign-progress.tsx","utf8");
const css=readFileSync("src/app/(portal)/campaigns/campaign-progress.css","utf8");
const outcomes=readFileSync("src/lib/campaign-call-outcome.ts","utf8");
test("campaign progress exposes human reach and shared outcome filters",()=>{
 for(const label of ["Total Customers","Calls Attempted","Human Conversations"])assert.ok(ui.includes(`label:"${label}"`),`missing KPI label ${label}`);
 assert.match(ui,/VISIBLE_CALL_STATUSES\.map\(label=>/);
 assert.match(ui,/results\.filter\(o=>visibleCallStatus\(o\)===label\)/);
 for(const label of ["Busy","No Answer","Not Connected","Voicemail","No Decision","Follow Up","Appointment"])assert.ok(outcomes.includes(JSON.stringify(label)),label);
});
test("compact KPI cards retain accessible filtering without robot artwork",()=>{
 assert.match(ui,/className="cp-kpi-label"/);
 assert.match(ui,/className="cp-kpi-count"/);
 assert.doesNotMatch(ui,/className="cp-kpi-individual-robot"/);
 assert.ok(ui.includes("onClick={()=>{setFilter(k.filter);}}"));
 assert.match(css,/cp-kpi-label/);
});
