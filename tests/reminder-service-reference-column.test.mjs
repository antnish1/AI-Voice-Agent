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
 assert.match(reminder,/<Actions id=\{x.id\} dealer=\{dealer\} kind="reminder"\/>/);
});
