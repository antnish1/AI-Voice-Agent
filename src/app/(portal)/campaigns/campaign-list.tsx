"use client";
import {recordedCampaignProgress,CAMPAIGN_PROGRESS_REFRESH_MS} from "@/lib/campaign-progress";
import {useMemo,useState,useEffect,useRef} from "react";
import {flushSync} from "react-dom";
import {usePortalRouter as useRouter} from "@/components/portal-data";
import {useSearchParams} from "next/navigation";
import Link from "next/link";
import {LoadingLink} from "@/components/loading-link";
import {EmptyState} from "@/components/empty-state";
import {Pagination} from "@/components/pagination";
import {campaignStatuses,normalizeCampaignStatusFilter,type CampaignDisplayStatus} from "@/lib/campaign-display-status";

import {CampaignLifecycleRefresh} from "@/components/campaign-lifecycle-refresh";
import {CampaignActionToast} from "./campaign-action-toast";
import {CampaignStatusRefresh} from "./campaign-status-refresh";
import {CampaignWizard} from "./wizard";
import {CampaignArtwork} from "./campaign-artwork";
type Filters={create?:string;dealership?:string;q?:string;status?:string;from?:string;to?:string;view?:string};
export type CampaignRow={id:string;name:string;dealershipId:string;dealership:string;historical:boolean;created:string;approved:string|null;status:CampaignDisplayStatus;needsReview:boolean;count:number|null;recorded:number;agent:string;version:string;schedule:{start_mode?:string;start?:string;end?:string;from?:string;to?:string}|null};
function CampaignIcon({kind}:{kind:"all"|"draft"|"pending"|"grid"|"search"|"filter"|"calendar"|"voice"}){
 const shapes:Record<typeof kind,React.ReactNode>={
  all:<><path d="M4 11V7l9-4v18l-9-4v-6ZM13 7l6-2v14l-6-2M4 11H2v6a3 3 0 0 0 3 3h2l2 3" /></>,
  draft:<><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></>,
  pending:<><circle cx="12" cy="12" r="9"/><path d="M12 6v7l5 3"/></>,
  grid:<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
  filter:<><path d="M3 5h18l-7 8v5l-4 2v-7L3 5Z"/></>,
  calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/></>,
  voice:<><path d="M2 12h2m2-4v8m3-12v16m3-14v12m3-10v8m3-13v18m3-12v6"/></>
 };
 return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{shapes[kind]}</svg>;
}
function HeaderWave(){
 return <svg className="fc-campaign-wave" viewBox="0 0 490 125" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="fc-wave" x1="0" x2="1"><stop stopColor="#75cafa" stopOpacity=".15"/><stop offset=".65" stopColor="#1d9fe8"/><stop offset="1" stopColor="#2dd8f1" stopOpacity=".45"/></linearGradient></defs>{Array.from({length:47},(_,i)=>{const h=7+Math.abs(Math.sin(i*.44)*Math.cos(i*.19))*(i>9&&i<37?87:30);return <rect key={i} x={i*10+2} y={62-h/2} rx="3" width="4.2" height={h} fill="url(#fc-wave)"/>;})}</svg>;
}
function CountsCard({kind,label,value,onClick,selected}:{kind:"all"|"draft"|"pending"|"hold"|"reject"|"ended"|"cancelled";label:string;value:number;onClick:()=>void;selected:boolean}){
 const icon=<CampaignArtwork kind={kind==="draft"?"ongoing":kind}/>;
 return <button type="button" onClick={onClick} aria-pressed={selected} className={`fc-count-card fc-count-${kind} unified-summary-card${selected?" unified-summary-selected":""}`}><span className="fc-count-icon">{icon}</span><span className="fc-count-content"><span>{label}</span><strong>{value}</strong></span></button>;
}
function normalizeDate(input?:string){return input&&/^\d{4}-\d{2}-\d{2}$/.test(input)?input:"";}

export function CampaignList({rows,dealerOptions,itUser,permitted,initialDealershipId,initial,transitionTimes}:{rows:CampaignRow[];dealerOptions:{id:string;name:string}[];itUser:boolean;permitted:boolean;initialDealershipId:string;initial:Filters;transitionTimes:number[]}){
 const router=useRouter(),params=useSearchParams(),url=params.toString();
 const [opening,setOpening]=useState<string|null>(null),navigationLock=useRef(false);
 const lastListInteraction=useRef(0);
 useEffect(()=>{const reset=()=>{navigationLock.current=false;setOpening(null);};window.addEventListener("pageshow",reset);return()=>window.removeEventListener("pageshow",reset);},[]);
 useEffect(()=>{if(!opening)return;const timer=window.setTimeout(()=>{navigationLock.current=false;setOpening(null);},30000);return()=>window.clearTimeout(timer);},[opening]);
 function openCampaign(e:React.MouseEvent<HTMLAnchorElement>,id:string){if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();if(navigationLock.current)return;navigationLock.current=true;const href=e.currentTarget.getAttribute("href");flushSync(()=>setOpening(id));if(href)window.location.assign(href);else{navigationLock.current=false;setOpening(null);}}
 const [wizardOpen,setWizardOpen]=useState(permitted&&initial.create==="1");
 const hasRunning=rows.some(r=>["Active","Hold","Pending"].includes(r.status));
 useEffect(()=>{if(!hasRunning||wizardOpen||opening)return;const refresh=()=>{if(document.visibilityState==="visible"&&!navigationLock.current&&Date.now()-lastListInteraction.current>1500)router.refresh();};const timer=window.setInterval(refresh,CAMPAIGN_PROGRESS_REFRESH_MS);window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);return()=>{window.clearInterval(timer);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};},[router,hasRunning,wizardOpen,opening]);
 useEffect(()=>{if(permitted&&params.get("create")==="1"){setWizardOpen(true);const next=new URLSearchParams(url);next.delete("create");window.history.replaceState(null,"","/campaigns"+(next.size?"?"+next.toString():""));}},[permitted,url,params]);
 const closeWizard=(changed:boolean)=>{setWizardOpen(false);if(changed)router.refresh();};
 const [filters,setFilters]=useState<Filters>(initial);
 const [pagination,setPagination]=useState({key:"",page:1});
 const PAGE_SIZE=15;
 useEffect(()=>{const p=new URLSearchParams(url);setFilters(Object.fromEntries(["dealership","q","status","from","to","view"].map(k=>[k,p.get(k)??""])));},[url]);
 function update(patch:Partial<Filters>,replace=false){lastListInteraction.current=Date.now();const next={...filters,...patch};setFilters(next);const p=new URLSearchParams();for(const [k,v] of Object.entries(next))if(v)p.set(k,v);const target="/campaigns"+(p.size?"?"+p.toString():"");if(replace)window.history.replaceState(null,"",target);else window.history.pushState(null,"",target);}
 const selectedDealer=itUser&&dealerOptions.some(d=>d.id===filters.dealership)?filters.dealership!:"";
 const filterStatuses=campaignStatuses;
 const selectedStatus=filterStatuses.some(s=>s===normalizeCampaignStatusFilter(filters.status??""))?normalizeCampaignStatusFilter(filters.status??""):"";
 const visibleStatus=(c:CampaignRow)=>c.needsReview?"Needs Review":c.status;
 const q=(filters.q??"").slice(0,120),from=normalizeDate(filters.from),to=normalizeDate(filters.to);
 const viewId=filters.view??"";
 const scoped=useMemo(()=>rows.filter(c=>!selectedDealer||c.dealershipId===selectedDealer),[rows,selectedDealer]);
 const statusCounts=useMemo(()=>new Map(filterStatuses.map(s=>[s,scoped.filter(c=>visibleStatus(c)===s).length])),[scoped]);
 const total=scoped.length;
 const shown=useMemo(()=>scoped.filter(c=>{const stamp=Date.parse(c.created);const day=Number.isFinite(stamp)?new Date(stamp+19800000).toISOString().slice(0,10):"";return (!q||[c.name,c.id,...(itUser?[c.dealership]:[])].some(v=>v.toLowerCase().includes(q.trim().toLowerCase())))&&(!selectedStatus||visibleStatus(c)===selectedStatus)&&(!from||day>=from)&&(!to||day<=to);}),[scoped,q,itUser,selectedStatus,from,to]);
 const pages=Math.max(1,Math.ceil(shown.length/PAGE_SIZE));
 const filterKey=JSON.stringify([q,selectedStatus,from,to,selectedDealer]);
 const current=Math.min(pagination.key===filterKey?pagination.page:1,pages);
 const changePage=(next:number)=>{lastListInteraction.current=Date.now();setPagination({key:filterKey,page:Math.max(1,Math.min(next,pages))});};
 const offset=(current-1)*PAGE_SIZE;
 const visible=shown.slice(offset,offset+PAGE_SIZE);

 const filtered=!!(q||selectedStatus||from||to||selectedDealer);
 const formatDate=(value:string)=>new Date(value).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});
 const dateTime=(value:string|null|undefined)=>{if(!value||!Number.isFinite(Date.parse(value)))return <span>—</span>;const d=new Date(value);return <time className="fc-created-datetime" dateTime={value} title="Indian Standard Time"><span>{formatDate(value)}</span><span className="fc-created-time">{d.toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit",hour12:true,timeZone:"Asia/Kolkata"})}</span></time>;};
 const scheduled=(day?:string,hour?:string)=>day&&hour&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&/^\d{2}:\d{2}$/.test(hour)?day+"T"+hour+":00+05:30":null;

 const display=(c:CampaignRow)=>c.status;
 return <div className="fc-campaign-page"><CampaignActionToast/>
  <header className="fc-campaign-hero">
   <div className="fc-hero-copy"><h1><CampaignArtwork kind="hero" className="fc-campaign-hero-art"/> <span style={{display:"flex",flexDirection:"column",alignItems:"flex-start",gap:5}}>Campaigns<span style={{fontSize:13,fontWeight:400,letterSpacing:"normal",lineHeight:1.4,color:"var(--campaign-subtitle-color, #64748B)"}}>Create, manage and monitor your AI voice campaigns.</span></span></h1></div>
   <HeaderWave/>
   <div className="fc-hero-actions">{itUser&&<CampaignStatusRefresh/>}{itUser&&<LoadingLink href="/settings/voice-profiles" className="fc-voice-button"><CampaignIcon kind="voice"/> Voice Agent Defaults</LoadingLink>}{permitted&&<button type="button" onClick={()=>setWizardOpen(true)} className="fc-primary-button"><span>＋</span> New Campaign</button>}</div>
  </header>
  <CampaignLifecycleRefresh times={transitionTimes}/><div className="fc-campaign-stats">{([{kind:"all",label:"Total Campaigns",status:""},{kind:"draft",label:"Active",status:"Active"},{kind:"pending",label:"Pending",status:"Pending"},{kind:"hold",label:"Hold",status:"Hold"},{kind:"ended",label:"Ended",status:"Ended"},{kind:"reject",label:"Needs Review",status:"Needs Review"},{kind:"cancelled",label:"Cancelled",status:"Cancelled"}] as const).map(c=><CountsCard key={c.label} kind={c.kind} label={c.label} value={c.status?statusCounts.get(c.status)??0:total} selected={selectedStatus===c.status} onClick={()=>update({status:c.status,view:""})}/>)}</div>
  <section className="fc-campaign-list" aria-label="All campaigns">
   <div className="fc-list-toolbar"><h2><span className="fc-grid-icon"><CampaignIcon kind="grid"/></span> All Campaigns</h2>
    <form className="fc-filters" onSubmit={e=>e.preventDefault()}>
     <label className="fc-search"><CampaignIcon kind="search"/><input type="search" name="q" aria-label="Search campaigns" placeholder="Search campaigns..." value={q} onChange={e=>update({q:e.target.value,view:""},true)}/></label>
     <div className="fc-filter-right">
     {itUser&&<label className="fc-status"><select name="dealership" aria-label="Filter by dealership" value={selectedDealer} onChange={e=>update({dealership:e.target.value,view:""})}><option value="">All Dealerships</option>{dealerOptions.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
     <label className="fc-status"><CampaignIcon kind="filter"/><select name="status" aria-label="Filter by status" value={selectedStatus} onChange={e=>update({status:e.target.value,view:""})}><option value="">All Status</option>{filterStatuses.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
     <details className="fc-date-details"><summary><CampaignIcon kind="calendar"/> {from||to?"Date Range Set":"Date Range"}</summary><div className="fc-date-panel"><label>From<input name="from" type="date" value={from} onChange={e=>update({from:e.target.value,view:""})}/></label><label>To<input name="to" type="date" value={to} onChange={e=>update({to:e.target.value,view:""})}/></label></div></details>
     </div>
    </form>
   </div>
   {shown.length?<div className="fc-tablewrap"><table className={"crm-table fc-full-campaign-table"+(!itUser?" fc-dealer-campaign-table":"")}><thead><tr><th>Campaign</th>{itUser&&<th>Dealership</th>}<th>AI Agent</th><th>Status</th><th>Customers</th><th>Progress</th><th>Created At (IST)</th><th>Start Date &amp; Time</th><th>End Date &amp; Time</th><th>Actions</th></tr></thead><tbody>{visible.map(c=>{const schedule=c.schedule,needsReview=c.needsReview,count=c.count,recorded=c.recorded,percent=recordedCampaignProgress(count,recorded),agent=c.agent;const action=needsReview?"Resolve Issue":display(c)==="Active"?"View Progress":display(c)==="Ended"?"View Details":display(c)==="Hold"?"Review / Resume":["Reject","Cancelled"].includes(display(c))?"View Details":"Review / Start";return <tr key={c.id}><td><strong>{c.name}</strong></td>{itUser&&<td>{c.dealership}</td>}<td><strong>{agent||"—"}</strong><div className="fc-row-id">{c.version?"Version "+c.version:"—"}</div></td><td><span className={needsReview?"fc-needs-review":`status-pill campaign-status-badge campaign-status-${display(c).toLowerCase()}`}>{needsReview?"Needs Review":display(c)}</span></td><td>{count??"—"}</td><td>{percent===null?<span>—</span>:<div className="fc-progress" title="Unique numbers with recorded terminal outcomes / eligible recipients; not provider completion"><span className="fc-progress-count">{recorded}/{count} · {percent}%</span><div className="fc-progress-track" role="progressbar" aria-label={`Recorded call progress for ${c.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span className={"fc-progress-fill "+(percent===100?"fc-progress-complete":percent>0?"fc-progress-partial":"fc-progress-zero")} style={{width:`${percent}%`}}/></div><small>Recorded calls</small></div>}</td><td>{dateTime(c.created)}</td><td>{schedule?.start_mode==="now"?<span>On confirmed launch</span>:dateTime(scheduled(schedule?.start,schedule?.from))}</td><td>{dateTime(scheduled(schedule?.end,schedule?.to))}</td><td>{c.historical?<div className="fc-row-actions"><Link className="fc-review-start" href="/reports" onClick={e=>openCampaign(e,c.id)} aria-busy={opening===c.id} aria-disabled={!!opening}>{opening===c.id?<><span className="fc-action-spinner" aria-hidden="true"/>Opening Reports…</>:"View Reports"}</Link></div>:itUser?<div className="fc-row-actions"><Link prefetch={false} onClick={e=>openCampaign(e,c.id)} aria-busy={opening===c.id} aria-disabled={!!opening} className={"fc-review-start "+(needsReview?"fc-action-issue":action==="View Progress"?"fc-action-progress":action==="Review / Resume"?"fc-action-resume":action==="View Details"?(display(c)==="Cancelled"?"fc-action-details campaign-status-cancelled":"fc-action-details"):"fc-action-default")} data-action-tone={needsReview?"issue":action==="View Progress"?"progress":action==="Review / Resume"?"resume":action==="View Details"?(display(c)==="Cancelled"?"cancelled":"details"):"default"} href={"/campaigns/"+c.id+(display(c)==="Active"&&!needsReview?"/progress":"/outbound")}>{opening===c.id?<><span className="fc-action-spinner" aria-hidden="true"/>{needsReview?"Opening Issue…":action==="View Progress"?"Loading Progress…":action==="View Details"?"Opening Details…":"Opening Review…"}</>:needsReview?"View Issue":action}</Link></div>:<div className="fc-row-actions"><Link prefetch={false} onClick={e=>openCampaign(e,c.id)} aria-busy={opening===c.id} aria-disabled={!!opening} className={"fc-review-start "+(needsReview?"fc-action-issue":action==="View Progress"?"fc-action-progress":action==="Review / Resume"?"fc-action-resume":action==="View Details"?(display(c)==="Cancelled"?"fc-action-details campaign-status-cancelled":"fc-action-details"):"fc-action-default")} data-action-tone={needsReview?"issue":action==="View Progress"?"progress":action==="Review / Resume"?"resume":action==="View Details"?(display(c)==="Cancelled"?"cancelled":"details"):"default"} href={"/campaigns/"+c.id+(display(c)==="Active"&&!needsReview?"/progress":"/outbound")}>{opening===c.id?<><span className="fc-action-spinner" aria-hidden="true"/>{needsReview?"Opening Issue…":action==="View Progress"?"Loading Progress…":action==="View Details"?"Opening Details…":"Opening Review…"}</>:needsReview?"View Issue":action==="Review / Start"||action==="Review / Resume"?"Review Details":action}</Link></div>}</td></tr>})}</tbody></table><div className="fc-list-count" style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><span>Showing {offset+1}–{offset+visible.length} of {shown.length} campaigns</span><Pagination page={current} pages={pages} onChange={changePage} label="Campaign list pages"/></div></div>:
   <EmptyState kind="campaigns" title={filtered?"No matching campaigns":"No campaigns yet"} description={filtered?"Try another search, status, or date range.":"Your campaigns will appear here once created."} action={filtered?<button type="button" onClick={()=>update({q:"",status:"",dealership:"",from:"",to:"",view:""})}>Clear filters</button>:permitted?<button type="button" onClick={()=>setWizardOpen(true)}>Create Campaign</button>:undefined}/>}
  </section>
  {permitted&&wizardOpen&&<CampaignWizard dealerships={(itUser?dealerOptions:[{id:initialDealershipId,name:"Assigned dealership"}]).map(d=>({...d,configured:false}))} initialDealershipId={selectedDealer||initialDealershipId} canOpenOutbound={itUser} onClose={closeWizard}/>}
 </div>;
}
