import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const section=ui.slice(ui.indexOf("export function ReminderDashboard"),ui.indexOf("export function DriverDashboard"));
test("Booking Reminders omits redundant heading and keeps queue",()=>{
 assert.doesNotMatch(section,/Appointment follow-up/);
 assert.doesNotMatch(section,/<h2>Booking Reminders<\/h2>/);
 assert.match(section,/<h2>Reminder queue<\/h2>/);
 assert.match(section,/className="bo-panel"/);
});
test("Driver Assignments link directly follows reminder status dropdown",()=>{
 const status=section.indexOf('aria-label="Filter reminder status"');
 const link=section.indexOf('className="bo-button bo-reminder-driver-link"');
 assert.ok(status>=0&&link>status);
 assert.ok(link<section.indexOf("</div></div>",status));
 assert.match(section,/href="\/driver-assignments"/);
 assert.match(section,/setStatus\(e.target.value\)/);
 assert.match(css,/\.bo-reminder-driver-link/);
 assert.match(section,/kind="reminder"/);
});
