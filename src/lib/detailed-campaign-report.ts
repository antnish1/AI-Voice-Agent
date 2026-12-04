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
export function detailedRows(records:OperationalReport[],campaignId:string,origin:string):string[][]{
 return records.filter(r=>r.campaignId===campaignId).map((r,i)=>{
 const fields=[...(r.exportFields??detailedFields(undefined,undefined,undefined))];
 if(r.callId)fields[6]=origin+"/api/reports/recording?id="+encodeURIComponent(r.callId);
 return [String(i+1),...fields];
 });
}
