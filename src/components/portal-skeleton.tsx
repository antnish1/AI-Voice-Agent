"use client";
import {usePathname} from "next/navigation";
import "./portal-skeleton.css";
function Bar({width="100%"}:{width?:string}){return <span className="ps-bar" style={{width}}/>;}
function Metrics({count}:{count:number}){return <div className="ps-metrics" style={{gridTemplateColumns:"repeat("+count+",minmax(0,1fr))"}}>{Array.from({length:count},(_,i)=><div className="ps-card ps-metric" key={i}><Bar width="55%"/><div><span className="ps-block ps-icon"/><Bar width="30%"/></div></div>)}</div>;}
function Rows({count=7}:{count?:number}){return <div className="ps-card ps-rows"><div className="ps-row ps-table-head">{Array.from({length:5},(_,i)=><Bar key={i} width="70%"/>)}</div>{Array.from({length:count},(_,i)=><div className="ps-row" key={i}>{Array.from({length:5},(_,j)=><Bar key={j} width={j===0?"90%":"65%"}/>)}</div>)}</div>;}
function Cards(){return <div className="ps-cards">{Array.from({length:6},(_,i)=><div key={i} className="ps-card ps-agent"><span className="ps-block ps-icon"/><Bar width="70%"/><Bar width="50%"/><Bar/></div>)}</div>;}
function Chart(){return <div className="ps-card ps-chart"><Bar width="36%"/><div className="ps-chart-bars">{[26,48,32,76,52,39,63,34,54,72,43,59].map((h,i)=><span key={i} className="ps-block" style={{height:h+"%"}}/>)}</div><Bar width="45%"/></div>;}
function Activity(){return <div className="ps-card ps-activity"><Bar width="42%"/>{Array.from({length:8},(_,i)=><div key={i}><span className="ps-block ps-icon"/><section><Bar width="80%"/><Bar width="56%"/></section></div>)}</div>;}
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
function ReportsSkeleton(){return <>
 <Metrics count={4}/>
 <div className="ps-reports-charts">
  <div className="ps-card ps-report-chart"><Bar width="36%"/><div className="ps-report-bars">{[42,72,50,84,65,45,76,58].map((height,i)=><div key={i}>{[1,.7,.45].map((ratio,j)=><span key={j} className="ps-block" style={{height:height*ratio+"%"}}/>)}</div>)}</div><Bar width="55%"/></div>
  <div className="ps-card ps-report-chart"><Bar width="38%"/><div className="ps-report-donut-body"><div className="ps-block ps-report-donut"><span/></div><div className="ps-report-legend">{Array.from({length:5},(_,i)=><div key={i}><span className="ps-block"/><Bar width="65%"/><Bar width="18%"/></div>)}</div></div><Bar width="45%"/></div>
 </div>
 <div className="ps-report-toolbar">{Array.from({length:4},(_,i)=><Bar key={i} width={i===3?"28%":"15%"}/>)}</div>
 <Rows count={6}/>
 </>;}
export function PortalTableSkeleton({title}:{title:string}){return <section className="ps-root" role="status" aria-busy="true" aria-label={"Loading "+title}><span className="sr-only">Loading {title}</span><div aria-hidden="true"><Rows count={5}/></div></section>;}
export function PortalSkeleton({module,title}:{module?:string;title?:string}){
 const path=usePathname();const kind=module??path.split("/")[1]??"dashboard";
 const settings=kind==="settings"||kind==="voice-profiles",agents=kind==="agents";
 return <section className="ps-root" role="status" aria-live="polite" aria-busy="true" aria-label={"Loading "+(title??"page")}><span className="sr-only">Loading {title??"page"}</span><div aria-hidden="true" className="ps-content">
 {kind==="campaigns"||kind==="campaign-outbound"?null:<div className="ps-heading"><Bar width="29%"/><Bar width="110px"/></div>}
 {kind==="campaign-outbound"?<CampaignReviewSkeleton/>:kind==="campaigns"?<CampaignsSkeleton/>:kind==="reports"?<ReportsSkeleton/>:kind==="customers"?<><div className="ps-heading"><Bar width="40%"/><Bar width="25%"/></div><Rows count={10}/></>:kind==="dashboard"?<><Metrics count={6}/><div className="ps-dashboard"><div><Chart/><Rows count={4}/></div><Activity/></div></>:settings?<div className="ps-settings"><div className="ps-card ps-settings-nav">{Array.from({length:8},(_,i)=><Bar key={i} width="85%"/>)}</div><div><Cards/></div></div>:agents?<><Metrics count={4}/><Cards/></>:<><Metrics count={4}/><div className="ps-heading"><Bar width="40%"/><Bar width="25%"/></div>{kind==="appointments"?<div className="ps-calendar"><Cards/><Rows count={4}/></div>:<Rows/>}</>}
 </div></section>;
}
