import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/workflow-manager.tsx","utf8");
const css=readFileSync("src/app/(portal)/callbacks/callback-redesign.css","utf8");
test("Callbacks identity, search and actions share the toolbar inside the register",()=>{
 const panel=ui.indexOf('className={"crm-operations"');
 const header=ui.indexOf('className="crm-ops-toolbar crm-callback-register-toolbar"');
 const table=ui.indexOf('<div className="tablewrap"><table className={appointmentDesign?');
 assert.ok(panel>0&&header>panel&&table>header);
 const toolbar=ui.slice(header,ui.indexOf("</header>",header));
 for(const name of ["crm-callback-page-identity","crm-callback-search","crm-callback-toolbar-actions","crm-callback-page-new"])assert.ok(toolbar.includes(name),name);
 assert.ok(toolbar.indexOf("crm-callback-page-identity")<toolbar.indexOf("crm-callback-search"));
 assert.ok(toolbar.indexOf("crm-callback-search")<toolbar.indexOf("crm-callback-toolbar-actions"));
 assert.match(toolbar,/<h1>Callbacks<\/h1>/);
 assert.match(toolbar,/width=\{36\} height=\{36\}/);
 assert.match(toolbar,/aria-label="Search records"/);
 assert.match(toolbar,/aria-label="Filter status"/);
 assert.doesNotMatch(ui,/className="crm-callback-page-header"/);
 assert.match(ui,/\{kind!=="callbacks"&&!appointmentDesign&&<div className="crm-ops-heading">/);
 assert.match(css,/\.crm-callback-page-art\{[^}]*width:36px;height:36px/);
 assert.match(css,/\.crm-callback-register-toolbar \.crm-callback-search\{[^}]*max-width:320px/);
 assert.match(css,/\.crm-callback-toolbar-actions\{[^}]*margin-left:auto/);
 assert.match(css,/\.crm-callback-register-toolbar \.crm-callback-toolbar-actions select\{[^}]*width:140px/);
 assert.match(css,/@media\(max-width:550px\)/);
});
test("New Callback keeps existing workflow form and role enforcement",()=>{
 assert.match(ui,/canManage\?<button type="button" className="crm-callback-page-new"/);
 assert.match(ui,/setOpen\(v=>!v\)/);
 assert.match(ui,/\{open&&canManage&&<div className=/);
 assert.match(ui,/className=\{appointmentDesign\|\|kind==="callbacks"\?"crm-ops-form crm-appointment-create-form":"crm-ops-form"\} action=\{submit\}/);
 assert.doesNotMatch(ui,/className="crm-cb-kpis"/); // KPI cards were intentionally removed.
 assert.match(ui,/aria-label="Filter status"/); // Existing filter remains available.
 assert.match(ui,/<table className=\{appointmentDesign\?"crm-ops-table crm-appointment-requests-table":"crm-ops-table"\}/);
 assert.match(ui,/createWorkflow\(form\)/);
});
