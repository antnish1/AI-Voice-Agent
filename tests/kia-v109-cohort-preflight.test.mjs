import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";

const schemaSource=readFileSync("src/lib/sarvam/agent-cohort-schemas.ts","utf8");
const launch=readFileSync("src/app/api/sarvam/launch/route.ts","utf8");
const review=readFileSync("src/app/(portal)/campaigns/campaign-review.tsx","utf8");

function loadSchemas(){
 const js=ts.transpileModule(schemaSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 Function("module","exports",js)(mod,mod.exports);
 return mod.exports.agentCohortSchemas["Conversatio-95f7d6e8-61a2"];
}

test("Kajal v65 and committed v109 have pinned provider field schemas",()=>{
 const s=loadSchemas();
 const v65=new Set(s[65]),v109=new Set(s[109]);
 assert.equal(v65.size,45);
 assert.equal(v109.size,56);
 for(const field of ["customer_phone","callback_context","callback_is_followup","customer_followup_target_date","last_service_date_spoken","next_service_due_date_spoken"]){
  assert.equal(v65.has(field),false,"v65 must reject "+field);
  assert.equal(v109.has(field),true,"v109 must accept "+field);
 }
 for(const field of ["customer_name","vehicle_model","last_service_date","next_service_due_date","warranty_terms_verified"])assert.equal(v65.has(field)&&v109.has(field),true);
});

test("committed Kajal v112 has the same 56 verified recipient variables as v109",()=>{
 const schemas=loadSchemas();
 assert.deepEqual([...schemas[112]].sort(),[...schemas[109]].sort());
 assert.equal(new Set(schemas[112]).size,56);
});

test("committed Kajal v114 has the same 56 verified recipient variables as v112",()=>{
 const schemas=loadSchemas();
 assert.deepEqual([...schemas[114]].sort(),[...schemas[112]].sort());
 assert.equal(new Set(schemas[114]).size,56);
});

test("Frontier KIA old and unknown Kajal versions are rejected before provider side effects",()=>{
 const start=launch.indexOf("const isKiaKajalRecipientBatch=");
 const old=launch.indexOf("if(isKiaKajalRecipientBatch&&version<109)");
 const unknown=launch.indexOf("if(isKiaKajalRecipientBatch&&!schema)");
 const reserve=launch.indexOf("frontvox_reserve_direct_launch");
 const create=launch.indexOf('sarvamPost(sarvamPath("campaigns")');
 assert.ok(start>launch.indexOf("prepareRecipients(csv"),"KIA recognition should use the screened payload");
 assert.ok(old>start&&unknown>old&&reserve>unknown&&create>reserve);
 assert.match(launch,/campaign\.dealership_id===process\.env\.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID/);
 assert.match(launch,/vehicle_manufacturer\?\?""/);
 assert.match(launch,/No Sarvam campaign was created/);
});

test("the CRM review screen explains the older global version and disables launch",()=>{
 assert.match(review,/const outdatedKiaVersion=/);
 assert.match(review,/voiceReady&&!outdatedKiaVersion/);
 assert.match(review,/outdatedKiaVersion&&<p role="alert"/);
 assert.match(review,/campaign-specific override before approval/);
});

test("campaign voice changes verify committed versions without accepting drafts",()=>{
 const actions=readFileSync("src/app/(portal)/campaigns/actions.ts","utf8");
 assert.match(actions,/\/versions"/);
 assert.match(actions,/\["committed","published","deployed"\]/);
 assert.match(actions,/v===version&&isCommitted/);
 assert.match(actions,/if\(!matches\(exact\)&&!matches\(versions,agentId\)\)/);
 assert.match(actions,/frontvox_save_campaign_voice/);
});
