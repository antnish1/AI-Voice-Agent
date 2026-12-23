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
  {!!actions?.length&&<section className="cb-followups" aria-labelledby="cb-followups-title">
   <header className="cb-followups-hero"><span className="cb-followups-hero-icon" aria-hidden="true">🎧</span><div className="cb-followups-hero-copy"><h2 id="cb-followups-title">Service follow-ups needing attention</h2><p>Private service-team queue from verified customer conversations.</p></div><span className="cb-followups-hero-car" aria-hidden="true">🚘</span></header>
   <div className="cb-followups-body" role="region" aria-label="Pending customer service follow-ups">
    <div className="cb-followups-head" aria-hidden="true"><span>♙ &nbsp; Customer</span><span>▤ &nbsp; Reason</span><span>▣ &nbsp; Requested Callback</span><span>⚡ &nbsp; Next Action</span></div>
    <div className="cb-followups-rows">{actions.map(item=><div className="cb-followups-row" key={item.id}>
     <div className="cb-followups-customer"><span className="cb-followups-avatar" aria-hidden="true">{(item.customer_name||"C").trim().charAt(0).toUpperCase()}</span><div><strong>{item.customer_name||"Customer"}</strong><span>{item.mobile}</span>{itUser&&<span>{dealershipNames[item.dealership_id]??"Assigned dealership"}</span>}</div></div>
     <div><span className="cb-followups-reason"><span aria-hidden="true">▤</span>{({advisor_quote:"Estimate requested",callback_review:"Callback needs review",sold_vehicle:"Vehicle sold",do_not_call:"Do not call",service_record_dispute:"Service record dispute"} as Record<string,string>)[item.kind]??"Service follow-up"}</span></div>
     <div><span className={item.requested_at?"cb-followups-date":"cb-followups-date cb-followups-tba"}><span aria-hidden="true">◷</span>{item.requested_at?new Date(item.requested_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}):"To be agreed"}</span></div>
     <div className="cb-followups-action"><details className="cb-followups-action-details"><summary><span className="cb-followups-action-preview">{item.details}</span><span className="cb-followups-view-more">View More</span></summary><p className="cb-followups-action-full">{item.details}</p></details></div>
    </div>)}</div>
   </div>
  </section>}
  <WorkflowManager kind="callbacks" records={callbackRows} dealershipId={data.dealershipId} canManage={data.canManage} dealershipNames={dealershipNames} callbackTable={callbackTable}/>
 </CallbacksDirectory>;

}
