import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/users/user-management.tsx","utf8");
const css=readFileSync("src/app/(portal)/users/unified-directory.css","utf8");
const modal=ui.slice(ui.indexOf('<dialog ref={dealerActionDialog}'),ui.indexOf('<dialog ref={dialogRef}'));
test("dealer action modal is compact and preserves typed confirmations and handlers",()=>{
 assert.match(modal,/it-dealer-action-dialog/);
 assert.match(modal,/it-dealer-edit-panel/);
 assert.match(modal,/it-dealer-disable-panel/);
 assert.match(modal,/it-dealer-modal-close/);
 assert.equal((modal.match(/onSubmit=\{saveDealerAction\}/g)||[]).length,2);
 assert.match(modal,/dealerConfirm!==\(dealerMode==="delete"/);
 assert.match(modal,/it-dealer-delete-warning/);
 assert.match(modal,/disabled=\{pending\}/);
});
test("action colours are scoped; edit blue, disable amber, delete deep-red, enable green",()=>{
 for(const color of ["#2563eb","#b77913","#c62828","#087f69"])assert.ok(css.includes("--dealer-tone:"+color));
 assert.match(css,/width:min\(520px,calc\(100vw - 24px\)\)/);
 assert.match(css,/width:min\(440px,calc\(100vw - 24px\)\)/);
 assert.match(css,/height:36px!important/);
});
