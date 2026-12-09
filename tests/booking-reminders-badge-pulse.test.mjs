import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const section=ui.slice(ui.indexOf("export function ReminderDashboard"),ui.indexOf("export function DriverDashboard"));
test("Reminder actions align right while existing calling controls remain",()=>{
 assert.match(section,/className="bo-table bo-reminder-table"/);
 assert.match(section,/className="bo-reminder-actions"/);
 assert.match(section,/kind="reminder"/);
 assert.match(section,/Call customer/);
 assert.match(css,/\.bo-reminder-table td\.bo-reminder-actions\{[\s\S]*?text-align:right/);
 assert.match(css,/\.bo-reminder-table td\.bo-reminder-actions \.bo-action-wrap\{[\s\S]*?justify-content:flex-end/);
});
test("Delivery and Status both get subtle pulse without affecting other tables",()=>{
 assert.match(section,/className="bo-reminder-delivery"><Badge value=\{x.dispatch_status\}/);
 assert.match(section,/className="bo-reminder-status"><Badge value=\{x.status\}/);
 assert.match(css,/td:is\(\.bo-reminder-delivery,\.bo-reminder-status\) \.bo-badge/);
 assert.match(css,/@keyframes bo-reminder-badge-pulse/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});
