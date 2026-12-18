import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const component=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const queue=component.slice(component.indexOf('<section className="bo-redesign-panel" aria-label="Pickup assignment queue">'),component.indexOf('  {show&&<div className="bo-drawer-backdrop"'));
test("driver queue has no separate Action column and preserves pinned customer",()=>{
 assert.doesNotMatch(queue,/<th>Action<\/th>/);
 assert.equal((queue.match(/<th>/g)||[]).length,9);
 assert.match(css,/first-child\{width:190px;min-width:190px;max-width:190px;position:sticky;left:0/);
 assert.match(css,/\.bo-driver-hidden-action\{/);
});
test("row interaction retains assignment, customer-call status and keyboard access",()=>{
 assert.match(queue,/className="bo-clickable-driver-row"/);
 assert.match(queue,/role="button" tabIndex=\{0\}/);
 assert.match(queue,/onKeyDown=\{e=>/);
 assert.match(queue,/canEditDealer&&canAssign&&r\.booking/);
 assert.match(queue,/\["pending","due","missed"\]\.includes\(r\.assignment!\.notice_status\)/);
 assert.match(queue,/<DriverStatusAction dealer=\{dealer\} id=\{r\.assignment!\.id\} mobile=\{r\.mobile\}\/>/);
 assert.match(css,/tr\.bo-clickable-driver-row:focus-visible/);
 assert.match(component,/recordOperationalAction\(f\)/);
});
