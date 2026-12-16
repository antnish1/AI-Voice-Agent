import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/customers/customers-directory.tsx","utf8");
const css=readFileSync("src/app/(portal)/customers/customers-reference.css","utf8");
test("Customers register replaces the standalone heading without an empty header",()=>{
 assert.doesNotMatch(ui,/className="customers-ref-header"|customers-original-heading-robot|<h1>Customers<\/h1>/);
 assert.match(ui,/<section className="customers-list-panel" aria-labelledby="customers-list-heading">/);
 assert.match(ui,/<h2 id="customers-list-heading"><Icon name="users" size=\{18\}\/> Customer List<\/h2>/);
 assert.match(css,/\.customers-reference:not\(\.customer-profile-portal-scope\)\{padding-top:0\}/);
 assert.match(css,/\.customers-reference>\.customers-list-panel\{margin-top:0\}/);
});
test("Customer register controls and records remain available",()=>{
 for(const token of ["Search customers...","Filter campaign","Filter dealership","List view","Grid view","Export","customers-records-table","<Pagination"])assert.ok(ui.includes(token),token);
});
