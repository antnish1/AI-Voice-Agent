import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/customers/customers-directory.tsx","utf8");
test("grid and list customer initials use the same five solid avatar colour classes",()=>{
 const grid=ui.match(/customers\.map\(\(c,i\)=>\<article[^\n]+?customers-mini-avatar customers-list-avatar color-"\+\(i%5\)/);
 const list=ui.match(/customers\.map\(\(c,i\)=>\<tr[^\n]+?customers-list-avatar color-"\+\(i%5\)/);
 assert.ok(grid,"grid avatar should use list colour class by displayed row index");
 assert.ok(list,"list avatar should retain its existing colour palette");
 assert.ok(!ui.includes('customer-card-avatar-"+customerAvatarTone'));
});
