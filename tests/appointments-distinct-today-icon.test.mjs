import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/appointments/booking-console.tsx","utf8");
const css=readFileSync("src/app/(portal)/appointments/appointment-ledger.css","utf8");
test("Appointments keeps original calendar robot while removing four KPI cards",()=>{
 assert.match(ui,/ab-heading-robot" src="\/assets\/robot-icons\/calendar\.png"/);
 assert.doesNotMatch(ui,/ab-stats|ab-summary-button|summaryFilter|selectSummary/);
 assert.match(css,/\.ab \.ab-heading-robot\{\s*width:48px!important;height:48px!important/);
 assert.match(css,/width:40px!important;height:40px!important/);
});
