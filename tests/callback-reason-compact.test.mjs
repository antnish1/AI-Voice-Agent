import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/workflow-manager.tsx","utf8");
const css=readFileSync("src/app/(portal)/callbacks/callback-redesign.css","utf8");
test("Callback Reason uses a two-line preview and a wider column without widening the table",()=>{
 assert.match(css,/width:25%;text-align:left!important/);
 assert.match(css,/-webkit-line-clamp:2/);
 assert.match(css,/tbody tr\{height:62px\}/);
 assert.match(css,/table-layout:fixed/);
 assert.match(ui,/<CallbackReason reason=\{callbackTable\?\.\[r.id\]\?\.callback_reason\?\?"—"\}/);
});
test("Only overflowing reasons get a full-text, keyboard-dismissible native dialog",()=>{
 assert.match(ui,/scrollHeight>node.clientHeight\+1/);
 assert.match(ui,/ResizeObserver\(measure\)/);
 assert.match(ui,/\{overflow&&<button type="button" className="crm-cb-reason-more"/);
 assert.match(ui,/dialog.current\?\.showModal\(\)/);
 assert.match(ui,/<div className="crm-cb-reason-full">\{reason\}<\/div>/);
 assert.match(ui,/dialog.current\?\.close\(\)/);
 assert.match(css,/white-space:pre-wrap;overflow-wrap:anywhere/);
});
