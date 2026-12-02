import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,statSync} from "node:fs";
const components=[
 ["src/app/(portal)/users/user-robot-artwork.tsx",["header","dealerships","users","active","permission"],"users"],
 ["src/app/(portal)/agents/agents-robot-artwork.tsx",["hero","total","configured","draft","deployed"],"agents"],
];
test("Users and Agents render uploaded full-resolution image assets directly, without SVG sprite crops",()=>{
 for(const [path,kinds,prefix] of components){
  const source=readFileSync(path,"utf8");
  assert.match(source,/import Image from "next\/image"/);
  assert.match(source,/width=\{450\} height=\{420\}/);
  assert.match(source,/unoptimized style=\{\{objectFit:"contain"\}\}/);
  assert.doesNotMatch(source,/<svg|<image|robots-reference\.webp|\bpos\[/);
  for(const kind of kinds){
   const isAgentHero=prefix==="agents"&&kind==="hero";
   const asset=isAgentHero?"agents-conversation-robot.jpeg":`${prefix}-${kind}.webp`;
   const filename=`public/assets/artwork/${asset}`;
   assert.ok(source.includes(`/assets/artwork/${asset}`),`missing mapping ${kind}`);
   assert.ok(statSync(filename).size>=15000,`asset should be individually high-resolution: ${filename}`);
   const header=readFileSync(filename).subarray(0,12);
   if(isAgentHero){
    assert.equal(header.subarray(0,3).toString("hex"),"ffd8ff");
   }else{
    assert.equal(header.toString("ascii",0,4),"RIFF");
    assert.equal(header.toString("ascii",8,12),"WEBP");
   }
  }
 }
});
