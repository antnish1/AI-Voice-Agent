import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const component=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const pinned=css.slice(css.lastIndexOf("/* Driver Assignments: pin Action at the right edge"));
test("only driver queue Action is sticky-right with opaque navy header and compact width",()=>{
 assert.ok(pinned.includes("table.bo-pickup-expanded tr>:is(th,td):last-child"));
 assert.match(pinned,/position:sticky!important;right:0!important;left:auto!important/);
 assert.match(pinned,/width:155px;min-width:155px!important;max-width:155px/);
 assert.match(pinned,/thead th:last-child\{\s*z-index:6!important;background:#193b60!important/);
 assert.match(pinned,/tbody tr:hover td:last-child\{\s*background:#f8faff!important/);
 assert.match(pinned,/nth-child\(5\)\{width:13%\}/);
 assert.match(pinned,/width:10%!important;min-width:0!important;max-width:none!important/);
 assert.ok(!pinned.includes(".bo-reminder-table"));
});
test("customer remains pinned left and actions retain keyboard and reduced-motion support",()=>{
 assert.match(css,/first-child\{width:190px;min-width:190px;max-width:190px;position:sticky;left:0/);
 assert.match(pinned,/translateY\(-2px\)/);
 assert.match(pinned,/:focus-visible/);
 assert.match(pinned,/:disabled/);
 assert.match(pinned,/prefers-reduced-motion:reduce/);
 for(const text of ["Assign Driver","Review Booking","DriverStatusAction","bo-action-assigned"])assert.ok(component.includes(text),text);
});
