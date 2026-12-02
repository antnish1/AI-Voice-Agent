import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const user=readFileSync("src/app/(portal)/users/unified-directory.css","utf8");
const agent=readFileSync("src/app/(portal)/agents/agents-directory.css","utf8");
test("latest scoped artwork rules set headers to 80px and KPI robots to 64px",()=>{
 assert.match(user,/\.it-user-title \.user-reference-robot\{[\s\S]*?width:80px!important/);
 assert.match(user,/\.it-user-stats article>\.user-reference-robot\{[\s\S]*?width:64px!important/);
 assert.match(agent,/\.agent-hero-icon \.reference-robot-summary-icon\{[\s\S]*?width:80px!important/);
 assert.match(agent,/\.agent-stat-icon \.reference-robot-summary-icon\{[\s\S]*?width:64px!important/);
});
test("both pages reset masking and blending in final overrides",()=>{
 for(const css of [user,agent]){
  assert.match(css.slice(-3200),/mix-blend-mode:normal!important/);
  assert.match(css.slice(-3200),/mask-image:none!important/);
  assert.match(css.slice(-3200),/filter:none!important/);
 }
});
