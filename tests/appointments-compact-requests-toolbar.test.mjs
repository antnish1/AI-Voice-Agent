import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/workflow-manager.tsx","utf8");
const css=readFileSync("src/app/(portal)/appointments/appointment-ledger.css","utf8");
test("Requests removes redundant heading but leaves other managers' headings intact",()=>{
 assert.match(ui,/\{kind!=="callbacks"&&!appointmentDesign&&<div className="crm-ops-heading">/);
 assert.doesNotMatch(ui,/>Appointment Requests<\/h2>/);
 assert.match(ui,/cfg\.label\+" Management"/);
});
test("Add Appointment is next to Total records group filter and preserves form",()=>{
 const start=ui.indexOf('<div className="crm-ops-toolbar">');
 const end=ui.indexOf('</div>',start);
 const toolbar=ui.slice(start,end);
 assert.ok(toolbar.includes('Total records ({counts.all})'));
 assert.ok(toolbar.includes('crm-appointment-add-inline'));
 assert.ok(toolbar.indexOf('Total records ({counts.all})')<toolbar.indexOf('crm-appointment-add-inline'));
 assert.match(toolbar,/appointmentDesign&&canManage&&<button/);
 assert.match(toolbar,/setOpen\(v=>!v\)/);
 assert.match(toolbar, /\+ Add Appointment/);
 assert.match(ui,/\{open&&canManage&&<div className=\{appointmentDesign\|\|kind==="callbacks"\?"crm-appointment-create-overlay"/);
 assert.match(ui,/className=\{appointmentDesign\|\|kind==="callbacks"\?"crm-ops-form crm-appointment-create-form":"crm-ops-form"\} action=\{submit\}/);
 assert.match(css,/\.crm-appointment-add-inline\{/);
});

test("Requests controls render in the shared tab header without duplicate toolbar",()=>{
 const consoleSource=readFileSync("src/app/(portal)/appointments/booking-console.tsx","utf8");
 assert.match(consoleSource,/tab==="requests"&&<div className="ab-request-toolbar-slot" ref=\{setRequestToolbarTarget\}/);
 assert.match(consoleSource,/cloneElement\(children,\{appointmentToolbarTarget:requestToolbarTarget\}\)/);
 assert.match(ui,/createPortal\(operationsToolbar,appointmentToolbarTarget\)/);
 assert.match(css,/\.ab-request-toolbar-slot \.crm-ops-toolbar\{[^}]*flex-wrap:nowrap/);
});

test("Appointment request status opens a native modal instead of an inline form",()=>{
 assert.match(ui,/appointmentDesign&&selected&&canManage&&dialog&&!dialog.open\)dialog.showModal\(\)/);
 assert.match(ui,/kind!=="callbacks"&&!appointmentDesign&&records.filter/);
 const dialog=ui.slice(ui.indexOf('<dialog key={r.id} ref={appointmentStatusDialog}'),ui.indexOf('</dialog>',ui.indexOf('<dialog key={r.id} ref={appointmentStatusDialog}')));
 for(const token of ['action={setStatus}','name="verified"','name="dealership_id"','name="id"','Workshop has confirmed this booking','Save status','dismissAppointmentStatus','role="alert"'])assert.ok(dialog.includes(token),token);
 assert.match(css,/\.crm-appointment-status-dialog\{position:fixed;inset:0;margin:auto/);
});
