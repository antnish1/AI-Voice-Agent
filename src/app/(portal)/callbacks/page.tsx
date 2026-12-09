import "./callback-redesign.css";
import {CRM_LIVE_RECORDS_SINCE} from "@/lib/crm-live-records";
import {requireMembership,canPrepare} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";
import {WorkflowManager,type WorkflowRecord} from "../workflow-manager";
import {CallbacksDirectory} from "./callbacks-directory";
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
 // Dashboard figures are genuine CRM totals under the same dealership access scope.
 const countFor=(table:"crm_callbacks"|"crm_appointments"|"crm_pickup_drop")=>{
  let q=supabase.from(table).select("id",{count:"exact",head:true}).gte("created_at",CRM_LIVE_RECORDS_SINCE);
  if(!itUser)q=q.eq("dealership_id",membership.dealership_id);
  return q;
 };
 const [callbackCount,appointmentCount,pickupDropCount]=await Promise.all([
  countFor("crm_callbacks"),countFor("crm_appointments"),countFor("crm_pickup_drop")
 ]);
 if(callbackCount.error||appointmentCount.error||pickupDropCount.error)throw new Error("Unable to load CRM overview totals.");
 const callbackKpis={
  callbacks:callbackCount.count??0,
  appointments:appointmentCount.count??0,
  pickupDrop:pickupDropCount.count??0,
  all:(callbackCount.count??0)+(appointmentCount.count??0)+(pickupDropCount.count??0)
 };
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
  <WorkflowManager kind="callbacks" records={(data??[]) as WorkflowRecord[]} dealershipId={membership.dealership_id} canManage={canPrepare(membership.role)} dealershipNames={dealershipNames} callbackKpis={callbackKpis}/>
 </CallbacksDirectory>;
}
