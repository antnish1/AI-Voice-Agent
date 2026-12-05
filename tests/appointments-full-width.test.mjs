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
