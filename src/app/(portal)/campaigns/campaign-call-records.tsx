"use client";
import {useState} from "react";
import {EmptyState} from "@/components/empty-state";
import {Pagination} from "@/components/pagination";
import {CallRecordingPlayer} from "@/components/call-recording-player";
import {TranscriptViewer} from "@/components/transcript-viewer";
import {reportCategoryColor} from "@/lib/report-fields";
import {callStatusBadgeColor} from "@/lib/call-status-badge";
import {makeServiceReport} from "@/lib/campaign-excel";
import {ReviewArtwork} from "./review-artwork";
import "./campaign-review.css";

export type CampaignCallRecord={
 id:string;phone:string;name:string;registration:string;model:string;service:string;
 status:string;category:string;reportingDate:string|null;reportingSource:"started"|"ended"|"synced"|null;
 duration:number|null;summary:string;nextAction:string;transcript:unknown;appointment:boolean;
};
type Props={campaign:{id:string;name:string};batch:{eligible_records:number}|null;
 columns:string[];rows:string[][];recordError:string;calls:CampaignCallRecord[];filter:string};
const label=(call:CampaignCallRecord)=>{
 if(call.status==="answered")return call.category||"Outcome Pending";
 return ({no_answer:"No Answer",not_answered:"No Answer",cancelled:"Cancelled",canceled:"Cancelled",busy:"Busy",failed:"Failed"} as Record<string,string>)[call.status]??call.status.replace(/_/g," ").replace(/\b\w/g,v=>v.toUpperCase());
};
const matchesFilter=(call:CampaignCallRecord,filter:string)=>{
 switch(filter){
 case "Attempted":return true;
 case "Connected":return call.status==="answered";
 case "No Answer":return ["no_answer","not_answered"].includes(call.status);
 case "Busy":return call.status==="busy";
 case "Appointments":return call.appointment;
 case "Pending":return !["answered","failed","busy","no_answer","not_answered","cancelled","canceled"].includes(call.status);
 default:return true;
 }
};
const stamp=(value:string|null,source:CampaignCallRecord["reportingSource"])=>{
 if(!value||!Number.isFinite(Date.parse(value)))return {date:"—",time:""};
 const d=new Date(value);
 return {
  date:d.toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"2-digit",year:"numeric"}),
  time:source==="started"?d.toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hour12:true}):source==="synced"?"Sync date; start unknown":"End date; start unknown",
 };
};
export function CampaignCallRecords({campaign,batch,columns,rows,recordError,calls,filter}:Props){
 const [query,setQuery]=useState(""),[page,setPage]=useState(1),[selected,setSelected]=useState<CampaignCallRecord|null>(null),[exportError,setExportError]=useState("");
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
 const q=query.trim().toLowerCase();
 const filtered=calls.filter(c=>matchesFilter(c,filter)&&(!q||[c.name,c.phone,c.registration,c.model,c.service,c.status,c.category,c.summary].some(v=>v.toLowerCase().includes(q))));
 const pages=Math.max(1,Math.ceil(filtered.length/15)),current=Math.min(page,pages),offset=(current-1)*15;
 return <section className="crm-panel review-panel">
  <div className="panel-title review-record-head">
   <h2><ReviewArtwork kind="excel"/>Call Records</h2>
   <div className="review-search"><input type="search" placeholder="Search customer records…" aria-label="Search customer call records" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></div>
   <div className="cp-excel-download-group"><span>Your Uploaded Excel</span>
    <button type="button" className="review-download-records" disabled={!canDownload} onClick={downloadRecords} title="Download uploaded customer Excel" aria-label="Download uploaded customer Excel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg></button>
   </div>
  </div>
  {exportError&&<p role="alert" className="review-note">{exportError}</p>}
  <div className="tablewrap review-table" tabIndex={0} role="region" aria-label="Campaign call records, scroll horizontally to see all columns">
   <table className="crm-table"><thead><tr><th>Sr. No.</th><th>Call Date &amp; Time</th><th>Customer Details</th><th>Reg. No.</th><th>Model</th><th>Service Type</th><th>Call Status</th><th>Duration</th><th>Call Summary</th><th>Actions</th></tr></thead>
    <tbody>{filtered.slice(offset,offset+15).map((call,i)=><tr key={call.id}>
     <td>{offset+i+1}</td><td><span className="cp-call-record-date">{(()=>{const {date,time}=stamp(call.reportingDate,call.reportingSource);return <><strong>{date}</strong>{time&&<small>{time}</small>}</>;})()}</span></td>
     <td><div className="cp-call-record-customer"><strong>{call.name||"—"}</strong><small>{call.phone||"—"}</small></div></td>
     <td>{call.registration||"—"}</td><td>{call.model||"—"}</td><td>{call.service||"—"}</td>
     <td><span className="cp-call-record-badge" style={{background:reportCategoryColor(call.status,call.category)||callStatusBadgeColor(call.status)}}>{label(call)}</span></td>
     <td>{call.duration===null?"—":call.duration+"s"}</td>
     <td><span className="cp-call-record-summary" title={call.summary}>{call.summary||"—"}</span></td>
     <td><button type="button" className="cp-call-record-detail" onClick={()=>setSelected(call)} aria-label={"View call details for "+(call.name||call.phone||"customer")} title="View call details"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></svg></button></td>
    </tr>)}{!filtered.length&&<tr><td colSpan={10}><EmptyState kind="calls" title="No call records available" description="No stored calls match this campaign and the current selection." action={query?<button type="button" onClick={()=>{setQuery("");setPage(1);}}>Clear search</button>:undefined}/></td></tr>}</tbody>
   </table>
  </div>
  <div className="review-pagination"><span>{filtered.length} matching call records</span><Pagination label="Campaign call record pages" page={current} pages={pages} onChange={setPage}/></div>
  {selected&&<div className="cp-call-detail-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null);}}>
   <section role="dialog" aria-modal="true" aria-labelledby="cp-call-detail-title" className="crm-panel cp-call-detail-dialog">
    <div className="cp-call-detail-header"><h2 id="cp-call-detail-title">Call Details</h2><button type="button" aria-label="Close call details" onClick={()=>setSelected(null)}>×</button></div>
    <dl className="cp-call-detail-fields">{[["Customer",selected.name],["Phone",selected.phone],["Date & Time",(()=>{const {date,time}=stamp(selected.reportingDate,selected.reportingSource);return time?date+" · "+time:date;})()],["Registration",selected.registration],["Model",selected.model],["Service Type",selected.service],["Status",label(selected)],["Duration",selected.duration===null?"—":selected.duration+"s"]].map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value||"—"}</dd></div>)}</dl>
    <h3>Call Summary</h3><p>{selected.summary||"Not available"}</p>
    <h3>Next Action</h3><p>{selected.nextAction||"Not available"}</p>
    <h3>Call Recording</h3><CallRecordingPlayer key={selected.id} callId={selected.id} duration={selected.duration}/>
    <TranscriptViewer key={selected.id} callId={selected.id} turns={selected.transcript} recipient={selected.name||"Customer"}/>
    <button type="button" className="btn-outline" onClick={()=>setSelected(null)}>Close</button>
   </section>
  </div>}
 </section>;
}
