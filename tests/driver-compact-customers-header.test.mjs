import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const ui=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
test("Driver Assignments header stays unboxed and uses Reports-size typography and icon",()=>{
 assert.match(css,/\.bo-redesign \.bo-redesign-hero\{\s*background:transparent!important/);
 assert.match(css,/border:0!important/);
 assert.match(css,/font-size:clamp\(22px,1\.8vw,26px\)!important/);
 assert.match(css,/width:58px!important;height:58px!important/);
 assert.match(css,/width:46px!important;height:46px!important/);
 assert.match(css,/@media\(max-width:680px\)/);
});
test("Driver actions and operational tables remain intact",()=>{
 for(const value of ["Booking Reminders","Assign Driver","bo-driver-unified-toolbar","Call Customer","bo-assignment-drawer"]){
  assert.ok(ui.includes(value),value);
 }
 assert.doesNotMatch(ui,/className="bo-redesign-stats"/);
});

test("Driver Coordination panel removed without affecting queue actions",()=>{
 assert.doesNotMatch(ui,/aria-label="Driver coordination"/);
 assert.doesNotMatch(ui,/<h2>Driver Coordination<\/h2>/);
 assert.doesNotMatch(ui,/bo-coordination-select/);
 assert.match(ui,/aria-label="Pickup assignment queue"/);
 assert.match(ui,/kind="driver"/);
});
