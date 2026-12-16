import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/(portal)/callbacks/callback-redesign.css","utf8");
const ui=readFileSync("src/app/(portal)/workflow-manager.tsx","utf8");
const section=css.slice(css.indexOf("/* Callbacks: natural-height full-page directory"));
test("Callbacks uses natural page height and avoids nested vertical table scrolling",()=>{
 assert.match(section,/\.cb-reference\{[\s\S]*?height:auto;max-height:none;overflow:visible/);
 assert.match(section,/\.crm-callback-redesign\{[\s\S]*?height:auto/);
 assert.match(section,/\.tablewrap\{[\s\S]*?max-height:none;[\s\S]*?overflow:visible/);
 assert.match(section,/\.crm-ops-table\{[\s\S]*?width:100%;min-width:0;max-width:100%/);
 assert.match(section,/table-layout:fixed/);
 assert.match(section,/overflow-wrap:anywhere/);
 assert.match(section,/@media\(max-width:1199px\)/);
 assert.match(section,/overflow-x:auto;overflow-y:visible/);
 assert.match(section,/\.crm-callback-pagination\{/);
 assert.match(ui,/<\/tbody><\/table><\/div>\s*\{kind==="callbacks"&&<footer className="crm-callback-pagination"/);
});
test("New Callback keeps navy button styling over generic toolbar styles",()=>{
 assert.match(section,/button\.crm-callback-page-new\{\s*background:#193b60;color:#fff/);
 assert.match(ui,/canManage\?<button type="button" className="crm-callback-page-new"/);
});
test("Callbacks alone paginates the filtered list by ten, resets and clamps page",()=>{
 assert.match(ui,/const CALLBACK_PAGE_SIZE=10/);
 assert.match(ui,/Math\.ceil\(filtered\.length\/CALLBACK_PAGE_SIZE\)/);
 assert.match(ui,/Math\.min\(callbackPage,callbackPages\)/);
 assert.match(ui,/kind==="callbacks"\?filtered\.slice\(callbackOffset,callbackOffset\+CALLBACK_PAGE_SIZE\):filtered/);
 assert.match(ui,/visibleRecords\.map/);
 assert.match(ui,/setQuery\(e\.target\.value\);if\(kind==="callbacks"\)changeCallbackPage\(1\)/);
 assert.match(ui,/setFilter\(e\.target\.value\);if\(kind==="callbacks"\)changeCallbackPage\(1\)/);
 assert.match(ui,/<Pagination page=\{currentCallbackPage\} pages=\{callbackPages\}/);
 assert.match(ui,/filtered\.length\?callbackOffset\+1:0/);
});
