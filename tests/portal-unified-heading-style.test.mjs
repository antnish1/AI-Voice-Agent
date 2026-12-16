import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
const css=readFileSync("src/app/portal-page-headings.css","utf8");
const layout=readFileSync("src/app/layout.tsx","utf8");
test("portal loads Reports-sized main heading tokens scoped to page headers",()=>{
 assert.match(layout,/import "\.\/portal-page-headings\.css"/);
 for(const token of ["--portal-heading-font:21px","--portal-heading-icon:36px","--portal-heading-gap:8px","min-height:52px","font-weight:750!important"])assert.ok(css.includes(token),token);
 for(const token of ["dashboard-reference","fc-campaign-page","calllogs-reference","crm-callback-redesign","ab-heading-identity","bo-redesign-title","it-user-heading","approvals-hero","pd-hero","docs-hero","settings-ref-other-heading"])assert.ok(css.includes(token),token);
 assert.doesNotMatch(css,/\.crm-app h1\{|\.crm-app h2\{/);
});
test("Customers and Agents gain compact main titles and keep their existing banners",()=>{
 for(const [p,title,img] of [["customers/customers-directory.tsx","Customers","/assets/artwork/users-users.webp"],["agents/agents-directory.tsx","AI Agents","/assets/artwork/agents-total.webp"]]){
  const ui=readFileSync("src/app/(portal)/"+p,"utf8");
  assert.ok(ui.includes('className="portal-standard-heading"'));
  assert.ok(ui.includes("<h1>"+title+"</h1>"));
  assert.ok(ui.includes(img));assert.ok(existsSync("public"+img));
 }
 const agents=readFileSync("src/app/(portal)/agents/agents-directory.tsx","utf8");assert.ok(agents.includes("agent-dealership-banner"));
});
test("Dashboard retains greeting and uses tracked icon without changing actions",()=>{
 const ui=readFileSync("src/app/(portal)/dashboard/page.tsx","utf8");
 assert.ok(ui.includes("{greeting}, <strong>{userName}!</strong>"));
 assert.ok(ui.includes('className="portal-dashboard-heading-art"'));
 assert.ok(ui.includes("Create Campaign"));
 assert.ok(existsSync("public/assets/artwork/users-header.webp"));
});
