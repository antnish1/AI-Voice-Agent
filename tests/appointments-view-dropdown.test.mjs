import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/appointments/booking-console.tsx","utf8");
const css=readFileSync("src/app/(portal)/appointments/appointment-ledger.css","utf8");
test("Appointments navigation uses four-option dropdown instead of separate buttons",()=>{
 const section=ui.slice(ui.indexOf('className="ab-tabs ab-redesigned-tabs ab-compact-view-switch"'),ui.indexOf('{tab!=="requests"&&tab!=="reminders"'));
 assert.match(section,/<select id="ab-appointment-view"/);
 for(const [value,label] of [["calendar","Calendar"],["all","All Appointments"],["requests","Requests"],["reminders","Booking Reminders"]]){
  assert.ok(section.includes('<option value="'+value+'">'+label+'</option>'),label);
 }
 assert.equal((section.match(/<option /g)||[]).length,4);
 assert.doesNotMatch(section,/<button /);
 assert.match(section,/value=\{tab\}/);
 assert.match(section,/setSummaryFilter\("all"\);setTab\(e.target.value as typeof tab\)/);
 assert.match(css,/\.ab-view-selector\{/);
});
