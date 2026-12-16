import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/(portal)/appointments/appointment-ledger.css","utf8");
const shell=readFileSync("src/app/portal-compact.css","utf8");
test("appointments stretch across the CRM flex-column workspace",()=>{
 assert.match(shell,/\.crm-app \.crm-main\.ref-main\{flex:1;display:flex;flex-direction:column;min-width:0\}/);
 assert.match(css,/\.crm-app \.crm-main\.ref-main \.ab\{[^}]*width:100%;max-width:none;min-width:0;align-self:stretch;margin:0/);
 assert.doesNotMatch(css,/(?:^|\n)\.ab\{[^}]*max-width:1600px/);
});

test("All Appointments register and table fill the workspace with compact gutters",()=>{
 const scoped=css.slice(css.lastIndexOf("/* All Appointments register:"));
 assert.match(scoped,/\.ab\[data-appointment-view="all"\]\{[^}]*width:100%;max-width:none[^}]*padding-inline:8px!important/);
 assert.match(scoped,/\.ab\[data-appointment-view="all"\]>\.ab-illustrated-panel\{[^}]*width:100%;max-width:none[^}]*align-self:stretch/);
 assert.match(scoped,/\.ab-paginated-table\{[^}]*width:100%;max-width:100%[^}]*padding-inline:6px!important/);
 assert.match(scoped,/\.ab-appointments-expanded\{[^}]*width:100%;max-width:none/);
 assert.match(css,/\.ab-appointments-expanded:has\(\.ab-dealership-heading\)\{min-width:1180px\}/);
 assert.match(css,/\.ab-paginated-table\{[^}]*overflow-x:auto!important;overflow-y:hidden!important/);
});
