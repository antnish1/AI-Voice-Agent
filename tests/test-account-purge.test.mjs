import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const ui=read("src/app/(portal)/users/user-management.tsx");
const edge=read("supabase/functions/it-user-management/index.ts");
const sql=read("supabase/migrations/20261216060000_test_account_purge.sql");
test("purge is separate from protected normal deletion",()=>{
 assert.match(ui,/DELETE ALL DATA/);assert.match(ui,/!dependencies\|\|!purgeAllowed/);
 assert.match(edge,/if\(dependencies.data.length\)return json/);
 assert.match(edge,/body.confirm!=="DELETE ALL DATA"/);
 assert.match(edge,/user.id!==IT_ID/);
});
test("purge checks shared references and restricts SQL access",()=>{
 assert.match(sql,/Shared campaign references/);assert.match(sql,/Shared business references/);
 assert.match(sql,/service_role/);assert.match(sql,/revoke all on function/);
 assert.match(sql,/where created_by=target_user/);
 assert.doesNotMatch(sql,/delete from (public.customers|storage.objects|public.crm_contact_suppressions)/i);
});
test("storage API runs before scoped transaction and hard Auth deletion",()=>{
 const start=edge.indexOf('if(body.action==="purge-test-preview"');
 const end=edge.indexOf('if(["account-dependencies"',start);
 const branch=edge.slice(start,end);
 assert.ok(branch.indexOf("updateUserById")<branch.indexOf(".remove("));
 assert.ok(branch.indexOf(".remove(")<branch.indexOf("execute_purge:true"));
 assert.ok(branch.indexOf("execute_purge:true")<branch.indexOf("deleteUser(id,false)"));
});
