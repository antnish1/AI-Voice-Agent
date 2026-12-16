import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/customers/customers-directory.tsx","utf8");
const css=readFileSync("src/app/(portal)/customers/customers-reference.css","utf8");
const prep=readFileSync("scripts/prepare-artwork.mjs","utf8");
test("Customer directory omits standalone artwork and KPI cards",()=>{
 const names=["welcome-team","contacts","audience","phone-call","task-schedule"];
 assert.equal(new Set(names).size,5);
 assert.doesNotMatch(ui,/className="customers-stats"/);
 assert.doesNotMatch(ui,/className="customers-ref-header"|customers-original-heading-robot|<h1>Customers<\/h1>/);
 for(const name of names)assert.ok(prep.includes(JSON.stringify(name)));
});
test("Customer heading is centered independently of identity cells",()=>{
 assert.ok(ui.includes('<th scope="col" className="customers-identity-heading"><span>Customer</span></th>'));
 assert.match(css,/th\.customers-identity-heading > span\{[^}]*text-align:center!important/);
 assert.ok(css.includes("td:first-child{text-align:left!important}"));
});
