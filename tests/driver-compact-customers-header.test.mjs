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
 for(const value of ["Booking Reminders","Assign Driver","Assignment Queue","Call Customer","bo-assignment-drawer","bo-redesign-stats"]){
  assert.ok(ui.includes(value),value);
 }
});

test("Driver Coordination panel removed without affecting queue actions",()=>{
 assert.doesNotMatch(ui,/aria-label="Driver coordination"/);
 assert.doesNotMatch(ui,/<h2>Driver Coordination<\/h2>/);
 assert.doesNotMatch(ui,/bo-coordination-select/);
 assert.match(ui,/aria-label="Pickup assignment queue"/);
 assert.match(ui,/kind="driver"/);
});
