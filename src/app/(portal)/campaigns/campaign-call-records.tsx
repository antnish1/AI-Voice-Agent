"use client";
import {classifyCall,customerOutcome,VISIBLE_CALL_STATUSES,visibleCallStatus,visibleStatusColor,type CallOutcome} from "@/lib/campaign-call-outcome";
import {useState,useEffect,useRef} from "react";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";
import {DEFAULT_MANUAL_RETRY_POLICY,manualRetryEligibility,retryHasTranscript} from "@/lib/sarvam/manual-retry";
import type {ReactNode} from "react";
import "./campaign-call-details.css";
import {EmptyState} from "@/components/empty-state";
import {Pagination} from "@/components/pagination";
import {CallRecordingPlayer} from "@/components/call-recording-player";
import {TranscriptViewer} from "@/components/transcript-viewer";
import {groupCallStatus,groupedCallStatusColor,CALL_STATUS_GROUPS} from "@/lib/grouped-call-status";
import {makeServiceReport} from "@/lib/campaign-excel";
import {ReviewArtwork} from "./review-artwork";
import "./campaign-review.css";

export type CampaignCallRecord={
 id:string;phone:string;name:string;registration:string;model:string;service:string;attemptNumber?:number;attemptTotal?:number;agentVersion?:string;
 status:string;humanStatus?:"human"|"voicemail"|"unknown";category:string;reportingDate:string|null;reportingSource:"started"|"attempted"|"ended"|"synced"|null;
 duration:number|null;summary:string;nextAction:string;transcript:unknown;appointment:boolean;output?:Record<string,unknown>;callbackRecorded?:boolean;resultFinal?:boolean;
};
type Props={campaign:{id:string;name:string};batch:{eligible_records:number}|null;
 columns:string[];rows:string[][];recordError:string;calls:CampaignCallRecord[];filter:string;kpiContent?:ReactNode;readOnly?:boolean};
const label=(call:CampaignCallRecord)=>classifyCall(call).reason;
const matchesFilter=(call:CampaignCallRecord,filter:string)=>{
 switch(filter){
 case "Attempted":return true;
 case "Connected":return classifyCall(call).human;
 case "Voicemail":return classifyCall(call).reason==="Voicemail";
 case "No Answer":return ["no_answer","not_answered"].includes(call.status);
 case "Busy":return call.status==="busy";
 case "Appointments":return call.appointment;
 case "Pending":return classifyCall(call).status==="Pending";
 default:return true;
 }
};
const stamp=(value:string|null,source:CampaignCallRecord["reportingSource"])=>{
 if(source==="synced"||!value||!Number.isFinite(Date.parse(value)))return {date:"—",time:""};
 const d=new Date(value);
 return {
  date:d.toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"2-digit",year:"numeric"}),
  time:source==="started"||source==="attempted"?d.toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hour12:true}):"End date; start unknown",
 };
};
export type CustomerCallGroup={key:string;phone:string;calls:CampaignCallRecord[];latest:CampaignCallRecord;meaningful:CampaignCallRecord;booked:boolean;outcome:CallOutcome};
function consolidateCalls(calls:CampaignCallRecord[]):CustomerCallGroup[]{
 const groups=new Map<string,CampaignCallRecord[]>();
 for(const call of calls){
  const phone=normalizePhone(call.phone);
  // Use the verified recipient number, not a call ID or attempt number.
  const key=phone||"unidentified:"+call.id;
  const list=groups.get(key)??[];list.push(call);groups.set(key,list);
 }
 return [...groups].map(([key,items])=>{
  const ordered=[...items].sort((a,b)=>{
   const ta=a.reportingSource!=="synced"&&a.reportingDate?Date.parse(a.reportingDate):0,tb=b.reportingSource!=="synced"&&b.reportingDate?Date.parse(b.reportingDate):0;
   return ta-tb||(a.attemptNumber??0)-(b.attemptNumber??0)||a.id.localeCompare(b.id);
  });
  const latest=ordered[ordered.length-1];
  const outcome=customerOutcome(ordered);
  const meaningful=ordered.find(c=>c.id===outcome.callId)||latest;
  return {key,phone:normalizePhone(latest.phone)||latest.phone,calls:ordered,latest,meaningful,booked:outcome.status==="Booked",outcome};
 });
}
const customerStatus=(g:CustomerCallGroup):string=>visibleCallStatus(g.outcome);
export function CampaignCallRecords({campaign,batch,columns,rows,recordError,calls,filter,kpiContent,readOnly}:Props){
 const [retryMessage,setRetryMessage]=useState(""),[retrySubmitting,setRetrySubmitting]=useState(false),[retrySelected,setRetrySelected]=useState<string[]>([]),[retryDialog,setRetryDialog]=useState(false),[retryAttempts,setRetryAttempts]=useState(DEFAULT_MANUAL_RETRY_POLICY.attempts),[retryInterval,setRetryInterval]=useState(DEFAULT_MANUAL_RETRY_POLICY.intervalMinutes);
 const [retryHistory,setRetryHistory]=useState<{recipient_phone:string;state:string;provider_status:string|null;scheduled_start:string;retry_agent_version?:number|null}[]>([]);
 const [originalAgent,setOriginalAgent]=useState(""),[originalVersion,setOriginalVersion]=useState(""),[retryVersion,setRetryVersion]=useState("");
 const [versionLoading,setVersionLoading]=useState(false),[retrySchedule,setRetrySchedule]=useState<"earliest"|"custom">("earliest"),[retryTime,setRetryTime]=useState("");
 const [retryHistoryReady,setRetryHistoryReady]=useState(false);
 const versionValid=/^[1-9]\d{0,9}$/.test(retryVersion)&&Number(retryVersion)<=2147483647;
 function openRetry(phones:string[]){
  setRetrySelected(phones);setRetryVersion(originalVersion);setRetryMessage("");setRetrySchedule("earliest");setRetryTime("");setRetryDialog(true);
 }
 async function latestVersion(){
  setVersionLoading(true);setRetryMessage("");
  try{
   const response=await fetch("/api/sarvam/agent-versions?agentId="+encodeURIComponent(originalAgent),{cache:"no-store"});
   const result=await response.json();
   if(!response.ok||result.agentId!==originalAgent||!Number.isSafeInteger(result.latestVersion)||result.latestVersion<1)throw Error(result.error||"Latest version unavailable.");
   setRetryVersion(String(result.latestVersion));
  }catch(e){setRetryMessage(e instanceof Error?e.message:"Latest version unavailable. Enter the committed version manually.");}
  finally{setVersionLoading(false);}
 }
 async function queueRetries(){
  setRetrySubmitting(true);setRetryMessage("");
  let queued=0,rejected=0;
  try{
   let scheduledStart:string|undefined;
   if(retrySchedule==="custom"){
    const selected=new Date(retryTime+":00+05:30");
    if(!Number.isFinite(selected.getTime())||selected.getTime()<Date.now()+5*60000)throw Error("Choose an IST date and time at least five minutes ahead.");
    scheduledStart=selected.toISOString();
   }
   for(let i=0;i<retrySelected.length;i+=250){
    const response=await fetch("/api/sarvam/manual-retry",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({campaignId:campaign.id,phones:retrySelected.slice(i,i+250),attempts:retryAttempts,intervalMinutes:retryInterval,agentVersion:Number(retryVersion),scheduledStart})});
    const result=await response.json();if(!response.ok)throw Error(result.error||"Could not queue retry.");
    queued+=Number(result.queued)||0;rejected+=result.rejected?.length||0;
   }
   setRetryMessage(queued+" queued on V"+retryVersion+"; "+rejected+" ineligible or rejected. No calls have started.");
   if(queued)setRetrySelected([]);
  }catch(e){setRetryMessage((queued?queued+" already queued; ":"")+(e instanceof Error?e.message:"Retry request failed."));}
  finally{
   try{const refreshed=await fetch("/api/sarvam/manual-retry?campaignId="+encodeURIComponent(campaign.id),{cache:"no-store"});if(refreshed.ok){const data=await refreshed.json();if(Array.isArray(data.requests)){setRetryHistory(data.requests);const active=new Set<string>(data.requests.filter((r:{state:string})=>["queued","submitting","submitted","needs_reconciliation"].includes(r.state)).map((r:{recipient_phone:string})=>r.recipient_phone));setRetrySelected(old=>old.filter(phone=>!active.has(phone)));}}}catch{/* Queue remains server-authoritative. */}
   setRetrySubmitting(false);
  }
 }
 useEffect(()=>{
  if(readOnly)return;
  let active=true;
  const refresh=async()=>{
   if(document.visibilityState==="hidden")return;
   try{
    const response=await fetch("/api/sarvam/manual-retry?campaignId="+encodeURIComponent(campaign.id),{cache:"no-store"});
    if(!response.ok)return;
    const data=await response.json();
    if(active&&Array.isArray(data.requests)){
     setRetryHistory(data.requests);
     setOriginalAgent(String(data.originalAgent??""));
     setOriginalVersion(String(data.originalVersion??""));
     setRetryHistoryReady(true);
    }
   }catch{/* Retain last confirmed retry state until the next refresh. */}
  };
  void refresh();
  const interval=window.setInterval(()=>void refresh(),60000);
  document.addEventListener("visibilitychange",refresh);
  return()=>{active=false;window.clearInterval(interval);document.removeEventListener("visibilitychange",refresh);};
 },[campaign.id,readOnly]);
 const activeRetries=new Map(retryHistory.filter(r=>["queued","submitting","submitted","needs_reconciliation"].includes(r.state)).map(r=>[normalizePhone(r.recipient_phone),r]));
 const activeRetryPhones=new Set(activeRetries.keys());
 const [statusFilter,setStatusFilter]=useState("All Statuses");
 const [query,setQuery]=useState(""),[page,setPage]=useState(1),[selected,setSelected]=useState<CustomerCallGroup|null>(null),[exportError,setExportError]=useState("");
 const canDownload=!!batch&&!recordError&&columns.length>0&&rows.length>0&&rows.length===batch.eligible_records;
 function downloadRecords(){
  if(!canDownload)return;
  setExportError("");
  try{
   // Verified uploaded cohort, not call records. This recreates an XLSX from stored CSV data.
   const file=makeServiceReport(rows,columns);
   const url=URL.createObjectURL(file),a=document.createElement("a");
   a.href=url;
   a.download=(campaign.name.trim().replace(/[^a-zA-Z0-9_-]+/g,"_").slice(0,120)||campaign.id)+"_Uploaded_Excel.xlsx";
   try{document.body.appendChild(a);a.click();}finally{a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }catch{setExportError("Unable to download the uploaded customer data. Please try again.");}
 }
 const groups=consolidateCalls(calls);
 const q=query.trim().toLowerCase();
 const filtered=groups.filter(g=>{
  return (filter==="Appointments"?g.booked:filter==="Attempted"?true:filter==="All"||!filter?true:(VISIBLE_CALL_STATUSES as readonly string[]).includes(filter)?visibleCallStatus(g.outcome)===filter:g.calls.some(call=>matchesFilter(call,filter)))
   &&(statusFilter==="All Statuses"||customerStatus(g)===statusFilter)
   &&(!q||[g.outcome.status,g.outcome.reason].some(v=>v.toLowerCase().includes(q))||g.calls.some(call=>[call.name,call.phone,call.registration,call.model,call.service,call.status,call.category,call.summary].some(v=>v.toLowerCase().includes(q))));
 });
 function exportFilteredTable(){
  if(!filtered.length)return;
  setExportError("");
  try{
   const headers=["Sr. No.","Outcome Call Date & Time (IST)","Customer Name","Mobile Number","Reg. No.","Model","Service Type","Attempts","Call Status","Outcome Call Duration","Call Summary"];
   const data=filtered.map((group,index)=>{
    const call=group.meaningful;
    const {date,time}=stamp(call.reportingDate,call.reportingSource);
    return [String(index+1),[date,time].filter(Boolean).join(" "),call.name||"",call.phone||"",call.registration||"",call.model||"",call.service||"",String(group.calls.length),customerStatus(group),call.duration===null?"":call.duration+"s",call.summary||""];
   });
   const file=makeServiceReport(data,headers);
   const url=URL.createObjectURL(file),a=document.createElement("a");
   a.href=url;
   a.download=(campaign.name.trim().replace(/[^a-zA-Z0-9_-]+/g,"_").slice(0,120)||campaign.id)+"_Call_Records.xlsx";
   try{document.body.appendChild(a);a.click();}finally{a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }catch{setExportError("Unable to export call records. Please try again.");}
 }
 const latestByPhone=new Map(groups.map(g=>[g.phone,g.latest]));
 const retryReason=(call:CampaignCallRecord)=>{
  if(readOnly)return "Retry requires an authorized account.";
  if(!retryHistoryReady||!originalAgent||!originalVersion)return "Verified retry configuration unavailable.";
  if(activeRetryPhones.has(normalizePhone(call.phone)))return "A retry is already queued or active.";
  if(latestByPhone.get(call.phone)?.id!==call.id)return "An earlier attempt; select the customer's latest attempt.";
  const check=manualRetryEligibility({phone:call.phone,status:call.status,humanStatus:classifyCall(call).reason==="Voicemail"?"voicemail":classifyCall(call).human?"human":"unknown",appointment:call.appointment,
   noConversationEvidence:classifyCall(call).retryable});
  return check.eligible?"":check.reason;
 };
 const eligible=(call:CampaignCallRecord)=>!retryReason(call);
 const priorOutcome=(g:CustomerCallGroup):string=>{
  if(g.outcome.status!=="Not Reached"&&g.outcome.status!=="Call Failed")return g.outcome.reason;
  if(g.calls.some(c=>classifyCall(c).human))return "Previous conversation requires staff follow-up.";
  return "";
 };
 const groupRetryReason=(g:CustomerCallGroup)=>priorOutcome(g)||retryReason(g.latest);
 const eligibleGroup=(g:CustomerCallGroup)=>!groupRetryReason(g);
 const eligibleFiltered=filtered.filter(eligibleGroup);
 const pages=Math.max(1,Math.ceil(filtered.length/15)),current=Math.min(page,pages),offset=(current-1)*15;
 return <section className="crm-panel review-panel">
  <div className="panel-title review-record-head">
   <h2><ReviewArtwork kind="excel"/>Call Records</h2>
   <div className="review-search"><input type="search" placeholder="Search customer records…" aria-label="Search customer call records" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></div>
   <select aria-label="Filter call records by status" value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setPage(1);}}><option>All Statuses</option>{VISIBLE_CALL_STATUSES.map(status=><option key={status}>{status}</option>)}</select>
   {!readOnly&&<button type="button" className="cp-manual-bulk-retry" disabled={!retrySelected.length} onClick={()=>openRetry(retrySelected)}>Bulk Retry ({retrySelected.length})</button>}
   <button type="button" className="cp-excel-download-group review-download-records" disabled={!canDownload} onClick={downloadRecords} title="Download uploaded customer Excel" aria-label="Download uploaded customer Excel">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg><span>Your Uploaded Excel</span>
   </button>
   <button type="button" className="cp-export-table-btn" onClick={exportFilteredTable} disabled={!filtered.length} title="Export all matching call records to Excel">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 4h11l5 5v11H4zM15 4v5h5M8 13h8M8 17h8"/></svg>
    Export
   </button>
  </div>
  {kpiContent}
  {exportError&&<p role="alert" className="review-note">{exportError}</p>}
  <div className="tablewrap review-table" tabIndex={0} role="region" aria-label="Campaign call records, scroll horizontally to see all columns">
   <table className="crm-table"><thead><tr><th><input type="checkbox" aria-label="Select all eligible filtered customers across all pages" title="Select all eligible filtered customers across all pages" checked={eligibleFiltered.length>0&&eligibleFiltered.every(g=>retrySelected.includes(g.phone))} disabled={!eligibleFiltered.length} onChange={e=>setRetrySelected(e.target.checked?Array.from(new Set([...retrySelected,...eligibleFiltered.map(g=>g.phone)])):retrySelected.filter(phone=>!eligibleFiltered.some(g=>g.phone===phone)))}/></th><th>Sr. No.</th><th>Outcome Call Date &amp; Time</th><th>Customer Details</th><th>Reg. No.</th><th>Model</th><th>Service Type</th><th>Attempts</th><th>Call Status</th><th>Outcome Call Duration</th><th>Call Summary</th><th>Retry</th></tr></thead>
    <tbody>{filtered.slice(offset,offset+15).map((group,i)=>{const call=group.meaningful;const latest=group.latest;const pending=activeRetries.get(normalizePhone(group.phone));return <tr key={group.key} className="cp-clickable-call-row" role="button" tabIndex={0} aria-label={"View call details for "+(call.name||call.phone||"customer")} onClick={e=>{const control=e.target instanceof Element?e.target.closest("button,a,input,select,textarea,[role='button']"):null;if(control&&control!==e.currentTarget)return;setSelected(group);}} onKeyDown={e=>{if(e.target!==e.currentTarget)return;if(e.key==="Enter"||e.key===" "){e.preventDefault();setSelected(group);}}}>
     <td><input type="checkbox" aria-label={"Select "+(call.name||call.phone)+" for retry"} disabled={!eligibleGroup(group)} checked={retrySelected.includes(group.phone)} onClick={e=>e.stopPropagation()} onChange={e=>{const checked=e.currentTarget.checked;setRetrySelected(old=>checked?Array.from(new Set([...old,group.phone])):old.filter(phone=>phone!==group.phone));}}/></td><td>{offset+i+1}</td><td><span className="cp-call-record-date">{(()=>{const {date,time}=stamp(call.reportingDate,call.reportingSource);return <><strong>{date}</strong>{time&&<small>{time}</small>}</>;})()}</span></td>
     <td><div className="cp-call-record-customer"><strong>{call.name||"—"}</strong><small>{call.phone||"—"}</small></div></td>
     <td>{call.registration||"—"}</td><td>{call.model||"—"}</td><td>{call.service||"—"}</td>
     <td><strong>{group.calls.length}</strong></td>
     <td><span className="cp-call-record-badge" data-call-status={customerStatus(group)} style={{backgroundColor:visibleStatusColor(customerStatus(group)),backgroundImage:"none",color:"#fff",borderColor:visibleStatusColor(customerStatus(group))}} title={group.outcome.reason}>{customerStatus(group)}</span></td>
     <td>{call.duration===null?"—":call.duration+"s"}</td>
     <td><span className="cp-call-record-summary" title={call.summary}>{call.summary||"—"}</span></td><td><button type="button" className="cp-manual-retry-btn" disabled={!eligibleGroup(group)} title={groupRetryReason(group)||"Configure manual retry"} onClick={()=>openRetry([group.phone])}>{pending?(pending.state==="queued"?"Queued":pending.state==="needs_reconciliation"?"Review":"In progress")+(pending.retry_agent_version?" · V"+pending.retry_agent_version:""):"Retry"}</button></td>
    </tr>;})}{!filtered.length&&<tr><td colSpan={12}><EmptyState kind="calls" title="No call records available" description="No stored calls match this campaign and the current selection." action={query?<button type="button" onClick={()=>{setQuery("");setPage(1);}}>Clear search</button>:undefined}/></td></tr>}</tbody>
   </table>
  </div>
  <div className="review-pagination"><span>{filtered.length} matching customers · {retryHistory.filter(r=>r.state==="queued").length} retries queued · {retryHistory.filter(r=>r.state==="submitted").length} submitted · {retryHistory.filter(r=>r.state==="needs_reconciliation").length} need review</span><Pagination label="Campaign call record pages" page={current} pages={pages} onChange={setPage}/></div>
  {retryDialog&&<div className="cp-retry-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!retrySubmitting)setRetryDialog(false);}}>
   <div className="cp-retry-dialog" role="dialog" aria-modal="true" aria-labelledby="cp-retry-heading">
    <div className="cp-retry-header">
     <div className="cp-retry-heading"><span className="cp-retry-icon" aria-hidden="true">↻</span><div><h2 id="cp-retry-heading">{retrySelected.length===1?"Retry Call":"Bulk Retry"}</h2><span>{retrySelected.length} {retrySelected.length===1?"customer":"customers"} selected</span></div></div>
     <button type="button" className="cp-retry-close" aria-label="Close retry dialog" disabled={retrySubmitting} onClick={()=>setRetryDialog(false)}>×</button>
    </div>
    <div className="cp-retry-body">
     <div className="cp-retry-original"><span>{campaign.name}</span><strong>Original · V{originalVersion||"—"}</strong></div>
     <div className="cp-retry-version">
      <label htmlFor="cp-retry-version">Committed agent version for retry</label>
      <div><input id="cp-retry-version" inputMode="numeric" value={retryVersion} disabled={retrySubmitting||versionLoading} onChange={e=>setRetryVersion(e.target.value)}/><button type="button" disabled={!originalAgent||versionLoading||retrySubmitting} onClick={latestVersion}>{versionLoading?"Checking…":"Use latest Sarvam version"}</button></div>
      {versionValid&&retryVersion!==originalVersion&&<small>Original V{originalVersion} → Retry V{retryVersion}. Original campaign unchanged.</small>}
     </div>
     <div className="cp-retry-fields">
      <label htmlFor="cp-retry-attempts">Additional attempts<input id="cp-retry-attempts" type="number" min={1} max={5} value={retryAttempts} onChange={e=>setRetryAttempts(Number(e.target.value))}/></label>
      <label htmlFor="cp-retry-interval">Interval (min)<input id="cp-retry-interval" type="number" min={5} max={1440} value={retryInterval} onChange={e=>setRetryInterval(Number(e.target.value))}/></label>
     </div>
     <div className="cp-retry-schedule-options">
      <label><input type="radio" name="retry-schedule" checked={retrySchedule==="earliest"} onChange={()=>setRetrySchedule("earliest")}/> Earliest permitted calling time</label>
      <label><input type="radio" name="retry-schedule" checked={retrySchedule==="custom"} onChange={()=>setRetrySchedule("custom")}/> Schedule no earlier than (IST)</label>
      {retrySchedule==="custom"&&<input type="datetime-local" aria-label="Retry date and time in IST" value={retryTime} onChange={e=>setRetryTime(e.target.value)}/>}
      <small>Only eligible customers will be queued. Continuing authorizes chargeable calls during permitted calling hours.</small>
     </div>
     {retryMessage&&<p className="cp-retry-feedback" role="status">{retryMessage}</p>}
    </div>
    <div className="cp-retry-footer">
     <button type="button" className="cp-retry-cancel" disabled={retrySubmitting} onClick={()=>setRetryDialog(false)}>Cancel</button>
     <button type="button" className="cp-retry-confirm" disabled={retrySubmitting||versionLoading||!versionValid||!retrySelected.length||!Number.isInteger(retryAttempts)||retryAttempts<1||retryAttempts>5||!Number.isInteger(retryInterval)||retryInterval<5||retryInterval>1440||(retrySchedule==="custom"&&!retryTime)} onClick={queueRetries}>{retrySubmitting?"Queuing…":"Queue Retry · V"+retryVersion}</button>
    </div>
   </div>
  </div>}
  {selected&&<CampaignCallDetails key={selected.key} group={selected} onClose={()=>setSelected(null)}/>}
 </section>;
}

function DetailIcon({kind}:{kind:string}){
 const shapes:Record<string,ReactNode>={phone:<path d="M5 3h4l2 5-3 2c2 3 4 6 6 6l2-3 5 2v4c0 2-2 4-4 4C9 21 3 15 3 7c0-2 0-4 2-4z"/>,user:<><circle cx="12" cy="8" r="4"/><path d="M4 21v-3a8 8 0 0 1 16 0v3"/></>,car:<><path d="m5 10 2-6h10l2 6M3 10h18v8H3zM5 18v3m14-3v3M6 14h2m8 0h2"/></>,calendar:<><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/></>,service:<><circle cx="12" cy="12" r="4"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M19 5l-3 3m-8 8-3 3"/></>,clock:<><circle cx="12" cy="13" r="8"/><path d="M12 9v5l3 2M9 2h6"/></>,status:<path d="M5 20v-6m7 6V9m7 11V4"/>,summary:<><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8m-8 4h8m-8 4h5"/></>,action:<><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 6-7"/></>,play:<><circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/></>};
 return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[kind]}</svg>;
}
export function CampaignCallDetails({group,onClose}:{group:CustomerCallGroup;onClose:()=>void}){
 const call=group.meaningful;
 const [active,setActive]=useState(call.id);
 const current=group.calls.find(c=>c.id===active)??call;
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const node=dialog.current;node?.showModal();return()=>{if(node?.open)node.close();};},[]);
 return <dialog ref={dialog} className="campaign-call-modal cp-customer-modal" aria-labelledby="cp-call-detail-title" onCancel={e=>{e.preventDefault();onClose();}}>
 <div className="ccm-content">
  <header className="ccm-header"><span className="ccm-icon rose"><DetailIcon kind="user"/></span><h2 id="cp-call-detail-title">Customer Call Summary</h2><button type="button" className="ccm-close" aria-label="Close customer details" onClick={onClose}>×</button></header>
  <div className="ccm-identity"><div className="ccm-person"><span className="ccm-avatar"><DetailIcon kind="user"/></span><div><strong>{call.name||"—"}</strong><small>{group.phone}</small></div></div><div className="ccm-vehicle"><DetailIcon kind="car"/><div className="ccm-vehicle-attempts"><div className="ccm-vehicle-line"><strong>{call.model||"—"} · {call.registration||"—"}</strong><span>Total Attempts</span></div><div className="ccm-vehicle-line"><small>{call.service||"Service not specified"}</small><strong>{group.calls.length}</strong></div></div></div></div>
  <dl className="ccm-metrics">{[{name:"Customer Outcome",value:group.outcome.status+" — "+group.outcome.reason,icon:"status",tone:"green"},{name:"Service Type",value:call.service||"—",icon:"service",tone:"violet"},{name:"Outcome Call Duration",value:call.duration===null?"—":call.duration+"s",icon:"clock",tone:"amber"}].map(f=><div key={f.name}><span className={"ccm-icon "+f.tone}><DetailIcon kind={f.icon}/></span><div><dt>{f.name}</dt><dd>{f.value}</dd></div></div>)}</dl>
  <section className="ccm-summary"><h3><span className="ccm-icon violet"><DetailIcon kind="summary"/></span>Call Summary</h3><p>{call.summary||"No conversation summary available."}</p></section>
  {call.nextAction&&<section className="ccm-action"><h3><span className="ccm-icon blue"><DetailIcon kind="action"/></span>Next Action</h3><p>{call.nextAction}</p></section>}
  <section className="ccm-attempts"><h3>Call History · {group.calls.length} attempts</h3><div className="ccm-attempt-list">{group.calls.map((attempt,i)=><button type="button" key={attempt.id} className={"ccm-attempt-item"+(active===attempt.id?" is-active":"")} onClick={()=>setActive(attempt.id)} aria-pressed={active===attempt.id}><strong>Attempt {i+1}{attempt.agentVersion&&" · V"+attempt.agentVersion}</strong><span>{stamp(attempt.reportingDate,attempt.reportingSource).date}</span><span>{label(attempt)}</span></button>)}</div></section>
  <section className="ccm-summary"><h3>Selected Attempt Summary{current.agentVersion&&" · V"+current.agentVersion}</h3><p>{current.summary||"No summary recorded for this attempt."}</p></section>
  <section className="ccm-recording"><h3><span className="ccm-icon green"><DetailIcon kind="play"/></span>Call Recording</h3><div className="ccm-recording-body"><CallRecordingPlayer key={current.id} callId={current.id} duration={current.duration}/></div></section>
  <section className="ccm-transcript"><TranscriptViewer key={current.id} callId={current.id} turns={current.transcript} recipient={current.name||"Customer"} chatStyle/></section>
 </div><footer className="ccm-footer"><button type="button" className="btn-outline" onClick={onClose}>Close</button></footer></dialog>;
}
