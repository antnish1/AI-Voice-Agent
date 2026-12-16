import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const reminder=source.slice(source.indexOf("export function ReminderDashboard"),source.indexOf("export function DriverDashboard"));
test("reminder queue separates appointment time from stacked service and reference",()=>{
 assert.match(reminder,/<th>Appointment<\/th><th>Service Details<\/th><th>Reminder due<\/th>/);
 assert.match(reminder,/<td>\{fmt\(x.crm_appointments\?\.appointment_at\?\?x.due_at\)\}<\/td><td className="bo-reminder-service"><strong>\{x.crm_appointments\?\.purpose\?\?"Service"\}<\/strong><small>Ref \{x.crm_appointments\?\.booking_reference\?\?"—"\}<\/small><\/td>/);
 assert.match(reminder,/colSpan=\{8\}/);
 assert.match(reminder,/x.crm_appointments\?\.booking_reference\].join/);
 assert.match(reminder,/<ReminderStatusAction item=\{x\} dealer=\{dealer\}\/>/);
});

test("active reminders use a compact popup, terminal states have no actions",()=>{
 const popup=source.slice(source.indexOf("function ReminderStatusAction"),source.indexOf("export function ReminderDashboard"));
 assert.match(popup,/Update Status/);
 assert.match(popup,/Call customer/);
 assert.match(popup,/<Actions id=\{item.id\} dealer=\{dealer\} kind="reminder"\/>/);
 assert.match(popup,/createPortal/);
 assert.match(popup,/pointerdown/);
 assert.match(popup,/Escape/);
 assert.match(reminder,/\["cancelled","completed"\]\.includes\(x.status\)\?<Badge value=\{x.status\}\/>/);
 assert.match(reminder,/\["scheduled","due","missed"\]\.includes\(x.status\)\?<ReminderStatusAction/);
 const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
 assert.match(css,/\.bo-status-popover\.bo-reminder-popover\{[^}]*background:#fff/);
});
