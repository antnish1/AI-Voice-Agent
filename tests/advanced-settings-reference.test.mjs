import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/components/workspace-advanced.tsx","utf8");
const css=readFileSync("src/components/workspace-advanced.css","utf8");
test("Advanced Settings contains four collapsible reference sections without save or reset buttons",()=>{
 for(const name of ["Workspace Tools","Keyboard Shortcuts","System Health","Connection Check"])assert.ok(ui.includes('title="'+name+'"'));
 assert.match(ui,/aria-expanded=\{open\}/);
 assert.match(ui,/inert=\{!open\}/);
 assert.doesNotMatch(ui,/>\s*(?:Save(?: Changes)?|Reset)\s*</);
 assert.ok(css.includes("grid-template-rows:0fr"));
});
test("Existing accent autosave and fullscreen, shortcuts and on-demand health check remain intact",()=>{
 assert.ok(ui.includes("localStorage.setItem(key,accent)"));
 assert.ok(ui.includes("document.documentElement.dataset.workspaceAccent=accent"));
 assert.ok(ui.includes("document.documentElement.requestFullscreen()"));
 assert.ok(ui.includes('window.addEventListener("keydown",handle)'));
 assert.ok(ui.includes('fetch("/api/workspace-health"'));
 assert.ok(ui.includes('disabled={busy||!online}'));
 assert.ok(ui.includes('health.database==="Reachable"'));
 assert.ok(ui.includes("Sarvam, telephony and webhook live health are not tested by this check."));
});
