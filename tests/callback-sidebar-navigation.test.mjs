import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const pageView=readFileSync("src/app/(portal)/callbacks/page.tsx","utf8");
const shell=readFileSync(new URL("../src/components/shell.tsx",import.meta.url),"utf8");
const top=readFileSync(new URL("../src/components/top-menu-navigation.tsx",import.meta.url),"utf8");
const callbacks=readFileSync(new URL("../src/app/(portal)/callbacks/page-data.ts",import.meta.url),"utf8");

test("Callbacks is an independent main sidebar and top menu destination",()=>{
 assert.match(shell,/\{name:"Callbacks",url:"\/callbacks",icon:"callback"\}/);
 assert.ok(shell.indexOf('name:"Callbacks",url:"/callbacks"')>shell.indexOf('name:"Appointments",url:"/appointments"'));
 assert.ok(shell.indexOf('name:"Callbacks",url:"/callbacks"')<shell.indexOf('name:"Reports",url:"/reports"'));
 assert.match(shell,/<TopMenuNavigation/);
 assert.doesNotMatch(shell,/dealershipHiddenRoutes=new Set\(\[[^\]]*"\/callbacks"/);
});
test("Callbacks route remains linked to authenticated dealership-scoped data",()=>{
 assert.match(callbacks,/requireMembership\(\)/);
 assert.match(callbacks,/\.eq\("dealership_id",membership\.dealership_id\)/);
 assert.match(pageView,/WorkflowManager kind="callbacks"/);
 assert.match(top,/link\("Callbacks","Manage genuine callback requests","\/callbacks","callback"\)/);
});
