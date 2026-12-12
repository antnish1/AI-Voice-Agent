"use client";
import {TranscriptViewer} from "@/components/transcript-viewer";
import type {TranscriptTurn} from "@/lib/sarvam/transcript";
import {EmptyState} from "@/components/empty-state";
import {Pagination} from "@/components/pagination";
import {useState,useRef} from "react";
import {useRouter} from "next/navigation";
export type TestCallReport={id:string;phone_last4:string|null;agent_id:string|null;agent_version:number|null;connection_id:string|null;caller_number:string|null;status:string;created_at:string;sarvam_attempt_id:string|null;outcome:string|null;duration_seconds:number|null;started_at:string|null;has_transcript:boolean};
const time=(v:string|null)=>v?new Date(v).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}):"—";
const outcomeLabel=(v:string|null)=>v==="answered"?"Outcome Unclassified":v?v.replaceAll("_"," "):"Not synchronized";
const mask=(v:string|null)=>v?"•••• "+v.slice(-4):"—";
export function TestCallReports({records,loadError,query,period}:{records:TestCallReport[];loadError:boolean;query:string;period:string}){
 const [selected,setSelected]=useState<TestCallReport|null>(null),[page,setPage]=useState(1),[transcript,setTranscript]=useState<TranscriptTurn[]>([]),[message,setMessage]=useState("");
 const version=useRef(0),dialog=useRef<HTMLDialogElement>(null);const router=useRouter();const [busy,setBusy]=useState(false),[recording,setRecording]=useState(false),[audioError,setAudioError]=useState(false);
 const scoped=records.filter(r=>period==="all"||new Date(r.created_at)>=new Date(Date.now()-Number(period)*86400000));
 const filtered=scoped.filter(r=>[r.phone_last4,r.agent_id,r.agent_version,r.sarvam_attempt_id,r.status,r.outcome,outcomeLabel(r.outcome)].some(v=>String(v??"").toLowerCase().includes(query.trim().toLowerCase())));
 const pages=Math.max(1,Math.ceil(filtered.length/12)),current=Math.min(page,pages);
 async function load(r:TestCallReport,token:number){const res=await fetch("/api/reports/test-call-detail?id="+encodeURIComponent(r.id),{cache:"no-store"});if(!res.ok)throw Error("Call details unavailable");const data=await res.json();if(token!==version.current)return;setTranscript(data.transcript??[]);setRecording(!!data.interactionId);setSelected({...r,outcome:data.outcome??null,duration_seconds:data.duration??null,started_at:data.startedAt??null,has_transcript:!!data.transcript?.length});setMessage(data.transcript?.length?"":data.interactionId?"No transcript returned by Sarvam.":"Call result not synchronized.");}
 async function open(r:TestCallReport){const token=++version.current;setSelected(r);setTranscript([]);setRecording(false);setAudioError(false);setMessage("Loading call details…");dialog.current?.showModal();try{await load(r,token);}catch{if(token===version.current)setMessage("Call details unavailable.");}}
 async function sync(r:TestCallReport){if(busy)return;const token=version.current;setBusy(true);setMessage("Retrieving existing test call…");try{let offset:number|null=0,phase="attempts",processed=0;for(let pages=0;offset!==null&&pages<20;pages++){const res:Response=await fetch("/api/reports/sync-calls",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"test",id:r.id,offset,phase})});const data=await res.json();if(!res.ok)throw Error(data.error??"Synchronization failed");processed+=Number(data.saved??0);if(data.nextPhase==="interactions"){phase="interactions";offset=0;}else offset=typeof data.nextOffset==="number"?data.nextOffset:null;}if(offset!==null)throw Error("Synchronization incomplete. Retry.");await load(r,token);if(token===version.current&&!processed)setMessage("No matching result returned by Sarvam. No new call was placed.");router.refresh();}catch(e){if(token===version.current)setMessage(e instanceof Error?e.message:"Synchronization failed.");}finally{setBusy(false);}}
 return <><div className="reports-ref-operational" style={{margin:"0",border:0,borderRadius:0}}><div className="panel-title"><h2>Test Call Reports</h2><span>IT Super User Only</span></div>{loadError?<p role="alert">Could not load test call records. Refresh the page to retry.</p>:<div className="reports-ref-operational-stats">{[{name:"Test Calls",value:scoped.length},{name:"Submitted",value:scoped.filter(r=>r.status==="submitted").length},{name:"Verified Outcomes",value:scoped.filter(r=>!!r.outcome).length}].map(x=><span key={x.name}>{x.name}<strong>{x.value}</strong></span>)}</div>}</div>
 <div className="tablewrap"><table className="reports-ref-table"><thead><tr><th>Mobile</th><th>Request Date & Time (IST)</th><th>Agent / Version</th><th>Attempt ID</th><th>Request Status</th><th>Call Outcome</th><th>Duration (sec)</th><th>View</th></tr></thead><tbody>{filtered.slice((current-1)*12,current*12).map(r=><tr key={r.id}><td>{mask(r.phone_last4)}</td><td>{time(r.created_at)}</td><td>{r.agent_id??"—"} / {r.agent_version??"—"}</td><td style={{overflowWrap:"anywhere"}}>{r.sarvam_attempt_id??"—"}</td><td><span className="reports-ref-state" style={{fontWeight:700,textTransform:"capitalize",color:r.status==="submitted"?"#087b55":/fail|reject|cancel/.test(r.status)?"#b42336":"#95600b",background:r.status==="submitted"?"#dff5e9":/fail|reject|cancel/.test(r.status)?"#fde7e9":"#fff1d7"}}>{r.status.replaceAll("_"," ")}</span></td><td>{outcomeLabel(r.outcome)}</td><td>{r.duration_seconds??"—"}</td><td><button type="button" onClick={()=>void open(r)} aria-label="View test call details">View</button></td></tr>)}{!filtered.length&&<tr><td colSpan={8} className="reports-ref-empty-row">{loadError?"Records unavailable.":<EmptyState kind="calls" title="No test calls found" description="No test calls match the selected filters."/>}</td></tr>}</tbody></table></div><footer className="reports-ref-table-footer"><span>{filtered.length} matching test calls</span><Pagination label="Test call pages" page={current} pages={pages} onChange={setPage}/></footer>
 <QAPlaygroundCalls/>
 <dialog ref={dialog} onClose={()=>{version.current++;setSelected(null);setTranscript([]);}} aria-label="Test call details" style={{width:"min(760px,calc(100vw - 32px))",maxHeight:"85vh",overflow:"auto",border:0,borderRadius:16,padding:0}}><section className="crm-panel" style={{margin:0,padding:24}}><div className="panel-title"><h2>Test Call Details</h2><button type="button" aria-label="Close test call details" onClick={()=>dialog.current?.close()}>×</button></div>{selected&&<><dl style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:16}}>{[["Mobile",mask(selected.phone_last4)],["Requested at (IST)",time(selected.created_at)],["Agent ID",selected.agent_id],["Agent version",selected.agent_version],["Connection ID",selected.connection_id],["Caller number",mask(selected.caller_number)],["Attempt ID",selected.sarvam_attempt_id],["Request status",selected.status],["Verified outcome",outcomeLabel(selected.outcome)],["Call started (IST)",time(selected.started_at)],["Duration (seconds)",selected.duration_seconds]].map(([k,v])=><div key={k}><dt className="muted">{k}</dt><dd style={{margin:"4px 0",overflowWrap:"anywhere"}}>{v??"—"}</dd></div>)}</dl><div className="panel-title"><h3>Transcript</h3><button type="button" className="btn-outline" disabled={busy||!selected.sarvam_attempt_id} onClick={()=>void sync(selected)}>{busy?"Synchronizing…":"Sync existing call"}</button></div><p className="muted">{message}</p><TranscriptViewer key={selected.id} turns={transcript} recipient="Test recipient"/><h3>Recording</h3>{recording?<><audio key={selected.id} controls preload="none" src={"/api/reports/test-call-recording?id="+encodeURIComponent(selected.id)} onError={()=>setAudioError(true)}/>{audioError&&<p role="status">Recording unavailable from Sarvam.</p>}</>:<p className="muted">Recording requires a verified interaction ID.</p>}</>}</section></dialog></>;
}


type QAItem={interaction_id:string;started_at:string|null;duration_seconds:number|null;
 num_messages:number|null;connectivity_status:string};
function QAPlaygroundCalls(){
 const [items,setItems]=useState<QAItem[]>([]),[loading,setLoading]=useState(false);
 const [fetched,setFetched]=useState(false),[error,setError]=useState("");
 const [active,setActive]=useState(""),[turns,setTurns]=useState<TranscriptTurn[]>([]);
 const [detailLoading,setDetailLoading]=useState(false);
 async function load(){
  setLoading(true);setError("");try{
   const res=await fetch("/api/reports/qa-playground",{cache:"no-store"});
   if(!res.ok)throw Error("Sarvam QA calls are unavailable.");
   const data=await res.json();setItems(data.items??[]);setFetched(true);
  }catch(e){setError(e instanceof Error?e.message:"Could not retrieve QA calls");}
  finally{setLoading(false);}
 }
 async function detail(id:string){
  setActive(id);setTurns([]);setDetailLoading(true);setError("");
  try{
   const res=await fetch("/api/reports/qa-playground?interaction="+encodeURIComponent(id),{cache:"no-store"});
   if(!res.ok)throw Error("Transcript unavailable");
   const data=await res.json();setTurns(data.transcript??[]);
  }catch{setError("Could not load QA transcript.");}finally{setDetailLoading(false);}
 }
 return <section className="crm-panel" style={{margin:"16px 0",padding:16}}>
  <div className="panel-title"><h3>Sarvam QA Playground Calls</h3>
   <button type="button" className="btn-outline" onClick={()=>void load()} disabled={loading}>{loading?"Loading…":"Load recent QA calls"}</button></div>
  <p className="muted">Standalone Sarvam debug calls from the past 48 hours. Read-only; not production campaign records. Tool traces remain in Sarvam.</p>
  {error&&<p role="alert">{error}</p>}
  {fetched&&!items.length&&<p className="muted">No recent debug calls returned by Sarvam.</p>}
  {!!items.length&&<div className="tablewrap"><table className="crm-table"><thead><tr><th>Started</th><th>Duration</th><th>Turns</th><th>Connection</th><th>Transcript</th></tr></thead>
   <tbody>{items.map(item=><tr key={item.interaction_id}>
    <td>{item.started_at??"—"}</td><td>{item.duration_seconds?.toFixed(0)??"—"} s</td>
    <td>{item.num_messages??"—"}</td><td>{item.connectivity_status}</td>
    <td><button type="button" className="btn-outline" onClick={()=>void detail(item.interaction_id)}>View</button></td>
   </tr>)}</tbody></table></div>}
  {active&&<div style={{marginTop:12}}>
   <h4>QA transcript</h4><small>{active}</small>
   {detailLoading?<p role="status">Loading transcript…</p>:turns.length?
    <TranscriptViewer key={active} turns={turns} recipient="QA tester"/>:<p className="muted">No transcript available for this interaction.</p>}
  </div>}
 </section>;
}
