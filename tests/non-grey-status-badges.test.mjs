import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
const read=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("shared Incomplete status has a non-grey color",()=>{
 const s=read("src/lib/grouped-call-status.ts");
 assert.match(s,/"Incomplete":"#8054C9"/);
 assert.doesNotMatch(s,/"Incomplete":"#64748b"/);
});
test("campaign pending and no-answer status badges are not grey",()=>{
 const s=read("src/app/(portal)/campaigns/campaign-progress.css");
 for(const label of ["No Answer","Pending"]){
  const rule=s.match(new RegExp('\\.cp-call-record-badge\\[title="'+label+'"\\]\\{([^}]+)\\}'));
  assert.ok(rule,"missing "+label+" status rule");
  assert.doesNotMatch(rule[1],/#64748b|#94a3b8|#6b7280|#475569/i);
 }
});
test("unattempted customer badges use colored backgrounds",()=>{
 const s=read("src/app/(portal)/customers/customers-reference.css");
 assert.match(s,/customer-contact-unattempted\{background:#d58a20;color:#fff/);
});
