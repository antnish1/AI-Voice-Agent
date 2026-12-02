import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const components=[
 ["src/app/(portal)/users/user-robot-artwork.tsx",["voice-laptop","modules","users","team","security"]],
 ["src/app/(portal)/agents/agents-robot-artwork.tsx",["voice-workstation","voice-agent","laptop","idle-agent","active-agent"]],
];
test("Users and Agents reference original PNG artwork without sprite cropping",()=>{
 for(const [path,names] of components){
  const source=readFileSync(path,"utf8");
  assert.match(source,/import Image from "next\/image"/);
  assert.match(source,/unoptimized style=\{\{objectFit:"contain"\}\}/);
  assert.doesNotMatch(source,/<svg|robots-reference\.webp/);
  for(const name of names)assert.ok(source.includes("/assets/robot-icons/"+name+".png"));
 }
});
test("artwork preparation copies original PNG bytes without re-encoding",()=>{
 const source=readFileSync("scripts/prepare-artwork.mjs","utf8");
 assert.ok(source.includes("archive('robot_icons_transparent.zip')"));
 assert.ok(source.includes("await writeFile(join(robotTarget,name+'.png'),data)"));
});
