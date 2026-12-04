import {CRM_LIVE_RECORDS_SINCE} from "@/lib/crm-live-records";
import {requireMembership,canPrepare} from "@/lib/auth";
import {WorkflowManager,type WorkflowRecord} from "../workflow-manager";
import {CallbacksDirectory} from "./callbacks-directory";
export default async function Callbacks(){
 const {supabase,membership}=await requireMembership();
 if(!membership)return null;
 const [{data,error},{data:actions,error:actionError}]=await Promise.all([
  supabase.from("crm_callbacks").select("*").eq("dealership_id",membership.dealership_id).gte("created_at",CRM_LIVE_RECORDS_SINCE).order("requested_at",{ascending:false}).limit(200),
  supabase.from("crm_voice_actions").select("id,kind,status,customer_name,mobile,registration_number,details,requested_at,created_at")
   .eq("dealership_id",membership.dealership_id).eq("status","pending").gte("created_at",CRM_LIVE_RECORDS_SINCE).order("created_at",{ascending:false}).limit(50)
 ]);
 if(error||actionError)throw new Error("Unable to load callbacks and service follow-ups.");
 return <CallbacksDirectory>
  {!!actions?.length&&<section className="crm-panel" style={{marginBottom:16,padding:16}}>
   <h2 style={{fontWeight:700,fontSize:18,marginBottom:6}}>Service follow-ups needing attention</h2>
   <p style={{fontSize:13,color:"var(--muted, #64748b)",marginBottom:12}}>Private service-team queue from verified customer conversations. These requests are not confirmed appointments.</p>
   <div className="tablewrap" role="region" aria-label="Pending customer service follow-ups">
    <table className="crm-table"><thead><tr><th>Customer</th><th>Reason</th><th>Requested callback</th><th>Next action</th></tr></thead>
    <tbody>{actions.map(item=><tr key={item.id}>
     <td><strong>{item.customer_name||"Customer"}</strong><div style={{fontSize:12}}>{item.mobile}</div></td>
     <td>{({advisor_quote:"Estimate requested",callback_review:"Callback needs review",sold_vehicle:"Vehicle sold",do_not_call:"Do not call",service_record_dispute:"Service record dispute"} as Record<string,string>)[item.kind]??"Service follow-up"}</td>
     <td>{item.requested_at?new Date(item.requested_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}):"To be agreed"}</td>
     <td style={{maxWidth:380}}>{item.details}</td>
    </tr>)}</tbody></table>
   </div>
  </section>}
  <WorkflowManager kind="callbacks" records={(data??[]) as WorkflowRecord[]} dealershipId={membership.dealership_id} canManage={canPrepare(membership.role)}/>
 </CallbacksDirectory>;
}
