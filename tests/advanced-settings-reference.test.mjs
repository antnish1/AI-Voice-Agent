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
 assert.ok(ui.includes('health?.database==="Reachable"'));
 assert.ok(ui.includes("Sarvam, telephony and webhook live health are not tested by this check."));
});

test("Only Keyboard Shortcuts starts collapsed",()=>{
 assert.match(ui,/defaultOpen=true/);
 assert.match(ui,/useState\(defaultOpen\)/);
 assert.match(ui,/<AdvancedSection title="Keyboard Shortcuts"[^>]*defaultOpen=\{false\}/);
 assert.equal((ui.match(/defaultOpen=\{false\}/g)||[]).length,1);
 for(const title of ["Workspace Tools","System Health","Connection Check"]){
  const tag=ui.match(new RegExp('<AdvancedSection title="'+title+'"[^>]*>'))?.[0];
  assert.ok(tag,title);
  assert.doesNotMatch(tag,/defaultOpen=/);
 }
 assert.match(ui,/onClick=\{\(\)=>setOpen\(v=>!v\)\}/);
});
test("Settings content stretches without changing navigation grid or modal sizing",()=>{
 const layout=readFileSync("src/app/(portal)/settings/dealership-layout.css","utf8");
 assert.match(css,/\.settings-ref-advanced-panel\{[^}]*align-self:stretch;width:100%;min-width:0;box-sizing:border-box/);
 assert.match(layout,/\.settings-ref>\.settings-ref-layout\{width:100%;min-width:0;max-width:100%/);
 assert.match(layout,/\.settings-ref \.settings-ref-main\{width:100%;max-width:100%;min-width:0;align-items:stretch/);
 assert.match(layout,/\.settings-ref-main>:is\(\.settings-ref-profile-card,\.settings-ref-other-panel,\.settings-ref-card-grid,\.settings-voice-tab\)\{width:100%;max-width:100%/);
});

test("Advanced Settings removes static secondary descriptions but preserves operational health detail",()=>{
 for(const copy of [
  "Customize the workspace experience and appearance.",
  "Quick actions to help you work more efficiently.",
  "View the current status of your browser and environment.",
  "Verify your network and application connectivity.",
  "Set the accent colour used across the application.",
  "Open the application in fullscreen mode.",
  "Accent saved on this device. Connection checks run only on demand.",
  "Run a check to verify database connectivity."
 ])assert.ok(!ui.includes(copy),copy);
 assert.doesNotMatch(ui,/description=|<small>\{description\}<\/small>/);
 assert.match(ui,/<span className="frontier-advanced-title"><strong>\{title\}<\/strong><\/span>/);
 for(const detail of ["Browser {online?","Browser offline","Database: ","Last recorded call sync: ","Sarvam, telephony and webhook live health are not tested by this check.","Last checked: ","{error}"])
  assert.ok(ui.includes(detail),detail);
 assert.match(css,/\.frontier-advanced-card-head\{min-height:42px;padding-block:6px\}/);
});
