import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";
const root=path.resolve(import.meta.dirname,"..");
function load(rel,stubs={}){
 const code=fs.readFileSync(path.join(root,rel),"utf8");
 const js=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={},module={exports};
 vm.runInNewContext(js,{exports,module,require:(id)=>{
  if(id==="server-only")return {};
  if(id in stubs)return stubs[id];
  throw Error("Unexpected module: "+id);
 },console,URL,Date,Intl,Set,Map,Number,String,JSON,RegExp}, {filename:rel});
 return module.exports;
}
const tpl=load("src/lib/sarvam/recipient-template.ts");
const validator=load("src/lib/sarvam/recipient-validation.ts");
const recipients=load("src/lib/sarvam/service-recipients.ts",{
 "./recipient-validation":validator,"./recipient-template":tpl
});
const integrity=load("src/lib/sarvam/cohort-integrity.ts");
const analysis=load("src/lib/sarvam/call-actions.ts",{"./recipient-validation":validator});

function makeRow(){
 const v={
 user_phone_number:"+919582006300",customer_name:"Rajiv Pruthi",customer_address:"Sector 62, Noida",
 dealership_brand:"Frontier",dealership_location:"Noida",vehicle_manufacturer:"MG",vehicle_model:"Hector",
 vehicle_registration_number:"UP16QX4826",last_service_date:"2026-05-30",next_service_due_date:"2026-11-30",
 last_reported_mileage:"28450",service_type:"30K-P",service_category:"PAID_OR_REGULAR_SERVICE",service_due_km:"30000",
 service_schedule_verified:"TRUE",time_due_verified:"TRUE",warranty_active:"TRUE",warranty_terms_verified:"TRUE",
 free_service_eligible:"FALSE",free_service_expiry_date:"2026-03-30",free_service_terms_verified:"FALSE",
 free_expiry_wording_approved:"FALSE",complimentary_pickup_drop_available:"TRUE",active_offer_description:"Complimentary pickup and drop",
 approved_price_range:"Not approved",authorized_contact_for_crm:"TRUE",call_plus_3_date:"2026-12-07",
 call_plus_7_date:"2026-12-11",customer_phone:"+919582006300",warranty_expiry_date:"2027-09-30",
 dealership_official_phone:"+919329861634"};
 return tpl.RECIPIENT_TEMPLATE_HEADERS.map(key=>v[key]??"");
}
test("Kajal V72/V73 preserve all 32 canonical fields and dialed mobile through full CSV mapping",()=>{
 const enriched=recipients.enrichServiceRecipients([Array.from(tpl.RECIPIENT_TEMPLATE_HEADERS),makeRow()],"Frontier MG Noida",new Set());
 const result=validator.prepareRecipients(enriched.csv,{phoneColumn:"phone_number",consentColumn:"consent",dncColumn:"do_not_call",variableMapping:enriched.mapping});
 assert.equal(result.eligible,1);
 const vars=result.users[0].app_variables;
 assert.equal(Object.keys(vars).length,32);
 assert.equal(vars.customer_name,"Rajiv Pruthi");
 assert.equal(vars.customer_phone,"+919582006300");
 assert.equal(vars.warranty_expiry_date,"2027-09-30");
 assert.equal(vars.dealership_official_phone,"+919329861634");
 assert.equal(vars.vehicle_model,"Hector");
 result.users[0].app_variables.call_plus_3_date="2026-12-07";
 result.users[0].app_variables.call_plus_7_date="2026-12-11";
 assert.deepEqual([...integrity.validateKajalInputs(result.users,"Conversatio-95f7d6e8-61a2",73,"2026-12-07","2026-12-11")],[]);
});
test("A separate mismatched customer_phone cannot redirect a booking to a different recipient",()=>{
 const row=makeRow();const headers=Array.from(tpl.RECIPIENT_TEMPLATE_HEADERS);
 row[headers.indexOf("customer_phone")]="+919000000001";
 assert.throws(()=>recipients.enrichServiceRecipients([headers,row],"Frontier MG Noida",new Set()),/Customer phone must equal/);
});
test("Sold vehicle is suppressed without globally suppressing unrelated vehicles on same mobile",()=>{
 const headers=Array.from(tpl.RECIPIENT_TEMPLATE_HEADERS);const row=makeRow();
 const sold=new Set(["+919582006300|UP16QX4826"]);
 const excluded=recipients.enrichServiceRecipients([headers,row],"Frontier MG Noida",new Set(),sold);
 assert.throws(()=>validator.prepareRecipients(excluded.csv,{phoneColumn:"phone_number",consentColumn:"consent",dncColumn:"do_not_call",variableMapping:excluded.mapping}),/No eligible/);
 const different=Array.from(row);different[headers.indexOf("vehicle_registration_number")]="UP16QX4827";
 const accepted=recipients.enrichServiceRecipients([headers,different],"Frontier MG Noida",new Set(),sold);
 assert.equal(validator.prepareRecipients(accepted.csv,{phoneColumn:"phone_number",consentColumn:"consent",dncColumn:"do_not_call",variableMapping:accepted.mapping}).eligible,1);
});
test("Call analytics correctly separate voicemail from human and empty connection",()=>{
 assert.equal(analysis.classifyHumanTranscript([{role:"user",en_text:"When you have finished recording you may hang up."}]),"voicemail");
 assert.equal(analysis.classifyHumanTranscript([{role:"user",en_text:"Yes, please call me back."}]),"human");
 assert.equal(analysis.classifyHumanTranscript([{role:"agent",en_text:"Hello?"}]),"unknown");
});
test("Callback preferences use IST without inventing appointment dates",()=>{
 const anchor=new Date("2026-12-04T12:08:00Z");
 assert.equal(analysis.parseCallbackTime("in half an hour",anchor).toISOString(),"2026-12-04T12:38:00.000Z");
 assert.equal(analysis.parseCallbackTime("5th at 1 PM",anchor).toISOString(),"2026-12-05T07:30:00.000Z");
 assert.equal(analysis.parseCallbackTime("next week",anchor),null);
});
test("Private webhook followthrough and staff queue use verified call linkage",()=>{
 const hook=fs.readFileSync(path.join(root,"src/app/api/webhooks/sarvam/route.ts"),"utf8");
 const crm=fs.readFileSync(path.join(root,"src/lib/sarvam/call-actions.ts"),"utf8");
 assert.ok(hook.indexOf("Invalid webhook signature")<hook.indexOf("await processVerifiedCallActions("));
 assert.match(crm,/crm_callbacks/);
 assert.match(crm,/crm_vehicle_outreach_suppressions/);
 assert.match(crm,/crm_contact_suppressions/);
 assert.match(crm,/source_call_record_id/);
 assert.match(crm,/provider_management_outcome_code/);
 const upload=fs.readFileSync(path.join(root,"src/app/api/sarvam/launch/route.ts"),"utf8");
 assert.match(upload,/active contact\/vehicle suppression/);
});
