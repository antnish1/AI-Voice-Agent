import {isItSuperUser} from "@/lib/it-access";
import {EmptyState} from "@/components/empty-state";
import {LoadingLink as Link} from "@/components/loading-link";
import RecordLink from "next/link";
import {CampaignPeriodFilter} from "@/components/motion/campaign-period-filter";
import {CampaignLifecycleRefresh} from "@/components/campaign-lifecycle-refresh";
import {campaignDisplayStatus,campaignTransitionTimes,type CampaignSchedule} from "@/lib/campaign-display-status";
import {CountUp} from "@/components/motion/count-up";
import {CampaignActivityChart} from "@/components/motion/campaign-activity-chart";
import {requireMembership,canCreateCampaign} from "@/lib/auth";
import "./dashboard-crisp.css";

type Campaign={historical_read_only?:boolean;dealership_id:string;id:string;name:string;status:string;created_at:string};
type ImportBatch={id:string;dealership_id:string;filename:string;imported_rows:number;rejected_rows:number;created_at:string};
const localDate=(date:string|Date)=>new Date(date).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"});
const formatted=(date:string)=>new Date(date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});
export default async function Dashboard({searchParams}:{searchParams:Promise<{days?:string;period?:string;from?:string;to?:string;chartPeriod?:string;chartFrom?:string;chartTo?:string}>}){
 const {supabase,user,membership,memberships}=await requireMembership();if(!membership)return null;
 const canCreate=canCreateCampaign(membership.role);
 const profileName=typeof user.user_metadata?.display_name==="string"?user.user_metadata.display_name.trim():"";
 const fallbackName=(user.email??"").split("@")[0]?.trim()||"there";
 const userName=(profileName||fallbackName).slice(0,80);
 const id=membership.dealership_id;
 const itUser=isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
 const params=await searchParams;
 const period=["all","mtd","today","90","custom"].includes(params.period??"")?params.period!:"all";
 const today=localDate(new Date());
 const shift=(date:string,n:number)=>new Date(Date.parse(date+"T00:00:00+05:30")+n*86400000).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});
 const valid=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00+05:30"))&&localDate(v+"T00:00:00+05:30")===v;
 const from=period==="today"?today:period==="mtd"?today.slice(0,7)+"-01":period==="90"?shift(today,-89):period==="custom"&&valid(params.from)?params.from:"";
 const to=period==="custom"&&valid(params.to)?params.to:period==="all"?"":today;
 const invalid=!!(from&&to&&from>to);
 const lower=from?new Date(from+"T00:00:00+05:30").toISOString():"";
 const upper=to?new Date(Date.parse(to+"T00:00:00+05:30")+86400000).toISOString():"";
 const scoped=<T extends {gte:(column:string,value:string)=>T;lt:(column:string,value:string)=>T}>(q:T,column="created_at"):T=>{if(invalid)return q.gte(column,"9999-01-01T00:00:00Z");if(lower)q=q.gte(column,lower);if(upper)q=q.lt(column,upper);return q;};
 // Match the reporting-date fallback without changing stored call timestamps.
 const callScoped=<T extends {or:(filters:string)=>T;gte:(column:string,value:string)=>T}>(q:T):T=>{
  if(invalid)return q.gte("started_at","9999-01-01T00:00:00Z");
  if(!lower&&!upper)return q;
  const bounds=(column:string)=>[lower?column+".gte."+lower:"",upper?column+".lt."+upper:""].filter(Boolean);
  return q.or(["and("+bounds("started_at").join(",")+")","and(started_at.is.null,"+bounds("attempted_at").join(",")+")","and(started_at.is.null,attempted_at.is.null,"+bounds("ended_at").join(",")+")","and(started_at.is.null,attempted_at.is.null,ended_at.is.null,"+bounds("last_synced_at").join(",")+")"].join(","));
 };
 const chartPeriod=["all","today","mtd","custom"].includes(params.chartPeriod??"")?params.chartPeriod!:"all";
 const chartCustomValid=valid(params.chartFrom)&&valid(params.chartTo)&&params.chartFrom<=params.chartTo&&params.chartTo<=today;
 const ownFrom=chartPeriod==="today"?today:chartPeriod==="mtd"?today.slice(0,7)+"-01":chartPeriod==="custom"&&chartCustomValid?params.chartFrom!:"";
 const ownTo=chartPeriod==="custom"&&chartCustomValid?params.chartTo!:today;
 const chartFrom=from&&from>ownFrom?from:ownFrom;
 const chartTo=to&&to<ownTo?to:ownTo;
 const chartInvalid=invalid||(chartPeriod==="custom"&&!chartCustomValid)||!!(chartFrom&&chartFrom>chartTo);
 const fetchPeriod=async()=>{
  const rows:{id:string;created_at:string}[]=[];
  if(chartInvalid)return {data:rows,error:null};
  for(let offset=0;;offset+=500){
   let q=(itUser?supabase.from("campaigns").select("id,created_at"):supabase.from("campaigns").select("id,created_at").eq("dealership_id",id)).lt("created_at",shift(chartTo,1)+"T00:00:00+05:30");
   if(chartFrom)q=q.gte("created_at",chartFrom+"T00:00:00+05:30");
   const result=await q.order("created_at",{ascending:true}).order("id",{ascending:true}).range(offset,offset+499);
   if(result.error)return {data:rows,error:result.error};
   rows.push(...(result.data??[]));
   if((result.data??[]).length<500)return {data:rows,error:null};
  }
 };
 const loadLifecycleRows=async()=>{
  const campaigns:Campaign[]=[],launches=new Map<string,{provider_status:string|null;state:string;sarvam_campaign_id:string|null;dealership_id:string}>(),configs=new Map<string,{schedule?:CampaignSchedule;dealership_id:string}>();
  for(let offset=0;;offset+=500){const q=scoped(itUser?supabase.from("campaigns").select("id,name,status,created_at,dealership_id,historical_read_only"):supabase.from("campaigns").select("id,name,status,created_at,dealership_id,historical_read_only").eq("dealership_id",id));const r=await q.order("id").range(offset,offset+499);if(r.error)return {error:r.error,campaigns,launches,configs};campaigns.push(...(r.data??[]));if((r.data??[]).length<500)break;}
  for(let i=0;i<campaigns.length;i+=100){const ids=campaigns.slice(i,i+100).map(c=>c.id);const [l,s]=await Promise.all([supabase.from("voice_campaign_launches").select("campaign_id,dealership_id,provider_status,state,sarvam_campaign_id").in("campaign_id",ids),supabase.from("campaign_draft_configs").select("campaign_id,dealership_id,configuration").in("campaign_id",ids)]);if(l.error||s.error)return {error:l.error||s.error,campaigns,launches,configs};for(const x of l.data??[])launches.set(x.campaign_id,x);for(const x of s.data??[])configs.set(x.campaign_id,{...(x.configuration as {schedule?:CampaignSchedule}),dealership_id:x.dealership_id});}
  return {error:null,campaigns,launches,configs};
 };
 const [customerCount,campaignCount,approvalCount,approvedCount,recentCampaigns,periodCampaigns,recentImports,callCount,answeredCount,lifecycleRows]=await Promise.all([
  scoped((itUser?supabase.from("customers").select("id",{count:"exact",head:true}):supabase.from("customers").select("id",{count:"exact",head:true}).eq("dealership_id",id))),
  scoped((itUser?supabase.from("campaigns").select("id",{count:"exact",head:true}):supabase.from("campaigns").select("id",{count:"exact",head:true}).eq("dealership_id",id))),
  scoped((itUser?supabase.from("campaigns").select("id",{count:"exact",head:true}):supabase.from("campaigns").select("id",{count:"exact",head:true}).eq("dealership_id",id)).in("status",["DRAFT","PENDING","PENDING_MANAGER_APPROVAL"])),
  scoped((itUser?supabase.from("campaigns").select("id",{count:"exact",head:true}):supabase.from("campaigns").select("id",{count:"exact",head:true}).eq("dealership_id",id)).eq("status","APPROVED")),
  scoped((itUser?supabase.from("campaigns").select("id,name,status,created_at,dealership_id,historical_read_only"):supabase.from("campaigns").select("id,name,status,created_at,dealership_id,historical_read_only").eq("dealership_id",id))).order("created_at",{ascending:false}).limit(12),
  fetchPeriod(),
  scoped((itUser?supabase.from("customer_import_batches").select("id,dealership_id,filename,imported_rows,rejected_rows,created_at"):supabase.from("customer_import_batches").select("id,dealership_id,filename,imported_rows,rejected_rows,created_at").eq("dealership_id",id))).order("created_at",{ascending:false}).limit(12),
  callScoped((itUser?supabase.from("voice_call_records").select("id",{count:"exact",head:true}):supabase.from("voice_call_records").select("id",{count:"exact",head:true}).eq("dealership_id",id))),
  callScoped((itUser?supabase.from("voice_call_records").select("id",{count:"exact",head:true}):supabase.from("voice_call_records").select("id",{count:"exact",head:true}).eq("dealership_id",id)).eq("status","answered")),
  loadLifecycleRows()
 ]);
 if([customerCount,campaignCount,approvalCount,approvedCount,recentCampaigns,periodCampaigns,recentImports,callCount,answeredCount,lifecycleRows].some(x=>x.error))throw new Error("Could not load dealership dashboard.");
 const activityCampaigns=(recentCampaigns.data??[]) as Campaign[];
 const recent=activityCampaigns.slice(0,5);
 const recentDealerIds=Array.from(new Set(recent.map(c=>c.dealership_id)));
 const dealerNames=new Map<string,string>();
 if(itUser&&recentDealerIds.length){
  const {data,error}=await supabase.from("dealerships").select("id,name").in("id",recentDealerIds);
  if(error)throw new Error("Could not load recent campaign dealerships.");
  for(const dealer of data??[])dealerNames.set(dealer.id,dealer.name);
 }else if(!itUser&&membership.dealerships?.name){dealerNames.set(id,membership.dealerships.name);}
 // Per-campaign lifetime totals, constrained to the authorized recent campaign and its tenant.
 const recentDetails=new Map(await Promise.all(recent.map(async c=>{
  const [config,batch,link]=await Promise.all([
   supabase.from("campaign_draft_configs").select("configuration").eq("campaign_id",c.id).eq("dealership_id",c.dealership_id).maybeSingle(),
   supabase.from("campaign_recipient_batches").select("eligible_records").eq("campaign_id",c.id).eq("dealership_id",c.dealership_id).maybeSingle(),
   supabase.from("voice_campaign_links").select("sarvam_campaign_id,agent_id").eq("campaign_id",c.id).eq("dealership_id",c.dealership_id).maybeSingle()
  ]);
  const setup=config.data?.configuration as {agent_label?:string}|null|undefined;
  const agentId=link.data?.agent_id||setup?.agent_label||"";
  const agent=agentId==="Conversatio-95f7d6e8-61a2"?"Kajal":agentId||"Not configured";
  let calls:number|null=null,answered:number|null=null;
  if(!link.error){
   if(!link.data?.sarvam_campaign_id){calls=0;answered=0;}
   else{
    const [total,connected]=await Promise.all([
     supabase.from("voice_call_records").select("id",{count:"exact",head:true}).eq("dealership_id",c.dealership_id).eq("sarvam_campaign_id",link.data.sarvam_campaign_id),
     supabase.from("voice_call_records").select("id",{count:"exact",head:true}).eq("dealership_id",c.dealership_id).eq("sarvam_campaign_id",link.data.sarvam_campaign_id).eq("status","answered")
    ]);
    if(!total.error)calls=total.count;
    if(!connected.error)answered=connected.count;
   }
  }
  return [c.id,{agent:config.error&&!link.data?.agent_id?"Unavailable":agent,type:batch.data||link.data?"Outbound":"—",contacts:batch.error?null:batch.data?.eligible_records??null,calls,answerRate:calls!==null&&calls>0&&answered!==null?(100*answered/calls).toFixed(1).replace(/\.0$/,"")+"%":"—",unavailable:!!(config.error||batch.error||link.error)||calls===null||answered===null}] as const;
 })));
 const now=Date.now();
 const lifecycle=(c:Campaign)=>{const l=lifecycleRows.launches.get(c.id),s=lifecycleRows.configs.get(c.id);return {schedule:s?.dealership_id===c.dealership_id?s.schedule:undefined,launched:l?.dealership_id===c.dealership_id&&!!l.sarvam_campaign_id&&["cohort_submitted","cohort_completed"].includes(l.state),launchState:l?.dealership_id===c.dealership_id?l.state:undefined,historical:c.historical_read_only,now};};
 const display=(c:Campaign)=>{const l=lifecycleRows.launches.get(c.id);return campaignDisplayStatus(c.status,l?.dealership_id===c.dealership_id?l.provider_status:undefined,lifecycle(c));};
 const campaignHref=(c:Campaign)=>c.historical_read_only?"/reports":"/campaigns/"+c.id+(display(c)==="Active"?"/progress":"/outbound");
 const countStatus=(status:string)=>lifecycleRows.campaigns.filter(c=>display(c)===status).length;
 const imports=(recentImports.data??[]) as ImportBatch[];
 const records=periodCampaigns.data??[];
 const first=chartFrom||(records.length?localDate(records[0].created_at):today);
 const days=Math.max(1,Math.round((Date.parse(chartTo+"T00:00:00Z")-Date.parse(first+"T00:00:00Z"))/86400000)+1);
 const bucketSize=Math.max(1,Math.ceil(days/60));
 const counts=new Map<string,number>();
 for(const record of records){const key=localDate(record.created_at);counts.set(key,(counts.get(key)??0)+1);}
 const label=(key:string)=>new Date(key+"T00:00:00Z").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:days>365?"numeric":undefined,timeZone:"UTC"});
 const daily=Array.from({length:Math.ceil(days/bucketSize)},(_,i)=>{
  const key=shift(first,i*bucketSize),end=shift(first,Math.min(days-1,(i+1)*bucketSize-1));
  let count=0;for(let j=i*bucketSize;j<Math.min(days,(i+1)*bucketSize);j++)count+=counts.get(shift(first,j))??0;
  return {key,label:key===end?label(key):label(key)+" – "+label(end),count};
 });
 const importHref=(x:ImportBatch)=>{
  const campaignId=/^campaign-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.csv$/i.exec(x.filename)?.[1];
  const query=new URLSearchParams();
  if(itUser)query.set("dealer",x.dealership_id);
  if(campaignId)query.set("campaign",campaignId);
  return "/customers"+(query.size?"?"+query.toString():"");
 };
 const activity=[...activityCampaigns.map(c=>({key:"c-"+c.id,href:campaignHref(c),title:"Campaign · "+display(c),detail:c.name,at:c.created_at,icon:"◫",tone:"campaign-"+display(c).toLowerCase()})),...imports.map(x=>({key:"i-"+x.id,href:importHref(x),title:"Customer list imported",detail:x.filename+" · "+x.imported_rows+" new",at:x.created_at,icon:"⇧",tone:"blue"}))].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,12);
 const hour=Number(new Intl.DateTimeFormat("en-GB",{hour:"numeric",hour12:false,timeZone:"Asia/Kolkata"}).format(new Date()));
 const greeting=hour<12?"Good Morning":hour<17?"Good Afternoon":"Good Evening";
 const metrics=[{name:"Total Customers",value:String(customerCount.count??0),note:itUser?"All dealerships":"Dealership records",icon:"♙",tone:"blue"},
 {name:"Total Campaigns",value:String(campaignCount.count??0),note:"All campaign states",icon:"◫",tone:"mint"},
 {name:"Active Campaigns",value:String(countStatus("Active")),note:"Active",icon:"▶",tone:"violet"},
 {name:"Ended Campaigns",value:String(countStatus("Ended")),note:"Ended",icon:"✓",tone:"mint"},
 {name:"Pending Campaigns",value:String(countStatus("Pending")),note:"Waiting to start",icon:"◷",tone:"amber"},
 {name:"Total Calls",value:String(callCount.count??0),note:String(answeredCount.count??0)+" answered",icon:"◕",tone:"blue"}];
 return <div className="ref-dashboard dashboard-reference"><CampaignLifecycleRefresh times={lifecycleRows.campaigns.flatMap(c=>campaignTransitionTimes(lifecycle(c)))}/>
 <section className="dashboard-hero" aria-label="Dashboard welcome"><div className="dashboard-hero-copy"><h1>{greeting}, <strong>{userName}!</strong></h1></div>
<div className="dashboard-reference-toolbar"><div className="ref-dashboard-heading-actions">{canCreate&&<Link href="/campaigns/new" className="ref-create-button">＋ &nbsp; Create Campaign</Link>}</div></div></section>
 <div className="ref-kpi-grid dashboard-separated-kpis" aria-label="Dashboard key metrics">{metrics.map((m,index)=><Link key={m.name} href={["/customers?summary=all","/campaigns","/campaigns?status=Active","/campaigns?status=Ended","/campaigns?status=Pending","/call-logs"][index]} aria-label={"View "+m.name} className={"ref-kpi-card tone-"+m.tone+" unified-summary-card unified-summary-navigation"}><div className={"ref-kpi-icon tone-"+m.tone}>{index===3?<span className="ref-kpi-ended-robot" aria-hidden="true"/>:<span className={"ref-kpi-robot-art ref-kpi-robot-"+index} aria-hidden="true"/>}</div><span className="ref-kpi-label">{m.name}</span><CountUp className="ref-kpi-value" value={m.value}/></Link>)}</div>
 <div className="ref-dashboard-columns">
 <div className="ref-dashboard-left">
  <section className="ref-dashboard-panel ref-performance"><div className="ref-panel-header"><div><h2><span className="ref-heading-icon dashboard-heading-art" aria-hidden="true"><img src="/assets/artwork/reports-icon.webp" alt="" width={26} height={26}/></span> Campaign <span className="dashboard-title-accent">Performance</span></h2></div><CampaignPeriodFilter period={chartPeriod} from={params.chartFrom??today} to={params.chartTo??today} today={today}/></div>
   <CampaignActivityChart daily={daily} days={days}/>
   <div className="ref-chart-footer"><span><i/> Campaigns created</span><span>{(periodCampaigns.data??[]).length} records in selected period</span></div>
   {chartInvalid&&<p role="alert">Select a valid chart date range within the dashboard period (IST).</p>}
   {(periodCampaigns.data??[]).length===0&&<p className="ref-chart-empty">No campaigns created in this period. Charts will update with real data.</p>}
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