import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const ui=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
test("Driver Assignments header matches Customers compact layout without a card",()=>{
 assert.match(css,/\.bo-redesign \.bo-redesign-hero\{\s*background:transparent!important/);
 assert.match(css,/border:0!important/);
 assert.match(css,/\.bo-redesign \.bo-redesign-stat\{/);
 assert.match(css,/\.bo-redesign \.bo-redesign-stats\{/);
 assert.match(css,/@media\(max-width:680px\)/);
});
test("Driver actions and operational tables remain intact",()=>{
 for(const value of ["Booking Reminders","Assign Driver","Assignment Queue","Driver Coordination","Call Customer","bo-assignment-drawer","bo-redesign-stats"]){
  assert.ok(ui.includes(value),value);
 }
});

test("Driver Coordination uses exactly four select options with live counts",()=>{
 assert.match(ui,/className="bo-coordination-select" aria-label="Driver coordination filter"/);
 assert.match(ui,/value=\{coordination\} onChange=\{e=>setCoordination/);
 for(const label of ["All Assignments","Assigned","Call Due","Called"])assert.ok(ui.includes('label:"'+label+'"'),label);
 assert.match(ui,/coordTabs\.map\(t=><option key=\{t\.key\} value=\{t\.key\}>\{t\.label\} · \{t\.count\}<\/option>\)/);
 assert.doesNotMatch(ui,/role="group" aria-label="Driver coordination filter"/);
 assert.match(css,/\.bo-coordination-select\{/);
});
