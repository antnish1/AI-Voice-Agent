import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const popup=ui.slice(ui.indexOf("function ReminderStatusAction"),ui.indexOf("export function ReminderDashboard"));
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
 assert.ok(link<section.indexOf("</div>;",status));
 assert.match(section,/href="\/driver-assignments"/);
 assert.match(section,/setStatus\(e.target.value\)/);
 assert.match(css,/\.bo-reminder-driver-link/);
 assert.match(section,/<ReminderStatusAction item=\{x\} dealer=\{dealer\}\/>/);
 assert.match(popup,/kind="reminder"/);
});

test("Embedded reminders render the existing toolbar alongside appointment tabs",()=>{
 const consoleSource=readFileSync("src/app/(portal)/appointments/booking-console.tsx","utf8");
 const ledgerCss=readFileSync("src/app/(portal)/appointments/appointment-ledger.css","utf8");
 assert.match(consoleSource,/tab==="reminders"&&<div className="ab-reminder-toolbar-slot" ref=\{setReminderToolbarTarget\}/);
 assert.match(consoleSource,/cloneElement\(reminders,\{reminderToolbarTarget\}\)/);
 assert.match(section,/reminderToolbarTarget&&createPortal\(reminderToolbar,reminderToolbarTarget\)/);
 assert.match(section,/!reminderToolbarTarget&&<div className="bo-panelhead">/);
 assert.match(ledgerCss,/\.ab-reminder-toolbar-slot \.bo-filters\{[^}]*flex-wrap:nowrap/);
});
