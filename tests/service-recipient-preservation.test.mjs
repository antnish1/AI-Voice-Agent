import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
function load(path,dependencies={}){
 const source=readFileSync(path,"utf8");
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};
 Function("exports","require",compiled)(exports,(name)=>{
  if(Object.hasOwn(dependencies,name))return dependencies[name];
  throw Error("Unknown test module "+name);
 });
 return exports;
}
const recipientValidation=load("src/lib/sarvam/recipient-validation.ts");
const template=load("src/lib/sarvam/recipient-template.ts");
const {enrichServiceRecipients,followUpDate}=load("src/lib/sarvam/service-recipients.ts",{
 "./recipient-validation":recipientValidation,"./recipient-template":template
});
const base=()=>Object.fromEntries(template.RECIPIENT_TEMPLATE_HEADERS.map(h=>[h,""]));
function check(phoneHeader){
 const fields=base();
 Object.assign(fields,{
 customer_name:"Sample Customer",vehicle_model:"Hector 1.5 Petrol",
 service_type:"30K-P",service_due_km:"30000",
 last_reported_mileage:"28450",next_service_due_date:"2026-11-30",
 last_service_date:"2026-05-30",service_category:"PAID_OR_REGULAR_SERVICE",
 service_schedule_verified:"TRUE",time_due_verified:"TRUE",
 warranty_active:"TRUE",warranty_terms_verified:"TRUE",
 complimentary_pickup_drop_available:"TRUE",
 free_service_eligible:"FALSE",approved_price_range:"",
 customer_address:"Sample Sector",call_plus_3_date:"2026-12-04",
 call_plus_7_date:"2026-12-08"
 });
 const headers=template.RECIPIENT_TEMPLATE_HEADERS.map(h=>h==="user_phone_number"?phoneHeader:h);
 const row=headers.map(h=>h===phoneHeader?"9000000001":fields[h]??"");
 const output=enrichServiceRecipients([headers,row],"Frontier MG Noida",new Set());
 const [outHeaders,outRow]=recipientValidation.parseCSV(output.csv);
 return Object.fromEntries(outHeaders.map((h,i)=>[h,outRow[i]]));
}
for(const phoneHeader of ["phone_number","user_phone_number"]){
 test("full 27-variable Kajal template preserves uploaded mileage and verification with "+phoneHeader,()=>{
  const row=check(phoneHeader);
  assert.equal(row.service_due_km,"30000");
  assert.equal(row.last_reported_mileage,"28450");
  assert.equal(row.service_type,"30K-P");
  assert.equal(row.warranty_active,"TRUE");
  assert.equal(row.time_due_verified,"TRUE");
  assert.equal(row.service_schedule_verified,"TRUE");
  assert.equal(row.complimentary_pickup_drop_available,"TRUE");
  assert.equal(row.approved_price_range,"");
  assert.equal(row.call_plus_3_date,"");
  assert.equal(row.call_plus_7_date,"");
  assert.equal(row.phone_number,"9000000001");
 });
}
test("original date offsets are independent",()=>{
 assert.equal(followUpDate("2026-12-01",3),"2026-12-04");
 assert.equal(followUpDate("2026-12-01",7),"2026-12-08");
});

for(const phoneHeader of ["user_phone_number","phone_number"]){
 test("minimal SMR CSV accepts missing address, dealership brand and optional fields with "+phoneHeader,()=>{
  const headers=[phoneHeader,"customer_name","vehicle_model","service_advisor"];
  const row=["9329861634","Test Customer","Kia Seltos","Amit"];
  const output=enrichServiceRecipients([headers,row],"Frontier Kia",new Set());
  const [outHeaders,outRow]=recipientValidation.parseCSV(output.csv);
  const fields=Object.fromEntries(outHeaders.map((h,i)=>[h,outRow[i]]));
  assert.equal(fields.phone_number,"+919329861634");
  assert.equal(fields.customer_name,"Test Customer");
  assert.equal(fields.vehicle_model,"Kia Seltos");
  assert.equal(fields.customer_address,"");
  assert.equal(fields.dealership_brand,"Frontier");
  assert.equal(fields.consent,"TRUE");
  assert.equal(fields.do_not_call,"FALSE");
 });
}
