import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/appointments/booking-console.tsx","utf8");
const css=readFileSync("src/app/(portal)/appointments/appointment-ledger.css","utf8");
test("Appointments navigation retains four compact buttons, not a dropdown",()=>{
 const section=ui.slice(ui.indexOf('className="ab-tabs ab-redesigned-tabs ab-four-view-tabs"'),ui.indexOf('{tab!=="requests"&&tab!=="reminders"'));
 assert.match(section,/role="tablist" aria-label="Appointment views"/);
 for(const name of ["calendar","all","requests","reminders"]){
  assert.ok(section.includes('setTab("'+name+'")'),name);
  assert.ok(section.includes('aria-selected={tab==="'+name+'"}'),name);
 }
 assert.equal((section.match(/<button /g)||[]).length,4);
 assert.doesNotMatch(section,/<select /);
 assert.match(css,/\.ab-four-view-tabs button.active\{/);
});
