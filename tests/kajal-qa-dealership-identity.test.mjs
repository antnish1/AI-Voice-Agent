import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
function load(file,deps={}){
 const source=fs.readFileSync(file,"utf8");
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};
 Function("exports","require",compiled)(exports,id=>{if(Object.hasOwn(deps,id))return deps[id];throw Error("Unexpected module "+id)});
 return exports;
}
const phones=load("src/lib/sarvam/recipient-validation.ts");
const template=load("src/lib/sarvam/recipient-template.ts");
const service=load("src/lib/sarvam/service-recipients.ts",{"./recipient-validation":phones,"./recipient-template":template});
const validation=load("src/lib/sarvam/cohort-integrity.ts");
const headers=[...template.RECIPIENT_TEMPLATE_HEADERS];
const row=()=>Object.fromEntries(headers.map(k=>[k,""]));
function recipient(){
 const r=row();
 Object.assign(r,{user_phone_number:"+919329861634",customer_name:"QA participant",dealership_brand:"Frontier",
 dealership_location:"Noida",vehicle_manufacturer:"MG",vehicle_model:"MG Hector PLUS",
 service_type:"SERVICE_HISTORY_VERIFICATION",service_category:"QA_UNVERIFIED",
 service_schedule_verified:"FALSE",time_due_verified:"FALSE",warranty_active:"FALSE",
 warranty_terms_verified:"FALSE",free_service_eligible:"FALSE",free_service_terms_verified:"FALSE",
 free_expiry_wording_approved:"FALSE",complimentary_pickup_drop_available:"FALSE",
 authorized_contact_for_crm:"TRUE",customer_phone:"+919329861634",
 dealership_official_phone:"+919711455242",callback_is_followup:"FALSE"});
 return r;
}
function stage(dealer,source=recipient()){
 const csv=service.enrichServiceRecipients([headers,headers.map(k=>source[k]??"")],dealer,new Set());
 const result=phones.prepareRecipients(csv.csv,{phoneColumn:"phone_number",consentColumn:"consent",dncColumn:"do_not_call",variableMapping:csv.mapping});
 return result.users[0];
}
test("one recipient QA preserves explicitly supplied dealership identity instead of empty tenant labels",()=>{
 const user=stage("Test Dealership");
 assert.equal(user.app_variables.dealership_brand,"Frontier");
 assert.equal(user.app_variables.dealership_location,"Noida");
 assert.equal(user.app_variables.vehicle_manufacturer,"MG");
 assert.equal(user.app_variables.callback_is_followup,"FALSE");
 assert.equal(user.app_variables.last_service_date,"");
 assert.equal(user.app_variables.next_service_due_date,"");
 assert.equal(user.app_variables.authorized_contact_for_crm,"TRUE");
 user.app_variables.call_plus_3_date="2026-12-08";
 user.app_variables.call_plus_7_date="2026-12-12";
 assert.deepEqual(validation.validateKajalInputs([user],"Conversatio-95f7d6e8-61a2",75,"2026-12-08","2026-12-12"),[]);
});
test("real branded dealership still owns the CRM identity, not a conflicting CSV value",()=>{
 const source=recipient();source.dealership_brand="Different Brand";
 source.vehicle_manufacturer="Toyota";source.dealership_location="Mumbai";
 const user=stage("Frontier MG Noida",source);
 assert.equal(user.app_variables.dealership_brand,"Frontier");
 assert.equal(user.app_variables.vehicle_manufacturer,"MG");
 assert.equal(user.app_variables.dealership_location,"Noida");
});
test("missing QA dealer identity stays missing so V75 fails closed instead of guessing",()=>{
 const source=recipient();source.dealership_location="";
 const user=stage("Test Dealership",source);
 user.app_variables.call_plus_3_date="2026-12-08";
 user.app_variables.call_plus_7_date="2026-12-12";
 assert.match(validation.validateKajalInputs([user],"Conversatio-95f7d6e8-61a2",75,"2026-12-08","2026-12-12").join(" "),/dealership_location/);
});
