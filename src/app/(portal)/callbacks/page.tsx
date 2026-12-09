import "./callback-redesign.css";
import {CRM_LIVE_RECORDS_SINCE} from "@/lib/crm-live-records";
import {requireMembership,canPrepare} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";
import {WorkflowManager,type WorkflowRecord} from "../workflow-manager";
import {CallbacksDirectory} from "./callbacks-directory";
import {appointmentVehicleData,normalizedPhone,type AppointmentVehicleSource} from "@/lib/appointment-table-data";
import {resolveVerifiedCallVehicles,type VerifiedCallRecord} from "@/lib/verified-operation-vehicles";
export default async function Callbacks(){
 const {supabase,membership,user,memberships}=await requireMembership();
 if(!membership)return null;
 const itUser=isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
 // Ordinary dealership accounts remain tenant-isolated; the verified IT Super
 // User gets the same cross-dealership visibility already used by Campaigns.
 let callbacksQuery=supabase.from("crm_callbacks").select("*")
  .gte("created_at",CRM_LIVE_RECORDS_SINCE);
 let actionsQuery=supabase.from("crm_voice_actions")
  .select("id,dealership_id,kind,status,customer_name,mobile,registration_number,details,requested_at,created_at")
  .eq("status","pending").gte("created_at",CRM_LIVE_RECORDS_SINCE);
 if(!itUser){
  callbacksQuery=callbacksQuery.eq("dealership_id",membership.dealership_id);
  actionsQuery=actionsQuery.eq("dealership_id",membership.dealership_id);
 }
 const [{data,error},{data:actions,error:actionError}]=await Promise.all([
  callbacksQuery.order("requested_at",{ascending:false}).limit(200),
  actionsQuery.order("created_at",{ascending:false}).limit(50)
 ]);
 let dealershipNames:Record<string,string>={};
 if(!itUser)dealershipNames[membership.dealership_id]=membership.dealerships?.name??"Your dealership";
 if(itUser){
  const ids=[...new Set([...(data??[]).map(r=>r.dealership_id),...(actions??[]).map(r=>r.dealership_id)])];
  if(ids.length){
   const {data:dealers,error:dealersError}=await supabase.from("dealerships")
    .select("id,name").in("id",ids);
   if(dealersError)throw new Error("Unable to load callback dealership names.");
   dealershipNames=Object.fromEntries((dealers??[]).map(d=>[d.id,d.name]));
  }
 }
 if(error||actionError)throw new Error("Unable to load callbacks and service follow-ups.");
 // Each callback stores a source call record. Resolve timestamps only from
 // that direct record and verify the same dealership before displaying them.
 const callbackRows=(data??[]) as WorkflowRecord[];
 const callIds=[...new Set(callbackRows.map(r=>r.source_call_record_id).filter((id):id is string=>Boolean(id)))];
 const sourceCalls:(VerifiedCallRecord&{started_at:string|null;attempted_at:string|null})[]=[];
 for(let i=0;i<callIds.length;i+=100){
  const {data:rows,error:callError}=await supabase.from("voice_call_records")
   .select("id,dealership_id,customer_id,sarvam_campaign_id,dialed_number,output_variables,started_at,attempted_at").in("id",callIds.slice(i,i+100)).limit(1000);
  if(callError)throw new Error("Unable to load callback source call times.");
  sourceCalls.push(...(rows??[]));
 }
 const callById=new Map(sourceCalls.map(r=>[r.id,r]));
 const callVehicles=await resolveVerifiedCallVehicles(supabase,sourceCalls);
 // Vehicle identification must have the correct dealership, an exact name +
 // mobile match and one distinct registration; phone alone is ambiguous.
 const mobiles=new Set<string>();
 for(const cb of callbackRows){
  const digits=normalizedPhone(cb.mobile);
  if(!digits)continue;
  mobiles.add(cb.mobile.trim());mobiles.add(digits);mobiles.add("91"+digits);mobiles.add("+91"+digits);
 }
 const prospects: (AppointmentVehicleSource&{dealership_id:string})[]=[];
 const phones=[...mobiles];
 for(let i=0;i<phones.length;i+=100){
  const {data:rows,error:prospectError}=await supabase.from("campaign_prospects")
   .select("dealership_id,mobile,customer_name,registration_number,vehicle_model,service_type")
   .in("mobile",phones.slice(i,i+100)).limit(1000);
  if(prospectError)throw new Error("Unable to load callback vehicle details.");
  prospects.push(...(rows??[]) as (AppointmentVehicleSource&{dealership_id:string})[]);
 }
 const callbackTable=Object.fromEntries(callbackRows.map(cb=>{
  const fallback=appointmentVehicleData(cb,prospects.filter(p=>p.dealership_id===cb.dealership_id));
  const sourced=cb.source_call_record_id?callVehicles.get(cb.source_call_record_id):undefined;
  const vehicle=sourced&&callById.get(cb.source_call_record_id!)?.dealership_id===cb.dealership_id?sourced:fallback;
  const call=cb.source_call_record_id?callById.get(cb.source_call_record_id):undefined;
  return [cb.id,{
   registration_number:vehicle.vehicle_number,
   vehicle_model:vehicle.vehicle_model,
   callback_reason:cb.notes?.trim()||"—",
   last_called:call?.dealership_id===cb.dealership_id?(call.attempted_at??call.started_at??null):null,
   next_callback:cb.requested_at??null
  }];
 }));

 return <CallbacksDirectory>
  {!!actions?.length&&<section className="crm-panel" style={{marginBottom:16,padding:16}}>
   <h2 style={{fontWeight:700,fontSize:18,marginBottom:6}}>Service follow-ups needing attention</h2>
   <p style={{fontSize:13,color:"var(--muted, #64748b)",marginBottom:12}}>Private service-team queue from verified customer conversations. These requests are not confirmed appointments.</p>
   <div className="tablewrap" role="region" aria-label="Pending customer service follow-ups">
    <table className="crm-table"><thead><tr><th>Customer</th><th>Reason</th><th>Requested callback</th><th>Next action</th></tr></thead>
    <tbody>{actions.map(item=><tr key={item.id}>
     <td><strong>{item.customer_name||"Customer"}</strong><div style={{fontSize:12}}>{item.mobile}</div>{itUser&&<div style={{fontSize:12}}>{dealershipNames[item.dealership_id]??"Assigned dealership"}</div>}</td>
     <td>{({advisor_quote:"Estimate requested",callback_review:"Callback needs review",sold_vehicle:"Vehicle sold",do_not_call:"Do not call",service_record_dispute:"Service record dispute"} as Record<string,string>)[item.kind]??"Service follow-up"}</td>
     <td>{item.requested_at?new Date(item.requested_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}):"To be agreed"}</td>
     <td style={{maxWidth:380}}>{item.details}</td>
    </tr>)}</tbody></table>
   </div>
  </section>}
  <WorkflowManager kind="callbacks" records={callbackRows} dealershipId={membership.dealership_id} canManage={canPrepare(membership.role)} dealershipNames={dealershipNames} callbackTable={callbackTable}/>
 </CallbacksDirectory>;
}
