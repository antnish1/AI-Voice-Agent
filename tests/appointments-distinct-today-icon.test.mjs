import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/appointments/booking-console.tsx","utf8");
test("Today KPI uses a distinct real artwork asset from the Appointments heading",()=>{
 assert.match(ui,/ab-heading-robot" src="\/assets\/robot-icons\/calendar\.png"/);
 assert.match(ui,/label:"Today",value:todayCount,art:"\/reports\/appointment\.webp"/);
 assert.ok(existsSync("public/reports/appointment.webp"));
 assert.match(ui,/metric\.art\.startsWith\("\/"\)\?metric\.art/);
});
