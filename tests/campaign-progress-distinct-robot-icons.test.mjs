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
test("campaign progress retains named KPI filters",()=>{
 for(const [label] of named)assert.ok(ui.includes(`label:"${label}"`),`missing KPI label ${label}`);
});
test("compact KPI cards retain accessible filtering without robot artwork",()=>{
 assert.match(ui,/className="cp-kpi-label"/);
 assert.match(ui,/className="cp-kpi-count"/);
 assert.doesNotMatch(ui,/className="cp-kpi-individual-robot"/);
 assert.match(ui,/onClick=\\{\\(\\)=>\\{setFilter\\(k\\.filter\\);\\}\\}/);
 assert.match(css,/cp-kpi-label/);
});
