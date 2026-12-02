import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const user=readFileSync("src/app/(portal)/users/unified-directory.css","utf8");
const agent=readFileSync("src/app/(portal)/agents/agents-directory.css","utf8");
test("Users header matches Reports at 56px, Agents header stays 80px, and KPI robots stay 64px",()=>{
 assert.match(user,/\.it-user-heading \.it-user-title \.user-reference-robot\{\s*width:56px!important/);
 assert.match(user,/\.it-user-stats \.it-user-summary>\.user-reference-robot\{[\s\S]*?width:64px!important/);
 assert.match(agent,/\.agent-hero-icon \.reference-robot-summary-icon\{[\s\S]*?width:80px!important/);
 assert.match(agent,/\.agent-stat-icon \.reference-robot-summary-icon\{[\s\S]*?width:64px!important/);
});
test("both pages reset masking and blending in final overrides",()=>{
 // Check the scoped artwork override itself, not the final N characters: unrelated
 // modal CSS may be appended later without changing robot artwork rendering.
 const userOverrides=user.slice(user.lastIndexOf("/* Full-size, clean robot artwork"));
 const agentMarker="/* Larger clean reference artwork";
 const agentStart=agent.lastIndexOf(agentMarker);
 const agentOverrides=agent.slice(agentStart,agent.indexOf("/* Compact Agent Details popup",agentStart)>agentStart?agent.indexOf("/* Compact Agent Details popup",agentStart):undefined);
 for(const css of [userOverrides,agentOverrides]){
  assert.match(css,/mix-blend-mode:normal!important/);
  assert.match(css,/mask-image:none!important/);
  assert.match(css,/filter:none!important/);
 }
});
