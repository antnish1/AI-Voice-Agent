import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("src/app/(portal)/settings/settings-directory.tsx","utf8");
test("advanced workspace controls are mounted once within Workspace Settings, not Profile",()=>{
 assert.equal((source.match(/id="workspace-advanced-settings"/g)||[]).length,1);
 assert.match(source,/id="workspace-advanced-settings" className="settings-workspace-advanced-merged"/);
 assert.match(source,/section==="workspace"\?<div className="settings-workspace-unified"/);
 assert.doesNotMatch(source,/section==="advanced"\?<div id="workspace-advanced-settings"/);
});
test("personal workspace settings remain accessible without granting administrator sections",()=>{
 assert.match(source,/!canManageAccount&&<nav className="settings-ref-sidebar settings-ref-workspace-local-nav"/);
 assert.match(source,/item.id==="profile"\|\|item.id==="workspace"\|\|item.id==="voice"/);
 assert.doesNotMatch(source,/id:"advanced",label:"Advanced Settings"/);
});
