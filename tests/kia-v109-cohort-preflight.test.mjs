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

test("Frontier KIA older or unsupported Kajal contract is rejected before provider side effects",()=>{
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

test("campaign voice changes preserve exact verification for non-version-only settings",()=>{
 const actions=readFileSync("src/app/(portal)/campaigns/actions.ts","utf8");
 assert.match(actions,/\/versions"/);
 assert.match(actions,/\["committed","published","deployed"\]/);
 assert.match(actions,/v===version&&isCommitted/);
 assert.match(actions,/selfServiceKajalVersion/);
 assert.match(actions,/if\(!matches\(exact\)&&!matches\(versions,agentId\)\)/);
 assert.match(actions,/frontvox_save_campaign_voice/);
});

test("v118 matches the verified v109 56-field contract",()=>{
 const s=loadSchemas();assert.deepEqual([...s[118]].sort(),[...s[109]].sort());assert.equal(s[118].length,56);
});
test("future Kajal SMR releases use the modern stable CRM contract before launch",()=>{
 const js=ts.transpileModule(schemaSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};Function("module","exports",js)(mod,mod.exports);
 const resolve=mod.exports.modernKajalCrmContract,agent="Conversatio-95f7d6e8-61a2";
 for(const v of [117,118,119,250])assert.deepEqual([...resolve(agent,v,"SMR")].sort(),[...loadSchemas()[109]].sort());
 for(const v of [77,108,118.5,0])assert.equal(resolve(agent,v,"SMR"),undefined);
 assert.equal(resolve(agent,118,"PSF"),undefined);
 assert.equal(resolve("unrelated-agent",118,"SMR"),undefined);
 assert.ok(launch.indexOf("await checkKajalContract")<launch.indexOf("frontvox_reserve_direct_launch"));
 assert.match(launch,/if\(check==="changed"\)/);assert.match(launch,/schema=contract/);
 assert.match(launch,/app_version:version/);
});
test("read-only contract comparison detects missing fields and never mistakes another version for exact metadata",()=>{
 const source=readFileSync("src/lib/sarvam/kajal-version-contract.ts","utf8");
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};Function("require","module","exports",js)(name=>{assert.ok(["server-only","./outbound-provider"].includes(name));return {}},mod,mod.exports);
 const compare=mod.exports.compareKajalContract,id="Conversatio-95f7d6e8-61a2",contract=loadSchemas()[109];
 const variables=Object.fromEntries(contract.map(name=>[name,{}]));
 const config={app_id:id,app_version:119,status:"draft",llm_config:{agent_config:{agent_variables:variables}}};
 assert.equal(compare({config},id,119,contract),"compatible");
 assert.equal(compare({config},id,120,contract),"unavailable");
 assert.equal(compare({config:{...config,app_id:"other"}},id,119,contract),"unavailable");
 const removed={...variables};delete removed.customer_phone;
 assert.equal(compare({config:{...config,llm_config:{agent_config:{agent_variables:removed}}}},id,119,contract),"changed");
 assert.equal(compare({},id,119,contract),"unavailable");
});
