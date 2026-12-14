import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";

function loadFunction(path,name){
 const source=readFileSync(path,"utf8");
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};
 Function("exports",js)(exports);
 return exports[name];
}

const normalizePhone=loadFunction("src/lib/sarvam/recipient-validation.ts","normalizePhone");
const validate=loadFunction("src/lib/sarvam/cohort-integrity.ts","validateKajalInputs");
const launch=readFileSync("src/app/api/sarvam/launch/route.ts","utf8");

function verifiedKiaRecipient(dealerPhone){
 return {user_phone_number:"+919111111111",app_variables:{
  customer_name:"Sample Customer",vehicle_model:"SONET",service_type:"Paid Service",
  customer_phone:"+919111111111",dealership_brand:"Frontier",
  dealership_location:"Gurugram Sector 18",vehicle_manufacturer:"KIA",
  dealership_official_phone:dealerPhone,authorized_contact_for_crm:"TRUE",
  warranty_active:"FALSE",warranty_terms_verified:"TRUE",free_service_eligible:"FALSE",
  free_service_terms_verified:"TRUE",complimentary_pickup_drop_available:"FALSE",
  callback_is_followup:"FALSE",service_schedule_verified:"TRUE",
  call_plus_3_date:"2026-12-17",call_plus_7_date:"2026-12-21"
 }};
}

test("KIA contact numbers from the verified source normalize to international format",()=>{
 assert.equal(normalizePhone("919654264367"),"+919654264367");
 assert.equal(normalizePhone("+919654264367"),"+919654264367");
 assert.equal(normalizePhone("91965426436"),null);
 assert.equal(normalizePhone("not-a-phone"),null);
});

test("Kajal verification still rejects unformatted and malformed dealership contacts",()=>{
 const check=phone=>validate([verifiedKiaRecipient(phone)],"Conversatio-95f7d6e8-61a2",109,"2026-12-17","2026-12-21");
 assert.ok(check("919654264367").some(x=>x.includes("dealership_official_phone must be a verified contact number")));
 assert.deepEqual(check(normalizePhone("919654264367")),[]);
 assert.ok(check("not-a-phone").some(x=>x.includes("dealership_official_phone must be a verified contact number")));
 assert.ok(check("+919111111111").some(x=>x.includes("dealership_official_phone cannot reuse the dialed customer phone")));
});

test("launch normalizes KIA dealer phone before safety validation or remote campaign creation",()=>{
 const normalizer=launch.indexOf("const normalizedOfficialPhone=normalizePhone(variables.dealership_official_phone)");
 const safety=launch.indexOf("const inputProblems=validateKajalInputs(cohortUsers");
 const remote=launch.indexOf('sarvamPost(sarvamPath("campaigns")');
 assert.ok(normalizer>launch.indexOf("const cohortUsers=prepared.users.map"));
 assert.ok(normalizer<safety&&safety<remote);
 assert.match(launch,/if\(isKiaKajalRecipientBatch&&variables\.dealership_official_phone\)/);
 assert.match(launch,/if\(normalizedOfficialPhone\)variables\.dealership_official_phone=normalizedOfficialPhone/);
});
