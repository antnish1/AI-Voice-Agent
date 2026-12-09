import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const ui=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
test("Driver Assignments heading sits directly on page without enclosing card",()=>{
 assert.match(css,/\.bo-redesign \.bo-redesign-hero\{\s*background:transparent;border:0;box-shadow:none;border-radius:0/);
 assert.match(css,/\.bo-redesign \.bo-redesign-title img\{width:70px;height:68px/);
});
test("compact KPI cards retain dynamic counts and assignment actions",()=>{
 assert.match(css,/\.bo-redesign \.bo-redesign-stat\{\s*min-height:84px/);
 for(const key of ["todayTotal","todayPending.length","unassigned.length","callsDue","Booking Reminders","Assign Driver","onClick={()=>open()}"])assert.ok(ui.includes(key),key);
 assert.match(css,/@media\(max-width:630px\)/);
});
