import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const root="src/app/(portal)/";
const appointments=readFileSync(root+"appointments/booking-console.tsx","utf8");
const workflow=readFileSync(root+"workflow-manager.tsx","utf8");
const reminders=readFileSync(root+"booking-operations.tsx","utf8");
const css=readFileSync(root+"appointments/appointment-ledger.css","utf8");
const scoped=css.slice(css.lastIndexOf("/* Unified appointment toolbar geometry"));
test("all appointment tabs reuse the same search field shape without changing their filter logic",()=>{
 assert.match(appointments,/tab!=="requests"&&tab!=="reminders"&&<div className="ab-filters ab-redesigned-filters">/);
 assert.match(appointments,/className="ab-search-field"/);
 assert.match(workflow,/className="crm-ops-toolbar"><label className="ab-search-field"><span aria-hidden="true">⌕<\/span>/);
 assert.match(reminders,/className="bo-filters"><label className="ab-search-field"><span aria-hidden="true">⌕<\/span>/);
 assert.match(workflow,/value=\{requestGroup\}/);
 assert.match(workflow,/value=\{filter\}/);
 assert.match(reminders,/value=\{status\}/);
 assert.match(reminders,/bo-reminder-driver-link/);
});
test("Requests and Reminders toolbar matches All Appointments dimensions and spacing",()=>{
 assert.match(scoped,/gap:10px!important/);
 assert.match(scoped,/height:39px!important;min-height:39px!important/);
 assert.match(scoped,/min-height:39px!important;height:39px!important/);
 assert.match(scoped,/border-radius:10px!important/);
 assert.match(scoped,/padding:8px 10px 8px 35px!important/);
 assert.match(scoped,/@media\(max-width:650px\)/);
});
test("requests table uses narrow outer gutters, centered Customer header only, and preserves actions",()=>{
 assert.match(scoped,/padding:5px 6px 8px!important/);
 assert.match(scoped,/\.crm-appointment-requests>\.tablewrap/);
 assert.match(scoped,/\.crm-ops-table thead tr>th:first-child/);
 assert.match(scoped,/text-align:center!important;vertical-align:middle!important/);
 assert.match(workflow,/<th>Customer Name<\/th><th>Mobile Number<\/th><th>Booking Ref\.<\/th>/);
 assert.match(workflow,/crm-appointment-person/);
 assert.match(workflow,/crm-appointment-add-inline/);
});
