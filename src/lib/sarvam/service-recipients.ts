import {normalizePhone} from "./recipient-validation";
import {RECIPIENT_TEMPLATE_HEADERS,REQUIRED_FULL_RECIPIENT_HEADERS,LEGACY_RECIPIENT_HEADERS,RECIPIENT_BOOLEAN_HEADERS,normalizeRegistrationHeader} from "./recipient-template";
export const SERVICE_INPUT_HEADERS=LEGACY_RECIPIENT_HEADERS;
const generated=["dealership_brand","vehicle_manufacturer","dealership_location","service_schedule_verified","free_service_eligible","free_service_expiry_date","free_service_terms_verified","warranty_terms_verified","customer_address","service_due_km","warranty_active","time_due_verified","authorized_contact_for_crm","free_expiry_wording_approved","approved_price_range","call_plus_3_date","call_plus_7_date","customer_phone","warranty_expiry_date","dealership_official_phone","callback_is_followup","callback_context","customer_followup_target_date"];
const brands=["Volkswagen","Skoda","Škoda","Honda","Kia","MG","Tata","JCB","Hyundai","Mahindra","Toyota","Maruti Suzuki"];
export function enrichServiceRecipients(rows:string[][],dealerName:string,blocked:Set<string>,soldVehicles:Set<string>=new Set()){
 const input=rows[0]?.map(normalizeRegistrationHeader)??[];
 const hasUserPhone=input.includes("user_phone_number");
 const hasPhone=input.includes("phone_number");
 // The full Kajal template is valid with either phone-column spelling.
 // Previously the phone_number form was treated as legacy, silently resetting
 // service_due_km, warranty, verification and other uploaded fields.
 const full=hasUserPhone||(hasPhone&&REQUIRED_FULL_RECIPIENT_HEADERS.filter(h=>h!=="user_phone_number").every(h=>input.includes(h)));
 const required:string[]=full
  ?[...REQUIRED_FULL_RECIPIENT_HEADERS.filter(h=>h!=="user_phone_number"),hasUserPhone?"user_phone_number":"phone_number"]
  :[...LEGACY_RECIPIENT_HEADERS];
 if(rows.length<2||rows.length>50001||new Set(input).size!==input.length||required.some(h=>!input.includes(h)))throw Error("Recipient CSV must contain the 28-column template (or previous 27-column / legacy 10-column template) and 1–50,000 rows.");
 const manufacturer=brands.find(b=>new RegExp("\\b"+b+"\\b","i").test(dealerName))??"";
 const brand=/^Frontier\b/i.test(dealerName)?"Frontier":"";
 const location=brand&&/^Frontier\s+Kia$/i.test(dealerName.trim())?"Gurugram Sector 18":brand&&manufacturer?dealerName.replace(/^Frontier\s+/i,"").replace(manufacturer,"").trim():"";
 const headers=[...SERVICE_INPUT_HEADERS.slice(0,3),"vehicle_registration_number",...SERVICE_INPUT_HEADERS.slice(3),...generated,"consent","do_not_call"];
 const values=rows.slice(1).map(row=>{
  if(row.length!==input.length)throw Error("Recipient CSV row has incorrect column count.");
  const v:Record<string,string>=Object.fromEntries(RECIPIENT_TEMPLATE_HEADERS.map(h=>[h,row[input.indexOf(h)]?.trim()??""]));
  v.phone_number=row[input.indexOf(hasUserPhone?"user_phone_number":"phone_number")]?.trim()??"";
  for(const h of RECIPIENT_BOOLEAN_HEADERS){if(v[h]){const flag=v[h].trim().toUpperCase();if(["TRUE","YES","1"].includes(flag))v[h]="TRUE";else if(["FALSE","NO","0"].includes(flag))v[h]="FALSE";else throw Error("Invalid recipient column "+h+": use TRUE/FALSE, Yes/No or 1/0.");}}
  const number=normalizePhone(v.phone_number);
  const reg=String(v.vehicle_registration_number??"").replace(/[^a-zA-Z0-9]/g,"").toUpperCase();
  const allowed=!!number&&!blocked.has(number)&&!soldVehicles.has(number+"|"+reg);
  if(full&&v.customer_phone&&normalizePhone(v.customer_phone)!==number)throw Error("Customer phone must equal the authorized dial number.");
  const fields:Record<string,string>={...v,customer_phone:number??"",warranty_expiry_date:"",dealership_official_phone:"",dealership_brand:brand,vehicle_manufacturer:manufacturer,dealership_location:location,service_schedule_verified:"FALSE",free_service_eligible:"FALSE",free_service_expiry_date:"",free_service_terms_verified:"FALSE",warranty_terms_verified:"FALSE",customer_address:"",service_due_km:"",warranty_active:"FALSE",time_due_verified:"FALSE",authorized_contact_for_crm:allowed?"TRUE":"FALSE",free_expiry_wording_approved:"FALSE",approved_price_range:"",call_plus_3_date:"",call_plus_7_date:"",callback_is_followup:"FALSE",callback_context:"",consent:allowed?"TRUE":"FALSE",do_not_call:allowed?"FALSE":"TRUE"};
  // Only preserve uploaded verified CRM inputs; dealership identity, consent and date offsets remain server-controlled.
  if(full){for(const h of RECIPIENT_TEMPLATE_HEADERS){if(["user_phone_number","dealership_brand","vehicle_manufacturer","dealership_location","authorized_contact_for_crm","call_plus_3_date","call_plus_7_date","callback_is_followup","callback_context"].includes(h))continue;if(v[h])fields[h]=v[h];}}
  // "Test Dealership" is a CRM QA tenant, not a vehicle brand. For its FULL
  // recipient template, retain the explicitly supplied dealership identity.
  // Otherwise the generic tenant label would overwrite Frontier/MG/Noida
  // with empty strings and make V74+ pre-launch validation fail.
  // Real dealership tenants still use the identity derived from their name.
  if(full&&/^test dealership$/i.test(dealerName.trim())){
   for(const key of ["dealership_brand","vehicle_manufacturer","dealership_location"]){
    fields[key]=v[key]?.trim()??"";
   }
  }
  // CRM-friendly uploads supply the scheduled follow-up date without claiming
  // that service schedule, warranty or complimentary pickup/drop was verified.
  if(!full){
   const follow=row[input.indexOf("customer_followup_target_date")]?.trim()??"";
   if(follow)fields.customer_followup_target_date=follow;
  }
  // The 10-column legacy upload cannot certify dealership contact details or
  // an OEM service schedule. Do not silently stage a cohort that must fail at
  // launch, and never fabricate a verified schedule or official phone number.
  if(!full&&allowed&&manufacturer.toUpperCase()==="KIA")
   throw Error("Kajal v109 requires the full service-recipient template with dealership_official_phone and dealership-verified service_schedule_verified=TRUE. The legacy 10-column upload cannot certify these fields. Obtain the verified details from Frontier Kia before uploading.");
  if(full&&allowed&&manufacturer.toUpperCase()==="KIA"){
   if(fields.service_schedule_verified!=="TRUE")
    throw Error("Kajal v109 requires service_schedule_verified=TRUE only after Frontier Kia verifies the service schedule. Correct the full template before uploading.");
   const official=normalizePhone(fields.dealership_official_phone??"");
   if(!official||official===number)
    throw Error("Kajal v109 requires Frontier Kia's verified dealership_official_phone (different from the customer phone) in the full template.");
   fields.dealership_official_phone=official;
  }
  // Never trust a separate CSV field to change the phone used by the live booking API.
  fields.customer_phone=number??"";
  return headers.map(h=>fields[h]??"");
 });
 const escape=(s:string)=>/[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
 return {csv:[headers,...values].map(row=>row.map(escape).join(",")).join("\r\n")+"\r\n",mapping:Object.fromEntries(headers.filter(h=>!["phone_number","consent","do_not_call"].includes(h)).map(h=>[h,h]))};
}
export function followUpDate(iso:string,days:number){
 const value=new Date(iso+"T00:00:00Z");
 if(!Number.isFinite(value.getTime()))throw Error("Invalid recipient schedule date.");
 value.setUTCDate(value.getUTCDate()+days);
 return value.toISOString().slice(0,10);
}
