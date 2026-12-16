import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const base="src/app/(portal)/appointments/";
const ui=readFileSync(base+"booking-console.tsx","utf8");
const css=readFileSync(base+"appointment-ledger.css","utf8");
test("appointments use illustrated compact customer-style layout",()=>{
 for(const token of ["ab-illustrated-heading","ab-heading-robot","ab-redesigned-tabs","ab-redesigned-filters","ab-table-avatar","ab-customer-details-trigger","/assets/robot-icons/"])assert.ok(ui.includes(token),token);
 assert.match(css,/\.ab-illustrated-panel \.ab-table th\{/);
 assert.match(css,/background:#193b60/);
});
test("appointment views and core actions stay functional",()=>{
 for(const token of ['onClick={()=>showBooking()}','setTab("calendar")','setTab("all")','setTab("requests")','setTab("reminders")','onClick={()=>setDetails(r)}','bookStaffAppointment(form)','name="customer_approved"','name="pickup_address"','name="drop_address"','+ Add another'])assert.ok(ui.includes(token),token);
});
test("calendar supports multiple real bookings without fabricated capacity",()=>{
 assert.match(ui,/new Map<string,Appointment\[\]>/);
 assert.doesNotMatch(ui,/No slots|Free places|slots\.filter/);
});

test("Requests tab uses the matching illustrated design without changing other workflow pages",()=>{
 const page=readFileSync(base+"page.tsx","utf8");
 const manager=readFileSync("src/app/(portal)/workflow-manager.tsx","utf8");
 assert.match(page,/appearance="appointments"/);
 assert.doesNotMatch(page,/<details className="aw-manual-tools"/);
 assert.match(manager,/appointmentDesign=kind==="appointments"&&appearance==="appointments"/);
 assert.match(manager,/crm-appointment-requests/);
 for(const text of ["crm-appointment-person","crm-appointment-avatar","crm-ops-stats","crm-ops-toolbar","Update status","createWorkflow(form)","updateWorkflow(form)","workshop_confirmed"])assert.ok(manager.includes(text),text);
 for(const text of [".crm-appointment-requests .crm-ops-table thead th",".crm-appointment-requests .crm-ops-stats>div",".crm-appointment-avatar"])assert.ok(css.includes(text),text);
});

test("Appointments, Requests and Reminders omit unwanted copy and visible refresh buttons",()=>{
 const page=readFileSync(base+"booking-console.tsx","utf8");
 const manager=readFileSync("src/app/(portal)/workflow-manager.tsx","utf8");
 const booking=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
 for(const label of ["Customer appointments, with unlimited bookings at any future time.","India Standard Time","Refresh"])assert.ok(!page.includes(label),label);
 for(const label of ["Service appointments remain requests until the workshop confirms them.","Only genuine dealership callback requests are shown. AI callbacks are distinct from advisor tasks; automatic calling requires explicit server enablement and live consent checks."])assert.ok(!manager.includes(label),label);
 for(const label of ["Scheduled customer calls, delivery outcomes and exceptions in one queue.","Default reminder: 10:00 AM IST one day before appointment. Recent bookings are queued promptly.","These records track reminder obligations. Automatic Kajal reminder dialing uses a dedicated appointment-aware agent only when enabled for authorized contacts."])assert.ok(!booking.includes(label),label);
 // The shared toolbar is now split by workflow kind. Verify both guards.
 const callbackToolbar=manager.match(/\{kind==="callbacks"&&<header className="crm-ops-toolbar crm-callback-register-toolbar">[\s\S]*?<\/header>\}/)?.[0];
 const otherToolbar=manager.match(/const operationsToolbar=<div className="crm-ops-toolbar">[^\n]*<\/div>;/)?.[0];
 assert.match(manager,/\{kind!=="callbacks"&&\(appointmentDesign&&appointmentToolbarTarget\?createPortal\(operationsToolbar,appointmentToolbarTarget\):operationsToolbar\)\}/);
 assert.ok(callbackToolbar,"Callback toolbar must be independently scoped");
 assert.ok(otherToolbar,"Other workflow toolbar must exclude callbacks");
 assert.doesNotMatch(callbackToolbar,/>Refresh<\/button>/);
 assert.match(otherToolbar,/\{!appointmentDesign&&<button type="button" onClick=\{\(\)=>router\.refresh\(\)\}>Refresh<\/button>\}/);
});

test("Appointment Details popup follows reference design and preserves stored booking information",()=>{
 const ui=readFileSync(base+"booking-console.tsx","utf8");
 for(const token of ["ab-detail-dialog","ab-detail-header","ab-detail-identity","ab-detail-reference","ab-detail-rows","ab-detail-status","ab-detail-close-button","details.customer_name","details.mobile","details.booking_reference","details.status","details.pickup_address","details.drop_address","details.notes"])assert.ok(ui.includes(token),token);
 for(const token of [".ab-detail-header{",".ab-detail-identity{",".ab-detail-rows>div{",".ab-detail-footer{","@media(max-width:580px)"])assert.ok(css.includes(token),token);
 assert.match(ui,/onClick=\{\(\)=>setDetails\(null\)\}/);
 assert.match(ui,/role="dialog" aria-modal="true" aria-labelledby="ab-details-title"/);
});
