import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(new URL(path,import.meta.url),"utf8");
const migration=read("../supabase/migrations/20261212152500_voice_short_complaint_reference.sql");
const complaint=read("../src/app/api/voice/service-complaint/route.ts");
const sarvam=read("../src/lib/sarvam-crm-response.ts");
const referencePattern=/^(?:C[0-9]{5}|CMP-[A-Z0-9]{6,30})$/;

test("short reference is exactly C + five digits, while historic references are valid",()=>{
 assert.equal(referencePattern.test("C14526"),true);
 assert.equal(referencePattern.test("C10000"),true);
 assert.equal(referencePattern.test("C99999"),true);
 assert.equal(referencePattern.test("CMP-F75DB8096C"),true);
 for(const bad of ["C1234","C123456","CC4526","CABCDE","CMP-","", "CMP-GHI"]){
   assert.equal(referencePattern.test(bad),false,bad);
 }
});

test("database allocates six-character case refs for future complaints without renumbering history",()=>{
 assert.match(migration,/create sequence if not exists public\.frontvox_short_complaint_reference_seq/);
 assert.match(migration,/minvalue 10000 maxvalue 99999/);
 assert.match(migration,/start with 10000 no cycle/);
 assert.match(migration,/alter column reference set default/);
 assert.match(migration,/add column if not exists short_reference text/);
 assert.match(migration,/create unique index if not exists crm_service_complaints_short_reference_key/);
 assert.match(migration,/before insert on public\.crm_service_complaints/);
 assert.match(migration,/set short_reference=case when reference/);
 assert.match(migration,/\('C' \|\| nextval\('public\.frontvox_short_complaint_reference_seq'::regclass\)::text\)/);
 assert.match(migration,/where reference ~ '\^C\[0-9\]\{5\}\$'/);
 assert.match(migration,/owned by public\.crm_service_complaints\.reference/);
 assert.match(migration,/grant usage on sequence public\.frontvox_short_complaint_reference_seq to service_role/);
 assert.doesNotMatch(migration,/update\s+public\.crm_service_complaints\s+set\s+reference/i);
});

test("complaint update and Sarvam lookup accept short and historical case IDs",()=>{
 const accepted="/^(?:C[0-9]{5}|CMP-[A-Z0-9]{6,30})$/";
 assert.ok(complaint.includes(accepted+".test(reference)"),"PATCH needs both formats");
 assert.ok(complaint.includes("str(params.get(\"complaint_reference\")).toUpperCase()"),"GET canonicalizes case ID");
 assert.ok(sarvam.includes(accepted+".test(safe(body.complaint_reference))"),"Sarvam readback must accept both");
 assert.match(complaint,/spokenReference=str\(caseAlias\.short_reference\)/);
 assert.match(complaint,/complaint_reference:spokenReference/);
 assert.match(complaint,/complaint_reference:newest\.short_reference/);
 assert.match(complaint,/complaint_reference:caseRow\.short_reference/);
});
