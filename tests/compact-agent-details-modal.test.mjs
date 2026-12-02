import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const component=readFileSync("src/app/(portal)/agents/agents-directory.tsx","utf8");
const css=readFileSync("src/app/(portal)/agents/agents-directory.css","utf8");
const modal=component.slice(component.indexOf("function ConfiguredAgentDetails("),component.indexOf("function AgentArtwork("));
test("Agent Details moves Copy All into header and Sarvam below, removing only header X",()=>{
 const header=modal.slice(modal.indexOf("<header className="),modal.indexOf("</header>")+9);
 assert.match(header,/configured-agent-copy-all/);
 assert.ok(modal.indexOf("configured-agent-summary")>modal.indexOf("</header>"));
 assert.doesNotMatch(modal,/<button[^>]+configured-agent-x/);
 assert.match(modal,/onClick=\{onClose\}>Close/);
 assert.match(modal,/onCancel=\{e=>\{e.preventDefault\(\);onClose\(\);\}\}/);
 assert.match(modal,/if\(e.target===e.currentTarget\)onClose\(\)/);
});
test("Agent names are visually truncated and full copy remains",()=>{
 assert.match(modal,/title=\{agent.name\}/);
 assert.match(modal,/configured-agent-name/);
 assert.match(modal,/title=\{agent.description\}/);
 assert.match(css,/configured-agent-name\{[^}]*text-overflow:ellipsis/);
 assert.match(modal,/copy\(all,"all"\)/);
});
