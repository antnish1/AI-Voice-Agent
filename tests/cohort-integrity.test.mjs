import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const moduleSource=readFileSync("src/lib/sarvam/cohort-integrity.ts","utf8");
const exports={};
Function("exports",ts.transpileModule(moduleSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(exports);
const {validateKajalInputs}=exports;
const id="Conversatio-95f7d6e8-61a2";
const sample=()=>[{user_phone_number:"+919000000001",app_variables:{
 customer_name:"Sample Customer",vehicle_model:"Hector",service_type:"30K-P",
 service_due_km:"30000",last_reported_mileage:"28450",
 call_plus_3_date:"2026-12-04",call_plus_7_date:"2026-12-08",
 approved_price_range:"",authorized_contact_for_crm:"TRUE"
}}];
const validate=(users=sample(),version=62)=>validateKajalInputs(users,id,version,"2026-12-04","2026-12-08");
test("V61 and V62 accept the complete and correctly dated mileage record with blank pricing",()=>{
 assert.deepEqual(validate(),[]);
 assert.deepEqual(validate(sample(),61),[]);
});
test("missing service_due_km is rejected for kilometre-coded services",()=>{
 const rows=sample();rows[0].app_variables.service_due_km="";
 assert.match(validate(rows).join(" "),/service_due_km is missing/);
});
test("inconsistent service type, threshold and malformed mileage are rejected",()=>{
 const rows=sample();rows[0].app_variables.service_due_km="40000";rows[0].app_variables.last_reported_mileage="28,450";
 const errors=validate(rows).join(" ");
 assert.match(errors,/conflicts with service_type/);assert.match(errors,/must be numeric/);
});
test("second date is original IST call date plus seven, never first plus seven",()=>{
 const rows=sample();rows[0].app_variables.call_plus_7_date="2026-12-11";
 assert.match(validate(rows).join(" "),/appointment dates are inconsistent/);
});
test("unknown agent versions are not subjected to Kajal-specific policy",()=>{
 assert.deepEqual(validate(sample(),60),[]);
});
test("Kajal V61/V62 have explicit canonical schemas and server-controlled +3/+7 dates",()=>{
 const schemas=readFileSync("src/lib/sarvam/agent-cohort-schemas.ts","utf8");
 const launch=readFileSync("src/app/api/sarvam/launch/route.ts","utf8");
 assert.match(schemas,/"61":\s*\[[^\]]*"service_due_km"/);
 assert.match(schemas,/"62":\s*\[[^\]]*"service_due_km"/);
 assert.match(launch,/variables\.call_plus_3_date=followUpDate\(istDate\(start\),3\)/);
 assert.match(launch,/variables\.call_plus_7_date=followUpDate\(istDate\(start\),7\)/);
 assert.match(launch,/validateKajalInputs\(cohortUsers/);
});
test("verified full recipient template preserves uploaded mileage",()=>{
 const file=readFileSync("src/lib/sarvam/service-recipients.ts","utf8");
 assert.match(file,/if\(v\[h\]\)fields\[h\]=v\[h\]/);
});
test("exact submitted recipient payload is persisted before Sarvam campaign creation",()=>{
 const file=readFileSync("src/app/api/sarvam/launch/route.ts","utf8");
 assert.ok(file.indexOf('from("voice_campaign_input_snapshots").insert')<file.indexOf('sarvamPost(sarvamPath("campaigns"),launchBody)'));
 assert.ok(file.indexOf('from("voice_campaign_input_snapshots").insert')>0);
});
