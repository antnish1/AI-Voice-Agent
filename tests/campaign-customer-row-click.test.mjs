import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("src/app/(portal)/campaigns/campaign-call-records.tsx","utf8");
test("customer row click ignores nested controls but not its own role button",()=>{
 assert.match(source,/const control=e\.target instanceof Element\?e\.target\.closest\("button,a,input,select,textarea,\[role='button'\]"\):null/);
 assert.match(source,/if\(control&&control!==e\.currentTarget\)return;setSelected\(group\)/);
 assert.match(source,/onKeyDown=\{e=>\{if\(e\.target!==e\.currentTarget\)return/);
});
