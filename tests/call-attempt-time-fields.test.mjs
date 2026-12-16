import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const source=readFileSync(new URL("../src/lib/sarvam/attempt-timestamp.ts",import.meta.url),"utf8");
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {attemptTimeFields}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
test("unsuccessful calls retain independent dialing time in UTC",()=>{
 for(const status of ["busy","no_answer","failed"]){
  assert.deepEqual(attemptTimeFields({connectivity_status:status,attempted_at:"Dec 01, 2026, 02:15:00 PM",start_datetime:null,end_datetime:null}),{attempted_at:"2026-12-01T08:45:00.000Z"});
 }
});
test("connected calls retain all valid timestamps",()=>{
 assert.deepEqual(attemptTimeFields({connectivity_status:"connected",attempted_at:"2026-12-01T08:45:00Z",start_datetime:"2026-12-01T08:45:02Z",end_datetime:"2026-12-01T08:46:00Z"}),{attempted_at:"2026-12-01T08:45:00.000Z",started_at:"2026-12-01T08:45:02.000Z",ended_at:"2026-12-01T08:46:00.000Z"});
});
test("invalid or missing fields never overwrite verified times or use sync date",()=>{
 assert.deepEqual(attemptTimeFields({attempted_at:"invalid",start_datetime:null,end_datetime:null,last_synced_at:"2026-12-02T00:00:00Z"}),{});
});
test("scheduled sync applies mapping before persisting regardless of call status",()=>{
 const route=readFileSync(new URL("../src/app/api/cron/sarvam-sync/route.ts",import.meta.url),"utf8");
 assert.match(route,/const times=attemptTimeFields\(a\)/);
 assert.match(route,/\.\.\.times,last_synced_at/);
 assert.match(route,/if\(!times\.attempted_at\)missingAttemptTime\+\+/);
});
