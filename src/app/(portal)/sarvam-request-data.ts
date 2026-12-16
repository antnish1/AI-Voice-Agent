import "server-only";
import {requireMembership} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";
import {textValue} from "@/lib/report-fields";
export type Kind="appointments"|"callbacks"|"pickup-drop";
export async function loadSarvamRequests(kind:Kind){
 const {supabase,membership,user,memberships}=await requireMembership();if(!membership)return null;
 const itUser=isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
 const rows: {id:string;dialed_number:string|null;started_at:string|null;output_variables:unknown}[]=[];
 for(let offset=0;;offset+=250){
  let query=supabase.from("voice_call_records").select("id,dialed_number,started_at,output_variables");
  if(!itUser)query=query.eq("dealership_id",membership.dealership_id);
  const {data,error}=await query.not("output_variables","is",null).order("id").range(offset,offset+249);
  if(error)return null;
  rows.push(...(data??[]));if((data??[]).length<250)break;
 }
 const requests=rows.flatMap(r=>{
  const v=r.output_variables&&typeof r.output_variables==="object"&&!Array.isArray(r.output_variables)?r.output_variables as Record<string,unknown>:{};
  const get=(k:string)=>textValue(v[k]);const yes=(k:string)=>get(k).toLowerCase()==="true";
  const include=kind==="appointments"?yes("appointment_requested"):kind==="callbacks"?yes("callback_required")||yes("followup_requested"):yes("pickup_drop_requested")||yes("pickup_drop_required")||yes("pickup_required");
  if(!include)return [];
  const preferred=kind==="appointments"?[get("appointment_preferred_date"),get("appointment_preferred_time")].filter(Boolean).join(" "):kind==="callbacks"?get("callback_preferred_datetime")||get("followup_preferred_datetime"):[get("pickup_preferred_date"),get("pickup_preferred_time")].filter(Boolean).join(" ");
  return [{id:r.id,dialed_number:r.dialed_number,started_at:r.started_at,name:get("customer_name"),preferred,details:kind==="pickup-drop"?[get("pickup_address"),get("drop_address")].filter(Boolean).join(" → "):get("call_summary")}];
 }).sort((a,b)=>(b.started_at??"").localeCompare(a.started_at??""));
 return requests;
}
