import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/users/user-management.tsx","utf8");
const css=readFileSync("src/app/(portal)/users/unified-directory.css","utf8");
const backend=readFileSync("supabase/functions/it-user-management/index.ts","utf8");
test("dealership table has Set Password linked to a specific nonarchived user",()=>{
 assert.match(ui,/<th>Linked Users<\/th><th>Set Password<\/th><th>Action<\/th>/);
 assert.match(ui,/openDealerPassword\(d\)/);
 assert.match(ui,/users\.filter\(u=>u\.dealershipId===dealer\.id&&u\.accountState!=="archived"\)/);
 assert.match(ui,/if\(linked\.length===0\)return/);
 assert.match(ui,/if\(linked\.length===1\)\{openReset\(linked\[0\],"password"\);return;\}/);
 assert.match(ui,/u\.id===passwordAccountId&&u\.dealershipId===passwordDealer\?\.id/);
 assert.match(ui,/aria-labelledby="it-dealer-password-title"/);
 assert.match(ui,/onClick=\{selectDealerPasswordAccount\}/);
 assert.match(ui,/colSpan=\{8\}/);
});
test("uses existing privileged password reset, without introducing dealership-wide shared credentials",()=>{
 assert.match(ui,/openReset\(linked,"password"\)/);
 assert.match(ui,/call\(\{action:"reset",userId:account\.id/);
 assert.match(ui,/resetConfirm!=="RESET"/);
 assert.match(backend,/body\.action==="reset"/);
 assert.match(backend,/body\.confirm!=="RESET"/);
 assert.match(ui,/disabled=\{pending\|\|!users\.some\(u=>u\.dealershipId===d\.id&&u\.accountState!=="archived"\)\}/);
 assert.match(css,/\.it-dealer-set-password/);
});
