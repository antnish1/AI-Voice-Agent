import {textValue,type OperationalReport} from "./report-fields";
export const INPUT_FIELDS=[
 ["Customer Name","customer_name"],["Mobile Number","user_contact"],["Dealership Brand","dealership_brand"],["Dealership Location","dealership_location"],["Vehicle Registration No.","vehicle_registration_number"],["Vehicle Model","vehicle_model"],["Customer Address","customer_address"],["Last Service Date","last_service_date"],["Last Reported KM","last_reported_mileage"],["Next Service Due Date","next_service_due_date"],["Service Due KM","service_due_km"],["Service Category","service_category"],["Service Type","service_type"],["Free Service Eligible","free_service_eligible"],["Free Service Expiry Date","free_service_expiry_date"],["Warranty Active","warranty_active"],["Active Offer","active_offer_description"],["Complimentary Pickup & Drop","complimentary_pickup_drop_available"]
] as const;
export const OUTPUT_FIELDS=[
 ["Customer Identity Confirmed","customer_identity_confirmed"],["Current KM","current_mileage"],["Management Outcome Code","management_outcome_code"],["Appointment Preference","appointment_preference_type"],["Appointment Date","appointment_preferred_date"],["Appointment Time","appointment_preferred_time"],["Appointment Remarks","appointment_preference_remarks"],["Callback Date & Time","callback_preferred_datetime"],["Pickup & Drop Requested","pickup_drop_requested"],["Pickup Date","pickup_preferred_date"],["Pickup Time","pickup_preferred_time"],["Pickup Address","pickup_address"],["Advisor Follow-up Required","advisor_followup_required"],["Do Not Call","do_not_call"],["Customer Remarks","customer_remarks"],["Call Summary","call_summary"]
] as const;
export const DETAIL_HEADERS=["S.No.","Call Date & Time","Call Duration (seconds)","Call Status","Call Attempt","Call End Reason","Failure Reason","Call Recording",...INPUT_FIELDS.map(x=>x[0]),...OUTPUT_FIELDS.map(x=>x[0])];
type Row=Record<string,unknown>;
type Recipient={customer_name:string;registration_number:string;vehicle_model:string;service_type:string;exportInputs?:Record<string,string>};
export function detailedFields(call:Row|undefined,recipient:Recipient|undefined,prospect:Row|undefined):string[]{
 const c=call??{},p=prospect??{};
 const vars=c.output_variables&&typeof c.output_variables==="object"&&!Array.isArray(c.output_variables)?c.output_variables as Row:{};
 const t=textValue;
 // Only campaign-specific input sources; never substitute agent output or another customer's latest history.
 const input:Row={customer_name:recipient?.customer_name||p.customer_name,user_contact:c.dialed_number||p.mobile,vehicle_registration_number:recipient?.registration_number||p.registration_number,vehicle_model:recipient?.vehicle_model||p.vehicle_model,service_type:recipient?.service_type||p.service_type,last_service_date:p.last_service,next_service_due_date:p.service_due};
 for(const [key,value] of Object.entries(recipient?.exportInputs??{}))if(value!=="")input[key]=value;
 return [t(c.started_at)||t(c.attempted_at),t(vars.duration_exact_seconds)||t(c.duration_seconds),t(c.status),t(vars.retry_attempt??c.retry_attempt),t(vars.end_reason??c.end_reason),t(vars.failure_reason??c.failure_reason),"",...INPUT_FIELDS.map(([,k])=>t(input[k])),...OUTPUT_FIELDS.map(([,k])=>t(vars[k]))];
}
export function exportDateTime(value:string):string{
 if(!value||!Number.isFinite(Date.parse(value)))return "";
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(new Date(value));
 const get=(type:string)=>parts.find(p=>p.type===type)?.value??"";
 return get("day")+"/"+get("month")+"/"+get("year")+" "+get("hour")+":"+get("minute")+":"+get("second")+" IST";
}
const readableStatus=(value:string)=>value.replace(/[_-]+/g," ").replace(/\b\w/g,m=>m.toUpperCase());
export function detailedRows(records:OperationalReport[],campaignId:string,origin:string):string[][]{
 const scoped=records.filter(r=>r.campaignId===campaignId);
 const fieldsFor=(r:OperationalReport)=>r.exportFields??detailedFields(undefined,undefined,undefined);
 const phone=(r:OperationalReport)=>fieldsFor(r)[8].replace(/\D/g,"").replace(/^91(?=\d{10}$)/,"");
 const reg=(r:OperationalReport)=>fieldsFor(r)[11].replace(/[^a-z0-9]/gi,"").toUpperCase();
 const roster=scoped.filter(r=>!r.callId);
 const calls=scoped.filter(r=>!!r.callId);
 const authoritative=roster.some(r=>r.id.startsWith("verified-export-recipient:"));
 const groups=new Map<string,OperationalReport[]>();
 const key=(r:OperationalReport)=>phone(r)?phone(r)+"|"+reg(r):r.id;
 for(const r of roster)groups.set(key(r),[...(groups.get(key(r))??[]),r]);
 for(const r of calls){
  let k=key(r);
  if(authoritative){const matches=[...groups.keys()].filter(x=>x.startsWith(phone(r)+"|"));if(!phone(r)||matches.length!==1)continue;k=matches[0];}
  if(!groups.has(k)&&phone(r)){
   const candidates=[...groups.keys()].filter(x=>x.startsWith(phone(r)+"|")&&(!reg(r)||x===phone(r)+"|"));
   if(candidates.length===1)k=candidates[0];
  }
  groups.set(k,[...(groups.get(k)??[]),r]);
 }
 return [...groups.values()].map((group,i)=>{
  const attempts=group.filter(r=>r.callId).sort((a,b)=>(b.date??"").localeCompare(a.date??"")||String(b.id??"").localeCompare(String(a.id??"")));
  // Prefer the most recent answered conversation; otherwise use the latest attempt.
  const chosen=attempts.find(r=>fieldsFor(r)[2]==="answered")??attempts[0]??group[0];
  const fields=[...fieldsFor(chosen)];
  const original=group.find(r=>!r.callId);
  if(original)for(let j=7;j<25;j++)if(fieldsFor(original)[j])fields[j]=fieldsFor(original)[j];
  // Fill missing original inputs only, never combine outputs from different calls.
  for(const r of group)for(let j=7;j<25;j++)if(!fields[j])fields[j]=fieldsFor(r)[j]??"";
  fields[3]=String(new Set(attempts.map(r=>r.callId)).size);
  if(chosen.callId){
   const raw=fields[2];
   const stamp=fields[0]||chosen.date;
   fields[0]=exportDateTime(stamp);
   if(fields[0]&&!fieldsFor(chosen)[0])fields[0]+=chosen.dateSource==="synced"?" (Sync date; call time unknown)":chosen.dateSource==="ended"?" (End time; start unknown)":" (Reporting date)";
   fields[2]=raw==="answered"&&chosen.callCategory&&chosen.callCategory!=="answered"?chosen.callCategory:readableStatus(raw);
   if(raw==="answered"&&chosen.recordingLinked)fields[6]=origin+"/api/reports/recording?id="+encodeURIComponent(chosen.callId);
  }else fields[2]="Not Called";
  return [String(i+1),...fields];
 });
}
