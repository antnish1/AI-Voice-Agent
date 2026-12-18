import "server-only";
import {callReportingDate} from "@/lib/call-reporting";
import {isItSuperUser} from "@/lib/it-access";
import {requireMembership} from "@/lib/auth";
import {loadCallRecipientDetails,callRecipientKey} from "@/lib/sarvam/call-recipient-details";
import {textValue,reportCallCategory} from "@/lib/report-fields";
import {type CallRecord} from "./call-logs-directory";
export async function loadPageData({searchParams}:{searchParams:Promise<{q?:string}>}){
 const search=String((await searchParams).q??"").slice(0,120);
 const {supabase,membership,user,memberships}=await requireMembership();
 if(!membership)return null;
 const itUser=isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
 const rows:Record<string,unknown>[]=[];
 for(let offset=0;;offset+=250){
  let query=supabase.from("voice_call_records").select("id,dealership_id,customer_id,sarvam_attempt_id,sarvam_interaction_id,sarvam_campaign_id,agent_id,dialed_number,status,duration_seconds,started_at,attempted_at,ended_at,last_synced_at,transcript,output_variables");
  if(!itUser)query=query.eq("dealership_id",membership.dealership_id);
  const {data,error}=await query.order("started_at",{ascending:false,nullsFirst:false}).order("id").range(offset,offset+249);
  if(error)throw new Error("Unable to load verified call records.");
  rows.push(...(data??[]));if((data??[]).length<250)break;
 }
 const customerIds=Array.from(new Set(rows.map(r=>textValue(r.customer_id)).filter(Boolean)));
 const names=new Map<string,string>();
 const loadNames=async()=>{for(let offset=0;offset<customerIds.length;offset+=100){
  let query=supabase.from("customers").select("id,name");
  if(!itUser)query=query.eq("dealership_id",membership.dealership_id);
  const {data,error}=await query.in("id",customerIds.slice(offset,offset+100));
  if(error)throw new Error("Unable to load linked customer names.");
  for(const c of data??[])names.set(c.id,c.name);
 }};
 const [recipientDetails]=await Promise.all([loadCallRecipientDetails(supabase,rows),loadNames()]);
 const calls=rows.map(r=>{
  const output=r.output_variables&&typeof r.output_variables==="object"&&!Array.isArray(r.output_variables)?r.output_variables as Record<string,unknown>:{};
  const input=recipientDetails.get(callRecipientKey(r));
  // Classification still uses the full stored record; transcripts are fetched only in the details dialog.
  const {output_variables,customer_id,dealership_id,transcript,...call}=r;
  const reportingDate=callReportingDate(r);
  return {...call,transcript:null,callCategory:reportCallCategory(r),reporting_date:reportingDate.date,reporting_date_source:reportingDate.source,customer_name:textValue(output.customer_name)||input?.customer_name||names.get(textValue(customer_id))||null,registration_number:input?.registration_number||textValue(output.registration_number)||textValue(output.vehicle_registration_number)||null,vehicle_model:input?.vehicle_model||textValue(output.vehicle_model)||null,service_type:input?.service_type||textValue(output.service_type)||null,call_summary:textValue(output.call_summary)||null,disposition:textValue(output.call_disposition)||null,next_action:textValue(output.next_sales_followup_action)||null} as CallRecord;
 });
 calls.sort((a,b)=>(b.reporting_date??"").localeCompare(a.reporting_date??""));
 return {calls:calls,initialSearch:search};
}
