import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/(portal)/customers/customers-reference.css","utf8");
const ui=readFileSync("src/app/(portal)/customers/customers-directory.tsx","utf8");
test("empty customer table fills the available viewport and centers only the empty row",()=>{
 const scoped=css.slice(css.indexOf("/* Empty customer register:"));
 assert.match(scoped,/\.tablewrap:has\(\.customers-ref-empty\)\{\s*display:grid;grid-template-rows:minmax\(280px,1fr\)/);
 assert.match(scoped,/\.tablewrap:has\(\.customers-ref-empty\)>\.customers-records-table\{\s*height:100%/);
 assert.match(scoped,/\.customers-records-table:has\(\.customers-ref-empty\)>thead\{\s*height:1px/);
 assert.match(scoped,/td\.customers-ref-empty\{\s*vertical-align:middle!important/);
 assert.match(scoped,/position:sticky;left:0;width:min\(100%,calc\(100cqw - 26px\)\)/);
 assert.match(ui,/!customers.length&&<tr><td colSpan=\{9\} className="customers-ref-empty"/);
 assert.match(ui,/<footer className="customers-pagination">/);
});
