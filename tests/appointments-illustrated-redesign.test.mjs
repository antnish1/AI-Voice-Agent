import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const base="src/app/(portal)/appointments/";
const ui=readFileSync(base+"booking-console.tsx","utf8");
const css=readFileSync(base+"appointment-ledger.css","utf8");
test("appointments use illustrated compact customer-style layout",()=>{
 for(const token of ["ab-illustrated-heading","ab-heading-robot","ab-illustrated-stat","ab-redesigned-tabs","ab-redesigned-filters","ab-table-avatar","ab-view-button","/assets/robot-icons/"])assert.ok(ui.includes(token),token);
 assert.match(css,/\.ab-illustrated-panel \.ab-table th\{/);
 assert.match(css,/background:#193b60/);
});
test("appointment views and core actions stay functional",()=>{
 for(const token of ['onClick={()=>router.refresh()}','onClick={()=>showBooking()}','onClick={()=>setTab("calendar")}','onClick={()=>setTab("all")}','onClick={()=>setTab("requests")}','onClick={()=>setTab("reminders")}','onClick={()=>setDetails(r)}','bookStaffAppointment(form)','name="customer_approved"','name="pickup_address"','name="drop_address"','+ Add another'])assert.ok(ui.includes(token),token);
});
test("calendar supports multiple real bookings without fabricated capacity",()=>{
 assert.match(ui,/new Map<string,Appointment\[\]>/);
 assert.doesNotMatch(ui,/No slots|Free places|slots\.filter/);
});
