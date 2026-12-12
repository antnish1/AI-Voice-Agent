"use client";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";
import "./callback-redesign.css";
import {CallbacksDirectory} from "./callbacks-directory";
import {WorkflowManager} from "../workflow-manager";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export default function Page(){return <PortalData<Data> module="callbacks" title="Callbacks" >{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 const {actions,callbackRows,dealershipNames,callbackTable,itUser}=data;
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
  <WorkflowManager kind="callbacks" records={callbackRows} dealershipId={data.dealershipId} canManage={data.canManage} dealershipNames={dealershipNames} callbackTable={callbackTable}/>
 </CallbacksDirectory>;

}
