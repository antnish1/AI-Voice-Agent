import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("src/app/(portal)/settings/settings-directory.tsx","utf8");
test("advanced workspace controls render only in Advanced Settings, not Profile",()=>{
 assert.equal((source.match(/id="workspace-advanced-settings"/g)||[]).length,1);
 assert.match(source,/section==="advanced"\?<div id="workspace-advanced-settings"\/>/);
 assert.doesNotMatch(source,/<h3>Advanced Workspace Tools<\/h3>/);
});
test("personal advanced preferences remain available without granting admin sections",()=>{
 assert.match(source,/!canManageAccount&&<nav className="settings-ref-sidebar settings-ref-workspace-local-nav"/);
 assert.match(source,/item.id==="profile"\|\|item.id==="workspace"\|\|item.id==="advanced"\|\|item.id==="voice"/);
});
