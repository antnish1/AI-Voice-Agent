import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const popup=ui.slice(ui.indexOf("function ReminderStatusAction"),ui.indexOf("export function ReminderDashboard"));
const section=ui.slice(ui.indexOf("export function ReminderDashboard"),ui.indexOf("export function DriverDashboard"));
test("Reminder actions align right while existing calling controls remain",()=>{
 assert.match(section,/className="bo-table bo-reminder-table"/);
 assert.match(section,/className="bo-reminder-row-action"/);\n assert.match(section,/className="bo-clickable-reminder-row"/);
 assert.match(section,/<ReminderStatusAction item=\{x\} dealer=\{dealer\}\/>/);
 assert.match(popup,/kind="reminder"/);
 assert.match(popup,/Call customer/);
 assert.match(css,/\.bo-reminder-table td\.bo-reminder-actions\{[\s\S]*?text-align:right/);
 assert.match(css,/\.bo-reminder-popover \.bo-action-wrap \.bo-button\.bo-primary\{[^}]*background:#193b60/);
});
test("Delivery and Status both get subtle pulse without affecting other tables",()=>{
 assert.match(section,/className="bo-reminder-delivery"><Badge value=\{x.dispatch_status\}/);
 assert.match(section,/className="bo-reminder-status"><Badge value=\{x.status\}/);
 assert.match(css,/td:is\(\.bo-reminder-delivery,\.bo-reminder-status\) \.bo-badge/);
 assert.match(css,/@keyframes bo-reminder-badge-pulse/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});
