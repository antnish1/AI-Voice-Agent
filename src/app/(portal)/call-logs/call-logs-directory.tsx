import {groupCallStatus,groupedCallStatusColor,CALL_STATUS_GROUPS} from "@/lib/grouped-call-status";
"use client";

import "./premium-view-button.css";
import {reportCategoryColor} from "@/lib/report-fields";
import {callStatusBadgeColor} from "@/lib/call-status-badge";
import {TranscriptViewer} from "@/components/transcript-viewer";
import type {TranscriptTurn} from "@/lib/sarvam/transcript";
import {EmptyState} from "@/components/empty-state";
import {Pagination} from "@/components/pagination";
import {useEffect,useRef,useState} from "react";
import "./call-details-dialog.css";
import "./call-logs-redesign.css";
import "../campaigns/campaign-call-details.css";
import {CallRecordingPlayer} from "@/components/call-recording-player";

/** Call Logs-only colours for descriptive outcomes; do not change chart or shared palettes. */
function callLogsBadgeBackground(status:string,category:string):string{
 if(status==="answered"){
  if(/^complete conversation$/i.test(category.trim()))return "#087F8C";
  if(/^incomplete conversation$/i.test(category.trim()))return "#087F8C";
  if(/^outcome unclassified$/i.test(category.trim()))return "#7563C8";
  if(/^customer requested hang[ -]?up$/i.test(category.trim()))return "#C46B32";
 }
 return reportCategoryColor(status,category)||callStatusBadgeColor(status);
}

type IconName="headphones"|"eye"|"phone"|"answered"|"failed"|"missed"|"other"|"clock"|"download"|"calendar"|"chevron"|"search"|"filter"|"play"|"info"|"refresh";
function Icon({name,size=18}:{name:IconName;size?:number}){
 const paths:Record<IconName,React.ReactNode>={
 headphones:<><path d="M3 14v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="4" height="8" rx="2"/><rect x="17" y="12" width="4" height="8" rx="2"/></>,
 eye:<><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>,
 phone:<><path d="M5.2 3.2h3.5l1.5 5-2.3 2a17 17 0 0 0 6.2 6.2l2-2.3 4.7 1.5v3.5c0 1.6-1.1 2.2-2.6 2C10.8 20 4 13.3 3.3 5.6c-.1-1.1.5-2.4 1.9-2.4Z"/></>,
 answered:<><circle cx="12" cy="12" r="9"/><path d="m7.5 12 3 3 6-6"/></>,
 failed:<><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/></>,
 missed:<><path d="m4 17 4-4m-4 0 4 4M9 7c5 0 8 3 8 8"/><path d="M12 18h8v-8"/></>,
 other:<><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></>,
 clock:<><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></>,
 download:<><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></>,
 calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6M17 2v6M3 10h18"/></>,
 chevron:<path d="m8 10 4 4 4-4"/>,
 search:<><circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/></>,
 filter:<><path d="M3 5h18l-7 8v6l-4 2v-8Z"/></>,
 play:<path d="m9 6 10 6-10 6z"/>,
 info:<><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></>,
 refresh:<><path d="M20 8a8 8 0 0 0-14-3L4 7V3m0 4h4M4 16a8 8 0 0 0 14 3l2-2v4m0-4h-4"/></>
 };
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
export type CallRecord={callCategory?:string;id:string;customer_name:string|null;registration_number:string|null;vehicle_model:string|null;service_type:string|null;call_summary:string|null;disposition:string|null;next_action:string|null;sarvam_attempt_id:string;sarvam_interaction_id:string|null;sarvam_campaign_id:string|null;agent_id:string|null;dialed_number:string|null;status:string;duration_seconds:number|null;started_at:string|null;reporting_date?:string|null;reporting_date_source?:"started"|"attempted"|"ended"|"synced"|null;transcript:TranscriptTurn[]|null};
const cards=[
 {key:"all",label:"Total Calls",tone:"blue",image:"/assets/artwork/total-calls-phone.webp",icon:"phone"},
 {key:"answered",label:"Answered Calls",tone:"green",image:"/assets/artwork/answered-calls-headset.webp",icon:"answered"},
 {key:"failed",label:"Failed Calls",tone:"rose",image:"/assets/artwork/failed-calls-headset.webp",icon:"failed"},
 {key:"busy",label:"Busy Calls",tone:"blue",image:"/assets/artwork/busy-calls-phone.webp",icon:"phone"},
 {key:"no_answer",label:"No Answer",tone:"purple",image:"/assets/artwork/no-answer-phone.webp",icon:"missed"},
 {key:"other",label:"Other",tone:"slate",image:"/assets/artwork/other-calls-phone.webp",icon:"other"}
] as const;
export function CallLogsDirectory({calls,initialSearch=""}:{calls:CallRecord[];initialSearch?:string}){
 const [period,setPeriod]=useState("all"),[campaign,setCampaign]=useState("all"),[tab,setTab]=useState<(typeof cards)[number]["key"]>("all"),[search,setSearch]=useState(initialSearch);
 const [statusFilter,setStatusFilter]=useState("All Statuses");
 const [page,setPage]=useState(1);
 const [analyticsExpanded,setAnalyticsExpanded]=useState(false);
 const [from,setFrom]=useState(""),[to,setTo]=useState("");
 const invalidRange=!!(from&&to&&from>to);
 const inPeriod=(c:CallRecord)=>{if(period==="all")return true;if(period==="custom"){if(invalidRange||!c.reporting_date)return false;const timestamp=Date.parse(c.reporting_date);return Number.isFinite(timestamp)&&(!from||timestamp>=Date.parse(from+"T00:00:00+05:30"))&&(!to||timestamp<Date.parse(to+"T00:00:00+05:30")+86400000);}return !!c.reporting_date&&Date.parse(c.reporting_date)>=Date.now()-Number(period)*86400000;};
 const scoped=calls.filter(c=>(campaign==="all"||c.sarvam_campaign_id===campaign)&&inPeriod(c));
 const shown=scoped.filter(c=>(statusFilter==="All Statuses"||groupCallStatus(c.status,c.callCategory??c.disposition??"")===statusFilter)&&(tab==="all"||(tab==="other"?!["answered","failed","busy","no_answer"].includes(c.status):c.status===tab))&&(!search||[c.customer_name,c.dialed_number,c.registration_number,c.vehicle_model,c.service_type,c.call_summary,c.disposition,c.callCategory,c.next_action,c.sarvam_attempt_id,c.sarvam_campaign_id].join(" ").toLowerCase().includes(search.toLowerCase().trim())));
 const pageSize=15,totalPages=Math.max(1,Math.ceil(shown.length/pageSize)),currentPage=Math.min(page,totalPages),offset=(currentPage-1)*pageSize,visible=shown.slice(offset,offset+pageSize);
 const answered=scoped.filter(c=>c.status==="answered").length,failed=scoped.filter(c=>c.status==="failed").length;
 const durationRows=scoped.filter(c=>c.duration_seconds!==null);
 const average=durationRows.reduce((sum,c)=>sum+(c.duration_seconds??0),0)/Math.max(1,durationRows.length);
 const busy=scoped.filter(c=>c.status==="busy").length,noAnswer=scoped.filter(c=>c.status==="no_answer").length;
 const counts={all:scoped.length,answered,failed,busy,no_answer:noAnswer,other:scoped.length-answered-failed-busy-noAnswer};
 const statusColors:Record<string,string>={answered:"#089981",failed:"#e85a77",busy:"#5c9bf0",no_answer:"#9b63df",other:"#8294aa",cancelled:"#b0a1aa"};
 
 const statusLabels:Record<string,string>={answered:"Answered",failed:"Failed",busy:"Busy",no_answer:"No Answer",other:"Other",cancelled:"Cancelled"};
 const outcomes=Object.keys(statusColors).map(key=>({key,name:statusLabels[key],color:statusColors[key],count:scoped.filter(c=>c.status===key).length}));
 const unknown=scoped.length-outcomes.reduce((n,x)=>n+x.count,0);if(unknown)outcomes.push({key:"unknown",name:"Unknown",color:"#bdc9d5",count:unknown});
 let position=0;const donut=outcomes.filter(x=>x.count>0).map(x=>{const from=position;position+=100*x.count/Math.max(1,scoped.length);return x.color+" "+from+"% "+position+"%";}).join(",");
 const grouped=new Map<string,{total:number;answered:number;failed:number}>();
 for(const c of scoped){if(!c.reporting_date||!Number.isFinite(Date.parse(c.reporting_date)))continue;const day=new Date(c.reporting_date).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});const g=grouped.get(day)??{total:0,answered:0,failed:0};g.total++;if(c.status==="answered")g.answered++;if(c.status==="failed")g.failed++;grouped.set(day,g);}
 const daily=Array.from(grouped).sort(([a],[b])=>a.localeCompare(b));const chartStep=Math.max(1,Math.ceil(Math.max(1,...daily.map(([,v])=>v.total))/5)),peak=chartStep*5;
 const campaignName=(id:string|null)=>id==="MG-Remainin-348e8be3-4718"?"MG Remaining november":id??"Inbound / unlinked";
 const [transcriptOpen,setTranscriptOpen]=useState<CallRecord|null>(null);
 const detailsDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const dialog=detailsDialog.current;if(transcriptOpen&&dialog&&!dialog.open)dialog.showModal();},[transcriptOpen]);
 function closeDetails(){detailsDialog.current?.close();setTranscriptOpen(null);}
 return <div className="calllogs-reference">
  <div className="calllogs-records-card calllogs-unified-panel">
  <header className="calllogs-ref-heading"><div className="calllogs-heading-left"><span className="calllogs-main-icon" aria-hidden="true"><span className="calllogs-robot-sprite calllogs-robot-header" /></span><div><h1>Call Logs</h1></div></div>
   <div className="calllogs-header-actions"><label className="calllogs-dropdown"><Icon name="calendar" size={15}/><select value={period} onChange={e=>{setPeriod(e.target.value);setPage(1);}} aria-label="Reporting period"><option value="all">All Time</option><option value="7">Last 7 Days</option><option value="30">Last 30 Days</option><option value="90">Last 90 Days</option><option value="custom">Custom</option></select></label>{period==="custom"&&<div className="calllogs-custom-range"><label>From<input aria-label="Start date (IST)" type="date" value={from} max={to||undefined} onChange={e=>{setFrom(e.target.value);setPage(1);}}/></label><label>To<input aria-label="End date (IST)" type="date" value={to} min={from||undefined} onChange={e=>{setTo(e.target.value);setPage(1);}}/></label>{invalidRange&&<small role="alert">End date must be on or after start date.</small>}</div>}<label className="calllogs-dropdown"><select aria-label="Filter call status" value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setPage(1);}}><option>All Statuses</option>{CALL_STATUS_GROUPS.map(v=><option key={v}>{v}</option>)}</select></label><label className="calllogs-dropdown"><select value={campaign} onChange={e=>{setCampaign(e.target.value);setPage(1);}} aria-label="Campaign filter"><option value="all">All Campaigns</option>{Array.from(new Set(calls.map(c=>c.sarvam_campaign_id).filter(Boolean))).map(id=><option value={id!} key={id!}>{campaignName(id!)}</option>)}</select></label><button type="button" className="calllogs-export" disabled={!shown.length} onClick={()=>{const lines=[["Sr. No.","Customer Name","Mobile","Reg. No.","Model","Service Type","Campaign","Call Status","Duration Seconds","Call Summary","Call Time","Attempt ID"],...shown.map((c,i)=>[String(i+1),c.customer_name??"",c.dialed_number??"",c.registration_number??"",c.vehicle_model??"",c.service_type??"",campaignName(c.sarvam_campaign_id),c.callCategory||c.status,String(c.duration_seconds??""),c.call_summary??"",c.started_at??"",c.sarvam_attempt_id])];const csv=lines.map(row=>row.map(v=>{const safe=/^[\s]*[=+\-@\t\r]/.test(String(v))?"'"+String(v):String(v);return '"'+safe.replaceAll('"','""')+'"';}).join(",")).join("\r\n");const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="frontier-verified-call-logs.csv";a.click();URL.revokeObjectURL(url);}}><Icon name="download" size={16}/> Export Report</button></div>
  </header>
  <div className="calllogs-stats">{cards.map(card=><button type="button" className={"calllogs-stat calllogs-category-card tone-"+card.tone} key={card.key} aria-pressed={tab===card.key} aria-label={"Filter call logs: "+card.label} onClick={()=>{setTab(card.key);setPage(1);}}><span className="calllogs-stat-icon" aria-hidden="true"><span className={"calllogs-robot-sprite calllogs-robot-"+card.key}/></span><div><span>{card.label}</span><strong>{counts[card.key]}</strong></div></button>)}</div>
   <div className="calllogs-table-top"><h2 id="calllogs-records-heading">Call Records</h2><div className="calllogs-search-controls"><label className="calllogs-search"><Icon name="search" size={16}/><input value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="Search customer, mobile, reg. no..." aria-label="Search customer, vehicle or call details"/></label></div><button type="button" className="calllogs-analytics-toggle" aria-expanded={analyticsExpanded} aria-controls="calllogs-analytics-charts" onClick={()=>setAnalyticsExpanded(v=>!v)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20v-6m5 6V9m5 11v-9m5 9V5M3 10l6-5 5 2 6-5"/></svg>{analyticsExpanded?"Hide Analytics":"Show Analytics"}<svg className="calllogs-analytics-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button></div>
  <section className="calllogs-analytics" data-expanded={analyticsExpanded} aria-label="Call analytics">

    <div id="calllogs-analytics-charts" className={"calllogs-analytics-disclosure"+(analyticsExpanded?" is-expanded":"")} aria-hidden={!analyticsExpanded} inert={!analyticsExpanded}><div className="calllogs-analytics-inner">
   <div className="calllogs-charts">
   <section className="calllogs-chart-card"><div className="calllogs-panel-title"><h2>Call Overview</h2><div className="calllogs-legend"><span><i className="total"/>Total</span><span><i className="answered"/>Answered</span><span><i className="failed"/>Failed</span><span><i className="answer-rate"/>Answer Rate %</span></div></div><div className="calllogs-chart-plot calllogs-reference-plot">{daily.length?<><div className="calllogs-count-axis" aria-label="Call count axis">{Array.from({length:6},(_,i)=><span key={i}>{peak-i*chartStep}</span>)}</div><div className="calllogs-reference-body"><div className="calllogs-reference-grid" aria-hidden="true">{Array.from({length:6},(_,i)=><span key={i}/>)}</div><div className="calllogs-reference-scroll" tabIndex={0} role="region" aria-label="Daily call overview, scroll horizontally for more dates">{daily.map(([day,g])=><div className="calllogs-reference-day" key={day}><div className="calllogs-reference-bars" role="img" aria-label={day+": "+g.total+" total, "+g.answered+" answered, "+g.failed+" failed"}>{[{key:"total",count:g.total,height:100*g.total/peak,label:String(g.total)},{key:"answered",count:g.answered,height:100*g.answered/peak,label:String(g.answered)},{key:"failed",count:g.failed,height:100*g.failed/peak,label:String(g.failed)},{key:"answer-rate",count:g.answered,height:100*g.answered/Math.max(1,g.total),label:Math.round(100*g.answered/Math.max(1,g.total))+"%"}].map(bar=><div key={bar.key} className={"calllogs-reference-bar "+bar.key} style={{height:bar.height+"%"}} title={bar.key+": "+bar.label}><span>{bar.label}</span></div>)}</div><small>{new Date(day+"T12:00:00+05:30").toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Kolkata"})}</small></div>)}</div></div><div className="calllogs-rate-axis" aria-label="Answer rate percentage axis">{Array.from({length:6},(_,i)=><span key={i}>{100-i*20}%</span>)}</div></>:<p className="calllogs-chart-empty">No dated call records for this period</p>}</div><div className="calllogs-chart-axis"><span>Reporting date (sync fallback)</span><span>{scoped.length+" verified records"}</span></div></section>
   <section className="calllogs-chart-card calllogs-distribution"><div className="calllogs-panel-title"><h2><Icon name="phone" size={17}/> Call Status Distribution</h2></div><div className="calllogs-distribution-content"><div className="calllogs-donut" style={donut?{background:"conic-gradient("+donut+")"}:undefined}><div><strong>{scoped.length}</strong><small>Total Calls</small></div></div><div className="calllogs-distribution-legend">{outcomes.map(x=><div key={x.key}><span><i style={{background:x.color}}/>{x.name}</span><strong>{x.count}</strong></div>)}</div></div><div className="calllogs-average-duration" title="Average of calls with stored duration in the selected period and campaign"><img src="/assets/artwork/average-call-duration-stopwatch.webp" width={28} height={28} alt="" aria-hidden="true"/><span>Avg. Call Duration</span><strong>{durationRows.length?Math.round(average)+"s":"—"}</strong></div>{!scoped.length&&<p className="calllogs-distribution-note">No call records in selected period</p>}</section>
  </div>
  </div></div>
   </section>

  <section className="calllogs-table-card" aria-labelledby="calllogs-records-heading"><div className="tablewrap"><table className="calllogs-table calllogs-expanded-table"><thead><tr><th>Sr. No.</th><th>Call Date &amp; Time</th><th>Customer Details</th><th>Reg. No.</th><th>Model</th><th>Service Type</th><th>Call Status</th><th>Duration</th><th>Call Summary</th></tr></thead><tbody>{visible.map((c,i)=><tr key={c.id} className="calllogs-clickable-row" role="button" tabIndex={0} aria-label={"View call details for "+(c.customer_name||c.dialed_number||"customer")} onClick={()=>setTranscriptOpen(c)} onKeyDown={e=>{if(e.target!==e.currentTarget)return;if(e.key==="Enter"||e.key===" "){e.preventDefault();setTranscriptOpen(c);}}}><td>{offset+i+1}</td><td>{(c.started_at||c.reporting_date_source==="attempted")?<div className="calllogs-customer calllogs-datetime"><span>{new Date(c.started_at??c.reporting_date!).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"2-digit",year:"numeric"})}</span><small>{new Date(c.started_at??c.reporting_date!).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true})}</small></div>:c.reporting_date?<div className="calllogs-customer calllogs-datetime"><span>{new Date(c.reporting_date).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"2-digit",year:"numeric"})}</span><small>{c.reporting_date_source==="synced"?"Sync date":"End date"} · start unknown</small></div>:"—"}</td><td><div className="calllogs-customer"><strong>{c.customer_name||"—"}</strong><small>{c.dialed_number??"—"}</small></div></td><td className="calllogs-reg">{c.registration_number||"—"}</td><td>{c.vehicle_model||"—"}</td><td>{c.service_type||"—"}</td><td><span className="crm-ops-status calllogs-status-highlight calllogs-badge-shrink" style={{color:"#fff",background:groupedCallStatusColor(groupCallStatus(c.status,c.callCategory??c.disposition??""))}} title={c.callCategory||c.disposition||c.status}>{groupCallStatus(c.status,c.callCategory??c.disposition??"")}</span></td><td>{c.duration_seconds===null?"—":c.duration_seconds+"s"}</td><td><div className="calllogs-two-line" title={c.call_summary??""}>{c.call_summary||"—"}</div></td></tr>)}{!shown.length&&<tr><td colSpan={9} className="calllogs-empty-row"><EmptyState kind="calls" title="No call logs available" description="No stored calls match the current selection." action={<button type="button" onClick={()=>{setPeriod("all");setCampaign("all");setTab("all");setStatusFilter("All Statuses");setSearch("");setFrom("");setTo("");setPage(1);}}>Reset filters</button>}/></td></tr>}</tbody></table></div><footer className="calllogs-table-footer"><span>Showing {shown.length?offset+1:0}–{Math.min(offset+pageSize,shown.length)} of {shown.length} verified call logs</span><Pagination label="Call log pages" page={currentPage} pages={totalPages} onChange={setPage}/></footer></section></div>
  {transcriptOpen&&<dialog ref={detailsDialog} className="campaign-call-modal calllogs-compact-modal" aria-labelledby="call-details-heading" onCancel={e=>{e.preventDefault();closeDetails();}} onClick={e=>{if(e.target===e.currentTarget){const rect=e.currentTarget.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)closeDetails();}}}>
   <div className="ccm-content">
    <header className="ccm-header"><span className="ccm-icon rose"><Icon name="phone"/></span><h2 id="call-details-heading">Call Details</h2></header>
    <div className="ccm-identity"><div className="ccm-person"><span className="ccm-avatar"><Icon name="headphones"/></span><div><strong>{transcriptOpen.customer_name||"—"}</strong></div></div><div className="ccm-phone"><Icon name="phone"/><strong>{transcriptOpen.dialed_number||"—"}</strong></div><div className="ccm-vehicle"><Icon name="info"/><div><strong>{transcriptOpen.registration_number||"—"}</strong></div></div></div>
    <dl className="ccm-metrics"><div><span className="ccm-icon blue"><Icon name="calendar"/></span><div><dt>Date &amp; Time (IST)</dt><dd>{(()=>{const value=transcriptOpen.started_at||transcriptOpen.reporting_date;if(!value||!Number.isFinite(Date.parse(value)))return "Not available";const d=new Date(value),date=d.toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"2-digit",year:"numeric"});return date+" · "+(transcriptOpen.started_at||transcriptOpen.reporting_date_source==="started"||transcriptOpen.reporting_date_source==="attempted"?d.toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hour12:true}):transcriptOpen.reporting_date_source==="synced"?"Sync date; start unknown":transcriptOpen.reporting_date_source==="ended"?"End date; start unknown":"Start unknown");})()}</dd></div></div><div><span className="ccm-icon violet"><Icon name="info"/></span><div><dt>Service Type</dt><dd>{transcriptOpen.service_type||"—"}</dd></div></div><div><span className="ccm-icon green"><Icon name="clock"/></span><div><dt>Duration</dt><dd>{transcriptOpen.duration_seconds===null?"—":transcriptOpen.duration_seconds+"s"}</dd></div></div><div><span className="ccm-icon amber"><Icon name="answered"/></span><div><dt>Call Status</dt><dd><span className="ccm-status" style={{background:groupedCallStatusColor(groupCallStatus(transcriptOpen.status,transcriptOpen.callCategory??transcriptOpen.disposition??""))}}>{groupCallStatus(transcriptOpen.status,transcriptOpen.callCategory??transcriptOpen.disposition??"")}</span></dd></div></div></dl>
    <section className="ccm-summary"><h3><span className="ccm-icon violet"><Icon name="info"/></span>Call Summary</h3><p>{transcriptOpen.call_summary||"Not available"}</p></section>
    <section className="ccm-action"><h3><span className="ccm-icon blue"><Icon name="answered"/></span>Next Action</h3><p>{transcriptOpen.next_action||"Not available"}</p></section>
    {transcriptOpen.sarvam_interaction_id&&<section className="ccm-recording"><h3><span className="ccm-icon green"><Icon name="play"/></span>Call Recording</h3><div className="ccm-recording-body"><CallRecordingPlayer key={transcriptOpen.id} callId={transcriptOpen.id} duration={transcriptOpen.duration_seconds}/></div></section>}
    <section className="ccm-transcript"><TranscriptViewer key={transcriptOpen.id} turns={transcriptOpen.transcript} callId={transcriptOpen.id} recipient={transcriptOpen.customer_name||"Customer"} chatStyle/></section>
    <section className="ccm-report-fields"><h3>Technical Details</h3><p>Detailed outcome: {transcriptOpen.callCategory||transcriptOpen.disposition||transcriptOpen.status}</p><dl><div><dt>Disposition</dt><dd>{transcriptOpen.disposition?.replaceAll("_"," ")||"—"}</dd></div><div style={{gridColumn:"span 2"}}><dt>Attempt ID</dt><dd>{transcriptOpen.sarvam_attempt_id||"—"}</dd></div></dl></section>
   </div><footer className="ccm-footer"><button type="button" className="btn-outline" onClick={closeDetails}>Close</button></footer>
  </dialog>}

 </div>;
}
