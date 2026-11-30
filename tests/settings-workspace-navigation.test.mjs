import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("src/app/(portal)/settings/settings-directory.tsx","utf8");
test("workspace preferences is between security and billing and has its own panel",()=>{
 assert.match(source,/id:"security"[^\n]*id:"workspace"[^\n]*id:"billing"/);
 assert.equal((source.match(/id="workspace-preferences-settings"/g)||[]).length,1);
 assert.match(source,/section==="workspace"\?<div id="workspace-preferences-settings"/);
 assert.match(source,/!canManageAccount&&<nav className="settings-ref-sidebar settings-ref-workspace-local-nav"/);
});
