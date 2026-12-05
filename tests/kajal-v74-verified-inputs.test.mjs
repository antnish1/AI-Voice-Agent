import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
function load(path,deps={}){
 const source=readFileSync(path,"utf8"),result=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};Function("exports","require",result)(exports,name=>{if(Object.hasOwn(deps,name))return deps[name];throw Error("Unexpected module: "+name)});return exports;
}
const validation=load("src/lib/sarvam/recipient-validation.ts"),template=load("src/lib/sarvam/recipient-template.ts"),service=load("src/lib/sarvam/service-recipients.ts",{"./recipient-validation":validation,"./recipient-template":template}),integrity=load("src/lib/sarvam/cohort-integrity.ts");
const id="Conversatio-95f7d6e8-61a2",stamp3="2026-12-08",stamp7="2026-12-12";
function verifiedRow(){
 return {customer_name:"QA test owner",customer_phone:"+919000000001",vehicle_manufacturer:"MG",vehicle_model:"Hector PLUS",
  service_type:"30K-P",service_category:"PAID_OR_REGULAR_SERVICE",service_due_km:"30000",last_reported_mileage:"28000",
  last_service_date:"2026-09-20",next_service_due_date:"2026-12-20",service_schedule_verified:"TRUE",time_due_verified:"TRUE",
  dealership_brand:"Frontier",dealership_location:"Noida",dealership_official_phone:"+918064272200",
  authorized_contact_for_crm:"TRUE",callback_is_followup:"FALSE",callback_context:"",
  warranty_active:"FALSE",warranty_terms_verified:"FALSE",free_service_eligible:"FALSE",free_service_terms_verified:"FALSE",
  complimentary_pickup_drop_available:"FALSE",free_expiry_wording_approved:"FALSE",
  call_plus_3_date:stamp3,call_plus_7_date:stamp7};
}
const check=(row)=>integrity.validateKajalInputs([{user_phone_number:"+919000000001",app_variables:row}],id,74,stamp3,stamp7);
test("V74 accepts complete synthetic CRM data with verified input dates",()=>{
 assert.deepEqual(check(verifiedRow()),[]);
});
test("V74 refuses incomplete voice QA input rather than inheriting stale agent defaults",()=>{
 const row=verifiedRow();for(const k of ["customer_phone","service_schedule_verified","time_due_verified","dealership_official_phone","callback_is_followup"])row[k]="";
 const errors=check(row).join(" ");for(const k of ["customer_phone","dealership_official_phone","callback_is_followup"])assert.match(errors,new RegExp(k));
 assert.doesNotMatch(errors,/service_schedule_verified|time_due_verified/);
});
test("V74 rejects unsupported verification assertions, imaginary dates and fake dealer phone",()=>{
 const row=verifiedRow();row.last_service_date="2026-02-30";row.dealership_official_phone=row.customer_phone;row.next_service_due_date="";
 const errors=check(row).join(" ");assert.match(errors,/last_service_date is not a calendar date/);assert.match(errors,/dealership_official_phone cannot reuse/);assert.doesNotMatch(errors,/time_due_verified=TRUE needs/);
});
test("unverified service-history fields are permitted only with explicit FALSE safeguards",()=>{
 const row=verifiedRow();row.last_service_date="";row.next_service_due_date="";row.service_schedule_verified="FALSE";row.time_due_verified="FALSE";
 assert.deepEqual(check(row),[]);
});
test("full CSV preserves the real service inputs and explicitly sets non-followup for a new campaign",()=>{
 const row=verifiedRow(),data=Object.fromEntries(template.RECIPIENT_TEMPLATE_HEADERS.map(k=>[k,row[k]??""]));
 const headers=template.RECIPIENT_TEMPLATE_HEADERS;const csv=service.enrichServiceRecipients([headers,headers.map(k=>k==="user_phone_number"?"9000000001":data[k])],"Frontier MG Noida",new Set());
 const [outHeaders,outData]=validation.parseCSV(csv.csv);const values=Object.fromEntries(outHeaders.map((h,i)=>[h,outData[i]]));
 assert.equal(values.last_service_date,row.last_service_date);assert.equal(values.next_service_due_date,row.next_service_due_date);
 assert.equal(values.service_schedule_verified,"TRUE");assert.equal(values.time_due_verified,"TRUE");
 assert.equal(values.callback_is_followup,"FALSE");assert.equal(values.callback_context,"");
 assert.equal(values.dealership_official_phone,row.dealership_official_phone);
});
test("signed CRM launch stores input snapshot before dialing; direct Sarvam campaigns are not the CRM E2E path",()=>{
 const launch=readFileSync("src/app/api/sarvam/launch/route.ts","utf8");
 assert.ok(launch.indexOf('from("voice_campaign_input_snapshots").insert')<launch.indexOf('sarvamPost(sarvamPath("campaigns"),launchBody)'));
 assert.match(launch,/SARVAM_STORED_WEBHOOK_ID/);
 assert.match(launch,/validateKajalInputs\(cohortUsers/);
});
