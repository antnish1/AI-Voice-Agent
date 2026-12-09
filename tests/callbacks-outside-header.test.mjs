import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/workflow-manager.tsx","utf8");
const css=readFileSync("src/app/(portal)/callbacks/callback-redesign.css","utf8");
test("Callbacks title and action sit outside white management panel",()=>{
 const header=ui.indexOf('className="crm-callback-page-header"');
 const panel=ui.indexOf('className={"crm-operations"');
 assert.ok(header>0&&panel>header);
 assert.match(ui,/kind==="callbacks"&&<header className="crm-callback-page-header"/);
 assert.match(ui,/<h1>Callbacks<\/h1>/);
 assert.match(ui,/className="crm-callback-page-new"/);
 assert.match(ui,/\{kind!=="callbacks"&&!appointmentDesign&&<div className="crm-ops-heading">/);
 assert.match(css,/\.crm-callback-page-header\{/);
 assert.match(css,/background:transparent;border:0;box-shadow:none/);
});
test("New Callback keeps existing workflow form and role enforcement",()=>{
 assert.match(ui,/canManage\?<button type="button" className="crm-callback-page-new"/);
 assert.match(ui,/setOpen\(v=>!v\)/);
 assert.match(ui,/\{open&&canManage&&<form className="crm-ops-form" action=\{submit\}>/);
 assert.doesNotMatch(ui,/className="crm-cb-kpis"/); // KPI cards were intentionally removed.
 assert.match(ui,/aria-label="Filter status"/); // Existing filter remains available.
 assert.match(ui,/className="crm-ops-table"/);
 assert.match(ui,/createWorkflow\(form\)/);
});
