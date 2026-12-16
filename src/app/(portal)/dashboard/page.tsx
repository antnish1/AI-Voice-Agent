"use client";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";
import "./dashboard-crisp.css";
import {EmptyState} from "@/components/empty-state";
import {LoadingLink as Link} from "@/components/loading-link";
import RecordLink from "next/link";
import {CampaignPeriodFilter} from "@/components/motion/campaign-period-filter";
import {CampaignLifecycleRefresh} from "@/components/campaign-lifecycle-refresh";
import {CountUp} from "@/components/motion/count-up";
import {CampaignActivityChart} from "@/components/motion/campaign-activity-chart";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export default function Page(){return <PortalData<Data> module="dashboard" title="Dashboard" query >{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 const {greeting,userName,canCreate,metrics,chartPeriod,params,today,daily,days,periodCampaignCount,chartInvalid,recent,activity,transitionTimes}=data;
 const recentDetails=new Map(data.recentDetails),dealerNames=new Map(data.dealerNames),displayMap=new Map(data.displayEntries),hrefMap=new Map(data.hrefEntries);
 const display=(c:Data["recent"][number])=>displayMap.get(c.id)??c.status;
 const campaignHref=(c:Data["recent"][number])=>hrefMap.get(c.id)??"/campaigns";
 const formatted=(date:string)=>new Date(date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});
 return <div className="ref-dashboard dashboard-reference"><CampaignLifecycleRefresh times={transitionTimes}/>
 <section className="dashboard-hero" aria-label="Dashboard welcome"><div className="dashboard-hero-copy"><img className="portal-dashboard-heading-art" src="/assets/artwork/users-header.webp" alt="" aria-hidden="true"/><h1>{greeting}, <strong>{userName}!</strong></h1></div>
<div className="dashboard-reference-toolbar"><div className="ref-dashboard-heading-actions">{canCreate&&<Link href="/campaigns/new" className="ref-create-button">＋ &nbsp; Create Campaign</Link>}</div></div></section>
 <div className="ref-kpi-grid dashboard-separated-kpis" aria-label="Dashboard key metrics">{metrics.map((m,index)=><Link key={m.name} href={["/customers?summary=all","/campaigns","/campaigns?status=Active","/campaigns?status=Ended","/campaigns?status=Pending","/call-logs"][index]} aria-label={"View "+m.name} className={"ref-kpi-card tone-"+m.tone+" unified-summary-card unified-summary-navigation"}><div className={"ref-kpi-icon tone-"+m.tone}>{index===3?<span className="ref-kpi-ended-robot" aria-hidden="true"/>:<span className={"ref-kpi-robot-art ref-kpi-robot-"+index} aria-hidden="true"/>}</div><span className="ref-kpi-label">{m.name}</span><CountUp className="ref-kpi-value" value={m.value}/></Link>)}</div>
 <div className="ref-dashboard-columns">
 <div className="ref-dashboard-left">
  <section className="ref-dashboard-panel ref-performance"><div className="ref-panel-header"><div><h2><span className="ref-heading-icon dashboard-heading-art" aria-hidden="true"><img src="/assets/artwork/reports-icon.webp" alt="" width={26} height={26}/></span> Campaign <span className="dashboard-title-accent">Performance</span></h2></div><CampaignPeriodFilter period={chartPeriod} from={params.chartFrom??today} to={params.chartTo??today} today={today}/></div>
   <CampaignActivityChart daily={daily} days={days}/>
   <div className="ref-chart-footer"><span><i/> Campaigns created</span><span>{periodCampaignCount} records in selected period</span></div>
   {chartInvalid&&<p role="alert">Select a valid chart date range within the dashboard period (IST).</p>}
   {periodCampaignCount===0&&<p className="ref-chart-empty">No campaigns created in this period. Charts will update with real data.</p>}
  </section>
  <section className="ref-dashboard-panel ref-recent-campaigns"><div className="ref-panel-header"><h2><span className="ref-heading-icon dashboard-heading-art" aria-hidden="true"><img src="/assets/artwork/campaigns-megaphone.webp" alt="" width={26} height={26}/></span> Recent <span className="dashboard-title-accent">Campaigns</span></h2><Link href="/campaigns">View All</Link></div>
   <div className="tablewrap"><table className="ref-campaign-table"><thead><tr><th>Campaign Name</th><th>Dealership Name</th><th>Agent</th><th>Type</th><th>Contacts</th><th>Status</th><th>Calls</th><th title="Answered calls divided by recorded call attempts">Answer Rate</th></tr></thead><tbody>{recent.length?recent.map(c=><tr key={c.id} className="dashboard-clickable-campaign"><td><RecordLink href={campaignHref(c)} prefetch={false} className="dashboard-campaign-row-link" aria-label={"Open campaign "+c.name}><strong>{c.name}</strong><small>{formatted(c.created_at)}</small></RecordLink></td><td>{dealerNames.get(c.dealership_id)??"Dealership unavailable"}</td><td>{recentDetails.get(c.id)?.agent??"—"}</td><td>{recentDetails.get(c.id)?.type??"—"}</td><td>{recentDetails.get(c.id)?.contacts??"—"}</td><td><span className={"ref-campaign-status campaign-status-badge campaign-status-"+display(c).toLowerCase()}>{display(c)}</span></td><td>{recentDetails.get(c.id)?.calls??"—"}</td><td>{recentDetails.get(c.id)?.answerRate??"—"}</td></tr>):<tr><td colSpan={8} className="ref-table-empty"><EmptyState compact kind="campaigns" title="No campaigns yet" description="Campaigns will appear here once created."/></td></tr>}</tbody></table></div>
   {Array.from(recentDetails.values()).some(x=>x.unavailable)&&<p role="status">Some campaign metrics are unavailable. Refresh to try again.</p>}
  </section>
 </div>
 <div className="ref-dashboard-right">
  <section className="ref-dashboard-panel ref-activity"><div className="ref-panel-header"><h2><span className="ref-heading-icon dashboard-heading-art" aria-hidden="true"><img src="/assets/artwork/average-call-duration-stopwatch.webp" alt="" width={26} height={26}/></span> Recent Activity</h2><Link href="/campaigns">View All</Link></div><div className="ref-activity-list">{activity.length?activity.map(item=><RecordLink href={item.href} prefetch={false} className="ref-activity-item dashboard-activity-link" key={item.key}><span className={"ref-activity-icon tone-"+item.tone+(item.tone.startsWith("campaign-")?" campaign-status-"+item.tone.slice(9):"")}>{item.icon}</span><div className={item.tone.startsWith("campaign-")?"dashboard-activity-campaign-name":undefined}>{item.tone.startsWith("campaign-")?<><strong>{item.detail}</strong><span className={"ref-campaign-status campaign-status-badge campaign-status-"+item.tone.slice(9)+" dashboard-activity-status"}>{item.title.replace("Campaign · ","")}</span></>:<><strong>{item.title}</strong><p>{item.detail}</p></>}</div><time dateTime={item.at}>{formatted(item.at)}</time></RecordLink>):<EmptyState compact kind="activity" title="No recent activity" description="Campaign and import activity will appear here."/>}</div></section>
 </div>
 </div>
 </div>;
}
