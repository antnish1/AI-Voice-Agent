"use client";
import {usePathname} from "next/navigation";
import "./portal-skeleton.css";
function Bar({width="100%"}:{width?:string}){return <span className="ps-bar" style={{width}}/>;}
function Metrics({count}:{count:number}){return <div className="ps-metrics" style={{gridTemplateColumns:"repeat("+count+",minmax(0,1fr))"}}>{Array.from({length:count},(_,i)=><div className="ps-card ps-metric" key={i}><Bar width="55%"/><div><span className="ps-block ps-icon"/><Bar width="30%"/></div></div>)}</div>;}
function Rows({count=7}:{count?:number}){return <div className="ps-card ps-rows"><div className="ps-row ps-table-head">{Array.from({length:5},(_,i)=><Bar key={i} width="70%"/>)}</div>{Array.from({length:count},(_,i)=><div className="ps-row" key={i}>{Array.from({length:5},(_,j)=><Bar key={j} width={j===0?"90%":"65%"}/>)}</div>)}</div>;}
function Cards(){return <div className="ps-cards">{Array.from({length:6},(_,i)=><div key={i} className="ps-card ps-agent"><span className="ps-block ps-icon"/><Bar width="70%"/><Bar width="50%"/><Bar/></div>)}</div>;}
function Chart(){return <div className="ps-card ps-chart"><Bar width="36%"/><div className="ps-chart-bars">{[26,48,32,76,52,39,63,34,54,72,43,59].map((h,i)=><span key={i} className="ps-block" style={{height:h+"%"}}/>)}</div><Bar width="45%"/></div>;}
function Activity(){return <div className="ps-card ps-activity"><Bar width="42%"/>{Array.from({length:8},(_,i)=><div key={i}><span className="ps-block ps-icon"/><section><Bar width="80%"/><Bar width="56%"/></section></div>)}</div>;}
function DashboardSkeleton(){return <div className="ps-new-dashboard"><div className="ps-new-dashboard-heading"><Bar width="230px"/><Bar width="135px"/></div><div className="ps-new-dashboard-overview"><div className="ps-card ps-new-dashboard-campaign"><Bar width="185px"/><div className="ps-new-dashboard-table"><div className="ps-new-dashboard-table-row ps-new-dashboard-table-head">{Array.from({length:5},(_,i)=><Bar key={i} width="72%"/>)}</div>{Array.from({length:2},(_,i)=><div className="ps-new-dashboard-table-row" key={i}>{Array.from({length:5},(_,j)=><Bar key={j} width={j===0?"85%":"28%"}/>)}</div>)}</div></div><div className="ps-card ps-new-dashboard-outcomes"><div className="ps-new-dashboard-panel-heading"><Bar width="105px"/><Bar width="125px"/></div><div className="ps-new-dashboard-chart"><span className="ps-block ps-new-dashboard-donut"/><div>{Array.from({length:6},(_,i)=><div key={i}><span className="ps-block ps-new-dashboard-dot"/><Bar width="75%"/><Bar width="15%"/></div>)}</div></div></div></div><div className="ps-card ps-new-dashboard-appointments"><div className="ps-new-dashboard-month"><div className="ps-new-dashboard-panel-heading"><Bar width="160px"/><Bar width="55px"/></div><div className="ps-new-dashboard-week">{Array.from({length:7},(_,i)=><Bar key={i} width="55%"/>)}</div><div className="ps-new-dashboard-days">{Array.from({length:35},(_,i)=><span className="ps-block" key={i}/>)}</div><Bar width="95%"/></div><div className="ps-new-dashboard-bookings"><div className="ps-new-dashboard-panel-heading"><Bar width="185px"/><Bar width="115px"/></div>{Array.from({length:3},(_,i)=><div className="ps-new-dashboard-booking" key={i}><Bar width="95px"/><div><span className="ps-block ps-icon"/><Bar width="28%"/><Bar width="23%"/><Bar width="18%"/></div></div>)}</div></div></div>;}
function CampaignsSkeleton(){return <>
 <div className="ps-campaign-heading"><span className="ps-block ps-campaign-robot"/><Bar width="165px"/><span className="ps-campaign-heading-action"><Bar width="115px"/></span></div>
 <div className="ps-campaign-metrics">{Array.from({length:7},(_,i)=><div className="ps-card ps-campaign-metric" key={i}><span className="ps-block ps-icon"/><div><Bar width="85%"/><Bar width="40%"/></div></div>)}</div>
 <div className="ps-campaign-toolbar"><Bar width="145px"/><div><Bar width="220px"/><Bar width="105px"/></div></div>
 <Rows count={8}/>
 </>;}
function CampaignReviewSkeleton(){return <>
 <div className="ps-campaign-heading"><span className="ps-block ps-campaign-robot"/><Bar width="170px"/></div>
 <div className="ps-campaign-review-summary">
  <div className="ps-card"><Bar width="42%"/><div className="ps-campaign-review-lines"><Bar width="78%"/><Bar width="61%"/><Bar width="86%"/></div></div>
  <div className="ps-card"><Bar width="48%"/><div className="ps-campaign-review-lines"><Bar width="72%"/><Bar width="64%"/><Bar width="83%"/></div></div>
 </div>
 <div className="ps-card ps-campaign-review-records"><Bar width="30%"/><Rows count={5}/></div>
 </>;}
/* Dedicated layouts mirror each screen's first visible structure; no mock data is exposed. */
function ShellHeading({action=true}:{action?:boolean}){return <div className="ps-page-heading"><span className="ps-block ps-page-art"/><Bar width="145px"/>{action&&<div className="ps-page-heading-action"><Bar width="120px"/></div>}</div>;}
function CompactToolbar({tabs=0,search=true}:{tabs?:number;search?:boolean}){return <div className="ps-page-toolbar"><div className="ps-page-tab-bars">{Array.from({length:tabs},(_,i)=><Bar key={i} width={i%3===0?"115px":"95px"}/>)}</div>{search&&<div className="ps-page-search"><Bar width="70%"/></div>}</div>;}
function SummaryRow({count=4}:{count?:number}){return <div className="ps-page-stats" style={{gridTemplateColumns:"repeat("+count+",minmax(0,1fr))"}}>{Array.from({length:count},(_,i)=><div className="ps-card ps-page-stat" key={i}><span className="ps-block ps-icon"/><div><Bar width="70%"/><Bar width="40%"/></div></div>)}</div>;}
function CallLogsSkeleton(){return <div className="ps-directory"><div className="ps-directory-top"><Bar width="110px"/><Bar width="280px"/><span className="ps-directory-end"><Bar width="115px"/></span></div><Rows count={12}/><div className="ps-directory-footer"><Bar width="170px"/><Bar width="85px"/></div></div>;}
function AppointmentsSkeleton(){return <><ShellHeading/><CompactToolbar tabs={4}/><div className="ps-card ps-new-dashboard-appointments"><div className="ps-new-dashboard-month"><div className="ps-new-dashboard-panel-heading"><Bar width="160px"/><Bar width="55px"/></div><div className="ps-new-dashboard-week">{Array.from({length:7},(_,i)=><Bar key={i} width="55%"/>)}</div><div className="ps-new-dashboard-days">{Array.from({length:35},(_,i)=><span className="ps-block" key={i}/>)}</div><Bar width="95%"/></div><div className="ps-new-dashboard-bookings"><div className="ps-new-dashboard-panel-heading"><Bar width="185px"/><Bar width="115px"/></div>{Array.from({length:3},(_,i)=><div className="ps-new-dashboard-booking" key={i}><Bar width="95px"/><div><span className="ps-block ps-icon"/><Bar width="28%"/><Bar width="23%"/><Bar width="18%"/></div></div>)}</div></div></>;}
function CustomersSkeleton(){return <><ShellHeading/><CompactToolbar tabs={1}/><Rows count={12}/></>;}
function CampaignProgressSkeleton(){return <><ShellHeading/><CompactToolbar tabs={4}/><Rows count={10}/></>;}
function DocumentsSkeleton(){return <><ShellHeading/><CompactToolbar tabs={2}/><Rows count={10}/></>;}
function OperationsSkeleton({kind}:{kind:"callbacks"|"driver-assignments"|"pickup-drop"}){return <><ShellHeading/><SummaryRow count={kind==="driver-assignments"?3:4}/><CompactToolbar tabs={kind==="callbacks"?3:2}/><Rows count={9}/></>;}
function ReportsSkeleton(){return <>
 <div className="ps-report-current-heading"><span className="ps-block ps-report-current-icon"/><Bar width="105px"/><span className="ps-report-current-actions"><Bar width="114px"/><Bar width="108px"/><Bar width="134px"/></span></div>

 <div className="ps-report-current-analytics"><Bar width="135px"/><Bar width="155px"/></div>
 <div className="ps-report-current-toolbar"><div>{Array.from({length:5},(_,i)=><Bar key={i} width={i===3?"90px":"105px"}/>)}</div><Bar width="230px"/></div>
 <Rows count={10}/>
 </>;}
export function PortalTableSkeleton({title}:{title:string}){return <section className="ps-root" role="status" aria-busy="true" aria-label={"Loading "+title}><span className="sr-only">Loading {title}</span><div aria-hidden="true"><Rows count={5}/></div></section>;}
export function PortalSkeleton({module,title}:{module?:string;title?:string}){
 const path=usePathname();const kind=module??path.split("/")[1]??"dashboard";
 const settings=kind==="settings"||kind==="voice-profiles",agents=kind==="agents";
 return <section className="ps-root" role="status" aria-live="polite" aria-busy="true" aria-label={"Loading "+(title??"page")}><span className="sr-only">Loading {title??"page"}</span><div aria-hidden="true" className="ps-content">
 {["dashboard","campaigns","campaign-outbound","reports","call-logs","appointments","customers","campaign-progress","documents","callbacks","driver-assignments","pickup-drop"].includes(kind)?null:<div className="ps-heading"><Bar width="29%"/><Bar width="110px"/></div>}
 {kind==="campaign-outbound"?<CampaignReviewSkeleton/>:kind==="campaigns"?<CampaignsSkeleton/>:kind==="reports"?<ReportsSkeleton/>:kind==="customers"?<CustomersSkeleton/>:kind==="call-logs"?<CallLogsSkeleton/>:kind==="appointments"?<AppointmentsSkeleton/>:kind==="campaign-progress"?<CampaignProgressSkeleton/>:kind==="documents"?<DocumentsSkeleton/>:kind==="callbacks"||kind==="driver-assignments"||kind==="pickup-drop"?<OperationsSkeleton kind={kind}/>:kind==="dashboard"?<DashboardSkeleton/>:settings?<div className="ps-settings"><div className="ps-card ps-settings-nav">{Array.from({length:8},(_,i)=><Bar key={i} width="85%"/>)}</div><div><Cards/></div></div>:agents?<><Metrics count={4}/><Cards/></>:<><Metrics count={4}/><div className="ps-heading"><Bar width="40%"/><Bar width="25%"/></div>{kind==="appointments"?<div className="ps-calendar"><Cards/><Rows count={4}/></div>:<Rows/>}</>}
 </div></section>;
}
