import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const pageView=readFileSync("src/app/(portal)/callbacks/page.tsx","utf8");
const ui=readFileSync("src/app/(portal)/workflow-manager.tsx","utf8");
const page=readFileSync("src/app/(portal)/callbacks/page-data.ts","utf8");
const css=readFileSync("src/app/(portal)/callbacks/callback-redesign.css","utf8");
test("Callbacks includes five selected fields and no fabricated vehicle or call values",()=>{
 const headings=["Registration No.","Vehicle Model","Callback Reason","Last Called","Next Callback"];
 for(const heading of headings)assert.ok(ui.includes("<th>"+heading+"</th>"),heading);
 for(const key of ["registration_number","vehicle_model","callback_reason","last_called","next_callback"])assert.ok(ui.includes("callbackTable?.[r.id]?."+key),key);
 assert.match(ui,/callbackTable\?:Record<string,CallbackTableDetails>/);
 assert.match(ui,/colSpan=\{appointmentDesign\?7:kind==="callbacks"\?11:5\}/);
});
test("callback metadata is linked and scoped to dealership, not guessed by phone",()=>{
 assert.match(page,/source_call_record_id/);
 assert.match(page,/\.from\("voice_call_records"\)/);
 assert.match(page,/call\?\.dealership_id===cb.dealership_id/);
 assert.match(page,/p\.dealership_id===cb.dealership_id/);
 assert.match(page,/appointmentVehicleData\(cb,prospects\.filter/);
 assert.match(page,/callback_reason:cb.notes\?\.trim\(\)\|\|"—"/);
 assert.match(page,/next_callback:customerPreferredCallbackAt\(cb\)/);
 assert.match(pageView,/callbackTable=\{callbackTable\}/);
 assert.match(css,/overflow-x:auto/);
});
