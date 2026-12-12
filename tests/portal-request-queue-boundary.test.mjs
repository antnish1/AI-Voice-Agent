import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync("src/app/(portal)/"+p,"utf8");
test("pickup request data is authorized on the server and only display fields reach the client",()=>{
 const loader=read("sarvam-request-data.ts"),ui=read("sarvam-request-queue.tsx"),page=read("pickup-drop/page-data.ts");
 assert.match(loader,/import "server-only"/);
 assert.match(loader,/await requireMembership\(\)/);
 assert.match(loader,/\.eq\("dealership_id",membership.dealership_id\)/);
 assert.doesNotMatch(loader,/return \[\{\.\.\.r/);
 assert.match(ui,/^"use client"/);
 assert.match(ui,/import type \{loadSarvamRequests\}/);
 assert.doesNotMatch(ui,/requireMembership|@\/lib\/auth/);
 assert.match(page,/await loadSarvamRequests\("pickup-drop"\)/);
});
