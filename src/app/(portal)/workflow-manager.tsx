"use client";
import {useEffect,useMemo,useRef,useState,useTransition} from "react";
import {createPortal} from "react-dom";
import {Pagination} from "@/components/pagination";
import {usePortalRouter as useRouter} from "@/components/portal-data";
import {createWorkflow,updateWorkflow,type WorkflowKind} from "./workflow-actions";
import Image from "next/image";

export type WorkflowRecord={
 id:string;dealership_id:string;customer_name:string;mobile:string;status:string;source_call_record_id?:string|null;
 notes:string;requested_at?:string;preferred_callback_at?:string|null;customer_followup_date?:string|null;source?:string;appointment_at?:string;booking_reference?:string|null;priority?:string;purpose?:string;
 pickup_address?:string;drop_address?:string;vehicle_registration_number?:string|null;workshop_confirmed?:boolean;callback_mode?:string;ai_dispatch_status?:string;ai_attempt_id?:string;ai_last_outcome?:string;ai_retry_count?:number;created_at:string
};
type CallbackTableDetails={registration_number:string;vehicle_model:string;callback_reason:string;last_called:string|null;next_callback:string|null;next_callback_date?:string|null};
const config={
 callbacks:{label:"Callback",description:"Track customer-requested AI callbacks and human advisor follow-ups. AI dialing is separately gated.",date:"Callback date & time",timeField:"requested_at"},
 appointments:{label:"Appointment",description:"",date:"Appointment date & time",timeField:"appointment_at"},
 "pickup-drop":{label:"Pickup & Drop",description:"Pickup requests require workshop confirmation before becoming bookings.",date:"Requested pickup date & time",timeField:"requested_at"}
} as const;
const choices={
 callbacks:["pending","scheduled","in_progress","completed","missed","cancelled"],
 appointments:["requested","pending","confirmed","completed","cancelled"],
 "pickup-drop":["requested","pending","confirmed","in_progress","completed","cancelled"]
} as const;
const CALLBACK_PAGE_SIZE=10;
function shownTime(v?:string){return v?new Date(v).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}):"—";}
export function WorkflowManager({kind,records,dealershipId,canManage,dealershipNames,appearance,appointmentDrivers,callbackTable,appointmentToolbarTarget}:{kind:WorkflowKind;records:WorkflowRecord[];dealershipId:string;canManage:boolean;dealershipNames?:Record<string,string>;appearance?:"appointments";appointmentDrivers?:Record<string,string>;callbackTable?:Record<string,CallbackTableDetails>;appointmentToolbarTarget?:HTMLElement}){
 const router=useRouter(),cfg=config[kind];
 const appointmentDesign=kind==="appointments"&&appearance==="appointments";
 const [callbackAnchor,setCallbackAnchor]=useState<{top:number;left:number}|null>(null);
 const appointmentStatusDialog=useRef<HTMLDialogElement>(null);
 const [open,setOpen]=useState(false),[busy,start]=useTransition(),[error,setError]=useState(""),[success,setSuccess]=useState(""),[query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[requestGroup,setRequestGroup]=useState<"all"|"open"|"completed">("all"),[selected,setSelected]=useState<string|null>(null),[nextStatus,setNextStatus]=useState(""),[verified,setVerified]=useState(false);
 const filtered=useMemo(()=>records.filter(r=>
  (!appointmentDesign||requestGroup==="all"||(requestGroup==="open"?!["completed","cancelled"].includes(r.status):r.status==="completed"))
  &&(filter==="all"||r.status===filter)
  &&([r.customer_name,r.mobile,r.booking_reference,r.purpose,r.pickup_address,appointmentDrivers?.[r.id],dealershipNames?.[r.dealership_id]].filter(Boolean).join(" ").toLowerCase().includes(query.toLowerCase()))
 ),[records,filter,query,dealershipNames,appointmentDesign,kind,requestGroup,appointmentDrivers]);
 const [callbackPage,setCallbackPage]=useState(1);
 const callbackPages=Math.max(1,Math.ceil(filtered.length/CALLBACK_PAGE_SIZE));
 const currentCallbackPage=Math.min(callbackPage,callbackPages);
 const callbackOffset=(currentCallbackPage-1)*CALLBACK_PAGE_SIZE;
 const visibleRecords=kind==="callbacks"?filtered.slice(callbackOffset,callbackOffset+CALLBACK_PAGE_SIZE):filtered;
 function changeCallbackPage(page:number){setCallbackPage(page);setSelected(null);setCallbackAnchor(null);}
 useEffect(()=>{if(kind==="callbacks"&&callbackPage>callbackPages)changeCallbackPage(callbackPages);},[kind,callbackPage,callbackPages]);
 const counts={all:records.length,open:records.filter(r=>!["completed","cancelled"].includes(r.status)).length,completed:records.filter(r=>r.status==="completed").length};
 function submit(form:FormData){setError("");setSuccess("");start(async()=>{const result=await createWorkflow(form);if(result.error)setError(result.error);else{setSuccess(cfg.label+" request saved to your dealership.");setOpen(false);router.refresh();}});}
 function setStatus(form:FormData){setError("");setSuccess("");start(async()=>{const result=await updateWorkflow(form);if(result.error)setError(result.error);else{setSuccess("Status updated.");setSelected(null);setCallbackAnchor(null);setNextStatus("");setVerified(false);router.refresh();}});}
 useEffect(()=>{
  if(kind!=="callbacks"||!callbackAnchor)return;
  const dismiss=()=>{setSelected(null);setCallbackAnchor(null);};
  const onKeyDown=(e:KeyboardEvent)=>{if(e.key==="Escape")dismiss();};
  const onScroll=(e:Event)=>{if(e.target instanceof Element&&e.target.closest(".crm-callback-status-position"))return;dismiss();};
  window.addEventListener("resize",dismiss);
  window.addEventListener("scroll",onScroll,true);
  window.addEventListener("keydown",onKeyDown);
  return()=>{window.removeEventListener("resize",dismiss);window.removeEventListener("scroll",onScroll,true);window.removeEventListener("keydown",onKeyDown);};
 },[kind,callbackAnchor]);
 useEffect(()=>{
  const dialog=appointmentStatusDialog.current;
  if(appointmentDesign&&selected&&canManage&&dialog&&!dialog.open)dialog.showModal();
 },[appointmentDesign,selected,canManage]);
 function dismissAppointmentStatus(){if(!busy){setSelected(null);setError("");setNextStatus("");setVerified(false);}}
 const operationsToolbar=<div className="crm-ops-toolbar"><label className="ab-search-field"><span aria-hidden="true">⌕</span><input type="search" aria-label="Search records" placeholder="Search customer, mobile or reference" value={query} onChange={e=>{setQuery(e.target.value);}}/></label><select aria-label="Filter status" value={filter} onChange={e=>{setFilter(e.target.value);}}><option value="all">All statuses</option>{choices[kind].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select>{appointmentDesign&&<select aria-label="Filter appointment request group" value={requestGroup} onChange={e=>setRequestGroup(e.target.value as "all"|"open"|"completed")}><option value="all">Total records ({counts.all})</option><option value="open">Open requests ({counts.open})</option><option value="completed">Completed ({counts.completed})</option></select>}{appointmentDesign&&canManage&&<button type="button" className="crm-appointment-add-inline" onClick={()=>{setOpen(v=>!v);setError("");}}>{"+ Add Appointment"}</button>}{!appointmentDesign&&<button type="button" onClick={()=>router.refresh()}>Refresh</button>}</div>;
 return <>
 <section className={"crm-operations"+(kind==="callbacks"?" crm-callback-redesign":"")+(appointmentDesign?" crm-appointment-requests":"")} aria-label={cfg.label+" records"}>
  {kind==="callbacks"&&<header className="crm-ops-toolbar crm-callback-register-toolbar"><div className="crm-callback-page-identity">
   <Image src="/assets/artwork/campaign-header-robot.webp" alt="" aria-hidden="true" width={36} height={36} unoptimized className="crm-callback-page-art"/>
   <div><h1>Callbacks</h1><span className="crm-callback-page-accent" aria-hidden="true"/></div>
  </div><div className="crm-callback-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/></svg><input aria-label="Search records" placeholder="Search customer, phone or address..." value={query} onChange={e=>{setQuery(e.target.value);if(kind==="callbacks")changeCallbackPage(1);}}/></div><div className="crm-callback-toolbar-actions"><select aria-label="Filter status" value={filter} onChange={e=>{setFilter(e.target.value);if(kind==="callbacks")changeCallbackPage(1);}}><option value="all">All statuses</option>{choices[kind].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select>{canManage?<button type="button" className="crm-callback-page-new" onClick={()=>{setOpen(true);setError("");}}>+ Add Callback</button>:<span className="crm-ops-readonly">View only · Your dealership</span>}</div></header>}
  {kind!=="callbacks"&&!appointmentDesign&&<div className="crm-ops-heading"><div><h2>{cfg.label+" Management"}</h2>{cfg.description&&<p>{cfg.description}</p>}</div>{canManage?<button type="button" onClick={()=>{setOpen(v=>!v);setError("");}}>{open?"Close form":"+ New "+cfg.label}</button>:<span className="crm-ops-readonly">View only · Your dealership</span>}</div>}
  {kind!=="callbacks"&&!appointmentDesign&&<div className="crm-ops-stats">{[{name:"Total records",value:counts.all},{name:"Open requests",value:counts.open},{name:"Completed",value:counts.completed}].map(x=><div key={x.name}><span>{x.name}</span><strong>{x.value}</strong></div>)}</div>}
  {error&&!(appointmentDesign&&selected)&&<p className="crm-ops-error" role="alert">{error}</p>}{success&&<p className="crm-ops-success" role="status">{success}</p>}
  {open&&canManage&&<div className={appointmentDesign||kind==="callbacks"?"crm-appointment-create-overlay":"crm-appointment-create-inline"} onMouseDown={e=>{if((appointmentDesign||kind==="callbacks")&&e.target===e.currentTarget&&!busy)setOpen(false);}}><section className={appointmentDesign?"crm-appointment-create-dialog":kind==="callbacks"?"crm-appointment-create-dialog crm-callback-create-dialog":"crm-appointment-create-inline-section"} role={appointmentDesign||kind==="callbacks"?"dialog":undefined} aria-modal={appointmentDesign||kind==="callbacks"?true:undefined} aria-labelledby={appointmentDesign?"crm-new-appointment-title":kind==="callbacks"?"crm-new-callback-title":undefined}>{kind==="callbacks"&&<header className="crm-appointment-create-header"><div><h2 id="crm-new-callback-title">Add Callback</h2></div><button type="button" aria-label="Close callback form" onClick={()=>setOpen(false)} disabled={busy}>×</button></header>}{appointmentDesign&&<header className="crm-appointment-create-header"><span className="crm-appointment-create-icon" aria-hidden="true">▦</span><div><h2 id="crm-new-appointment-title">New Appointment Request</h2><p>Enter customer details and appointment information to schedule a service visit</p></div><button type="button" aria-label="Close appointment form" onClick={()=>setOpen(false)} disabled={busy}>×</button></header>}<form className={appointmentDesign||kind==="callbacks"?"crm-ops-form crm-appointment-create-form":"crm-ops-form"} action={submit}>
    <input type="hidden" name="kind" value={kind}/><input type="hidden" name="dealership_id" value={dealershipId}/>
    <label>Customer name<input name="customer_name" required minLength={2} maxLength={150} autoComplete="name" placeholder="Customer's full name"/></label>
    <label>Mobile number<input name="mobile" required maxLength={20} inputMode="tel" placeholder="+919876543210"/></label>
    <label>{cfg.date}<input type="datetime-local" name="scheduled_at" required/></label>
    {kind==="callbacks"&&<label>Priority<select name="priority" defaultValue="medium"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>}
    {kind==="appointments"&&<label>Purpose<select name="purpose" defaultValue="Service visit" required><option value="Service visit">Service visit</option><option value="Pickup & Drop">Pickup & Drop</option><option value="Workshop visit">Workshop visit</option></select></label>}
    {kind==="pickup-drop"&&<><label>Pickup address<input name="pickup_address" minLength={5} maxLength={500} required/></label><label>Drop address<input name="drop_address" minLength={5} maxLength={500} required/></label></>}
    <label className="crm-ops-notes">Notes<textarea name="notes" maxLength={2000} rows={2} placeholder="Only confirmed customer-provided details"/></label>
    
    <div className="crm-appointment-create-actions">{(appointmentDesign||kind==="callbacks")&&<button type="button" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button>}<button disabled={busy} type="submit">{busy?"Saving…":"Save Request"}</button></div>
   </form></section></div>}
 {kind!=="callbacks"&&(appointmentDesign&&appointmentToolbarTarget?createPortal(operationsToolbar,appointmentToolbarTarget):operationsToolbar)}
  <div className="tablewrap"><table className={appointmentDesign?"crm-ops-table crm-appointment-requests-table":"crm-ops-table"}>{appointmentDesign&&<colgroup><col style={{width:"17%"}}/><col style={{width:"16%"}}/><col style={{width:"12%"}}/><col style={{width:"20%"}}/><col style={{width:"13%"}}/><col style={{width:"11%"}}/><col style={{width:"11%"}}/></colgroup>}
  <thead>{appointmentDesign?<tr><th>Customer Name</th><th>Mobile Number</th><th>Booking Ref.</th><th>Appointment Date &amp; Time</th><th>Type</th><th>Status</th><th>Driver</th></tr>:<tr><th>Customer</th>{kind==="callbacks"&&<th>Dealership</th>}{kind==="callbacks"&&<><th>Registration No.</th><th>Vehicle Model</th><th>Callback Reason</th><th>Last Called</th><th>Next Callback</th></>}<th>Due date / time</th><th>Details</th><th>Status</th>{kind!=="callbacks"&&<th>Actions</th>}</tr>}</thead>
  <tbody>
   {visibleRecords.map(r=><tr key={r.id} className={appointmentDesign&&canManage?"crm-appointment-clickable-row":kind==="callbacks"&&canManage?"crm-callback-clickable-row":undefined} role={(appointmentDesign||kind==="callbacks")&&canManage?"button":undefined} tabIndex={(appointmentDesign||kind==="callbacks")&&canManage?0:undefined} aria-label={(appointmentDesign||kind==="callbacks")&&canManage?"Update status for "+r.customer_name:undefined} aria-expanded={kind==="callbacks"&&canManage?selected===r.id:undefined} onClick={e=>{
     if(!canManage||e.target instanceof Element&&e.target.closest("button,a,input,select,textarea,[role='button']"))return;
     if(appointmentDesign){e.currentTarget.querySelector<HTMLButtonElement>(".crm-appointment-hidden-action button")?.click();return;}
     if(kind!=="callbacks")return;
     const closing=selected===r.id;
     setSelected(closing?null:r.id);setNextStatus(r.status);setVerified(Boolean(r.workshop_confirmed));
     if(closing){setCallbackAnchor(null);return;}
     const rect=e.currentTarget.getBoundingClientRect();
     const panelWidth=Math.min(300,window.innerWidth-24);
     const left=Math.max(12,Math.min(rect.right-panelWidth,window.innerWidth-panelWidth-12));
     const panelHeight=240;
     const top=rect.bottom+panelHeight>window.innerHeight-12?Math.max(12,rect.top-panelHeight-6):rect.bottom+6;
     setCallbackAnchor({top,left});
    }} onKeyDown={e=>{if(!canManage||e.target!==e.currentTarget)return;if(e.key==="Enter"||e.key===" "){e.preventDefault();e.currentTarget.click();}}}>
    <td data-label={kind==="callbacks"?"Customer":undefined}>{appointmentDesign?<div className="crm-appointment-person"><span className="crm-appointment-avatar" aria-hidden="true">{r.customer_name.trim().slice(0,1).toUpperCase()||"?"}</span><div><strong>{r.customer_name}</strong></div></div>:<><strong>{r.customer_name}</strong><small>{r.mobile}</small></>}{kind!=="callbacks"&&dealershipNames&&<small>{dealershipNames[r.dealership_id]??"Assigned dealership"}</small>}</td>
    {appointmentDesign?<><td><span className="crm-appointment-mobile">{r.mobile||"—"}</span></td><td><span className="crm-appointment-reference">{r.booking_reference?.trim()||"—"}</span></td>
    <td>{shownTime(r.appointment_at)}</td>
    <td><span className="crm-appointment-type" data-visit-type={r.purpose?.toLowerCase().includes("pickup")?"pickup":"self"}>{r.purpose?.toLowerCase().includes("pickup")?"Pickup & Drop":"Self-visit"}</span></td>
    <td><span className="crm-ops-status" data-status={r.status.toLowerCase()}>{r.status.replaceAll("_"," ")}</span>{appointmentDesign&&<span className="crm-appointment-hidden-action">{canManage?<button type="button" aria-expanded={selected===r.id} onClick={e=>{
      const closing=selected===r.id;
      setSelected(closing?null:r.id);
      if(appointmentDesign)setError("");
      setNextStatus(r.status);setVerified(Boolean(r.workshop_confirmed));
      setCallbackAnchor(null);
     }}>Update status</button>:<span>View only</span>}</span>}</td>
    <td><span className="crm-appointment-driver">{r.purpose?.toLowerCase().includes("pickup")?(appointmentDrivers?.[r.id]||"Not assigned"):"N/A"}</span></td>
    </>:<>{kind==="callbacks"&&<td data-label="Dealership">{dealershipNames?.[r.dealership_id]??"Assigned dealership"}</td>}{kind==="callbacks"&&<><td data-label="Registration No.">{callbackTable?.[r.id]?.registration_number??"—"}</td><td data-label="Vehicle Model">{callbackTable?.[r.id]?.vehicle_model??"—"}</td><td data-label="Callback Reason" className="crm-cb-reason"><CallbackReason reason={callbackTable?.[r.id]?.callback_reason??"—"} customer={r.customer_name}/></td><td data-label="Last Called">{shownTime(callbackTable?.[r.id]?.last_called??undefined)}</td><td data-label="Next Callback">{callbackTable?.[r.id]?.next_callback?shownTime(callbackTable[r.id].next_callback ?? undefined):callbackTable?.[r.id]?.next_callback_date?new Date(callbackTable[r.id].next_callback_date+"T12:00:00+05:30").toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium"})+" (time not agreed)":"Time to be agreed"}</td></>}
    <td data-label={kind==="callbacks"?"Due date / time":undefined}>{kind==="callbacks"?(callbackTable?.[r.id]?.next_callback?shownTime(callbackTable[r.id].next_callback ?? undefined):callbackTable?.[r.id]?.next_callback_date?new Date(callbackTable[r.id].next_callback_date+"T12:00:00+05:30").toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium"})+" (time not agreed)":"Time to be agreed"):shownTime(r.appointment_at??r.requested_at)}</td>
    <td data-label={kind==="callbacks"?"Details":undefined}>{kind==="callbacks"?<><strong>{r.callback_mode==="ai"?"AI callback":"Human follow-up"}</strong><small>{r.priority} priority{r.callback_mode==="ai"?" · "+(r.ai_dispatch_status??"none"):""}</small></>:<><div>{r.pickup_address}</div><small>To: {r.drop_address}</small></>}</td>
    <td data-label={kind==="callbacks"?"Status":undefined}><span className="crm-ops-status">{r.status.replaceAll("_"," ")}</span></td></>}
    {!appointmentDesign&&kind!=="callbacks"&&<td data-label={undefined}>{canManage?<button type="button" aria-expanded={selected===r.id} onClick={e=>{
      const closing=selected===r.id;
      setSelected(closing?null:r.id);
      if(appointmentDesign)setError("");
      setNextStatus(r.status);setVerified(Boolean(r.workshop_confirmed));
      setCallbackAnchor(null);
     }}>Update status</button>:<span>View only</span>}</td>}
   </tr>)}
   {!filtered.length&&<tr><td colSpan={appointmentDesign?6:kind==="callbacks"?10:5} className="crm-ops-empty">{kind==="appointments"?<div className="ab-glossy-empty-state"><img src="/assets/artwork/Glossy%20Clipboard%20with%20Megaphone%20and%20Checkmark.png" alt="" decoding="async"/><strong>No appointment requests yet</strong><span>Appointment requests will appear here when available.</span></div>:<div className="crm-ops-glossy-empty"><img src="/assets/artwork/Glossy%20Clipboard%20with%20Megaphone%20and%20Checkmark.png" alt="" aria-hidden="true" decoding="async"/><strong>No callbacks yet</strong><span>Callback records will appear here when available.</span></div>}</td></tr>}
  </tbody></table></div>
  {kind==="callbacks"&&<footer className="crm-callback-pagination"><span className="crm-callback-record-count" role="status">Showing {filtered.length?callbackOffset+1:0}–{Math.min(callbackOffset+CALLBACK_PAGE_SIZE,filtered.length)} of {filtered.length} records{records.length>=200?" (loaded)":""}</span><Pagination page={currentCallbackPage} pages={callbackPages} onChange={changeCallbackPage} label="Callback pages"/></footer>}
  {kind==="callbacks"&&callbackAnchor&&selected&&canManage&&typeof document!=="undefined"&&createPortal(
    <div className="crm-callback-status-position" role="dialog" aria-label="Update callback status" style={{position:"fixed",top:callbackAnchor.top,left:callbackAnchor.left,zIndex:3000}}>
      {records.filter(r=>r.id===selected).map(r=><form key={r.id} action={setStatus} className={kind==="callbacks"?"crm-ops-update crm-callback-status-popover":"crm-ops-update"}>
   <input type="hidden" name="kind" value={kind}/><input type="hidden" name="dealership_id" value={r.dealership_id}/><input type="hidden" name="id" value={r.id}/><input type="hidden" name="verified" value={verified?"true":"false"}/>
   <div className="crm-ops-update-heading"><strong>Update: {r.customer_name}</strong><small>Changes are recorded in the dealership database.</small></div>
   <label>New status<select name="status" value={nextStatus} onChange={e=>setNextStatus(e.target.value)}>{choices[kind].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></label>
   {kind!=="callbacks"&&<label className="crm-ops-verify"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/> Workshop has confirmed this booking</label>}
   {kind==="callbacks"&&r.callback_mode==="ai"&&r.ai_dispatch_status==="failed"&&nextStatus==="scheduled"&&
    <label>Reviewed retry time (IST)<input type="datetime-local" name="retry_at" required/><small>Only one retry after a verified busy/no-answer result, during Mon–Sat 10 AM–6 PM.</small></label>}
   <button type="submit" disabled={busy}>{busy?"Updating…":"Save status"}</button><button type="button" onClick={()=>{setSelected(null);setCallbackAnchor(null);}}>Cancel</button>
   </form>)}
    </div>,document.body)}
  {kind!=="callbacks"&&!appointmentDesign&&records.filter(r=>r.id===selected).map(r=><form key={r.id} action={setStatus} className="crm-ops-update">
   <input type="hidden" name="kind" value={kind}/><input type="hidden" name="dealership_id" value={r.dealership_id}/><input type="hidden" name="id" value={r.id}/><input type="hidden" name="verified" value={verified?"true":"false"}/>
   <div className="crm-ops-update-heading"><strong>Update: {r.customer_name}</strong><small>Changes are recorded in the dealership database.</small></div>
   <label>New status<select name="status" value={nextStatus} onChange={e=>setNextStatus(e.target.value)}>{choices[kind].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></label>
   <label className="crm-ops-verify"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/> Workshop has confirmed this booking</label>
   <button type="submit" disabled={busy}>{busy?"Updating…":"Save status"}</button><button type="button" onClick={()=>{setSelected(null);setCallbackAnchor(null);}}>Cancel</button>
   </form>)}
 </section>
 {appointmentDesign&&selected&&canManage&&records.filter(r=>r.id===selected).map(r=><dialog key={r.id} ref={appointmentStatusDialog} className="crm-appointment-status-dialog" aria-labelledby="crm-appointment-status-title" onCancel={e=>{e.preventDefault();dismissAppointmentStatus();}}>
   <header className="crm-appointment-status-header"><div><h2 id="crm-appointment-status-title">Update status</h2><small>Booking reference: {r.booking_reference??"—"}</small></div><button type="button" aria-label="Close status popup" disabled={busy} onClick={dismissAppointmentStatus}>×</button></header>
   <form action={setStatus} className="crm-appointment-status-form">
    <input type="hidden" name="kind" value={kind}/><input type="hidden" name="dealership_id" value={r.dealership_id}/><input type="hidden" name="id" value={r.id}/><input type="hidden" name="verified" value={verified?"true":"false"}/>
    <div className="crm-appointment-status-customer"><strong>{r.customer_name}</strong><small>{shownTime(r.appointment_at)}</small></div>
    <label>New status<select name="status" value={nextStatus} disabled={busy} onChange={e=>setNextStatus(e.target.value)}>{choices[kind].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></label>
    <label className="crm-appointment-status-verify"><input type="checkbox" checked={verified} disabled={busy} onChange={e=>setVerified(e.target.checked)}/> Workshop has confirmed this booking</label>
    {error&&<p className="crm-appointment-status-error" role="alert">{error}</p>}
    <footer><button type="button" disabled={busy} onClick={dismissAppointmentStatus}>Cancel</button><button type="submit" disabled={busy}>{busy?"Updating…":"Save status"}</button></footer>
   </form>
  </dialog>)}
 </>;
}

/** Keep the table compact; the native modal preserves the full original reason. */
function CallbackReason({reason,customer}:{reason:string;customer:string}){
 const preview=useRef<HTMLDivElement>(null),dialog=useRef<HTMLDialogElement>(null);
 const [overflow,setOverflow]=useState(false);
 useEffect(()=>{
  const node=preview.current;if(!node)return;
  const measure=()=>setOverflow(node.scrollHeight>node.clientHeight+1);
  measure();
  const observer=new ResizeObserver(measure);observer.observe(node);
  return()=>observer.disconnect();
 },[reason]);
 return <>
  <div ref={preview} className="crm-cb-reason-preview">{reason}</div>
  {overflow&&<button type="button" className="crm-cb-reason-more" aria-haspopup="dialog" aria-label={"View full callback reason for "+customer} onClick={()=>dialog.current?.showModal()}>View More</button>}
  <dialog ref={dialog} className="crm-cb-reason-dialog" aria-label="Callback reason" onClick={e=>{if(e.target===e.currentTarget){const rect=e.currentTarget.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)e.currentTarget.close();}}}>
   <header><div><h2>Callback Reason</h2><p>{customer}</p></div><button type="button" aria-label="Close callback reason" onClick={()=>dialog.current?.close()}>×</button></header>
   <div className="crm-cb-reason-full">{reason}</div>
   <footer><button type="button" onClick={()=>dialog.current?.close()}>Close</button></footer>
  </dialog>
 </>;
}
