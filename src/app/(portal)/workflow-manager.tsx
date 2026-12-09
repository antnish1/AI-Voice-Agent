"use client";
import {useMemo,useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import {createWorkflow,updateWorkflow,type WorkflowKind} from "./workflow-actions";
import Image from "next/image";

export type WorkflowRecord={
 id:string;dealership_id:string;customer_name:string;mobile:string;status:string;source_call_record_id?:string|null;
 notes:string;requested_at?:string;appointment_at?:string;priority?:string;purpose?:string;
 pickup_address?:string;drop_address?:string;vehicle_registration_number?:string|null;workshop_confirmed?:boolean;callback_mode?:string;ai_dispatch_status?:string;ai_attempt_id?:string;ai_last_outcome?:string;ai_retry_count?:number;created_at:string
};
type CallbackTableDetails={registration_number:string;vehicle_model:string;callback_reason:string;last_called:string|null;next_callback:string|null};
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
function shownTime(v?:string){return v?new Date(v).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}):"—";}
export function WorkflowManager({kind,records,dealershipId,canManage,dealershipNames,appearance,callbackTable}:{kind:WorkflowKind;records:WorkflowRecord[];dealershipId:string;canManage:boolean;dealershipNames?:Record<string,string>;appearance?:"appointments";callbackTable?:Record<string,CallbackTableDetails>}){
 const router=useRouter(),cfg=config[kind];
 const appointmentDesign=kind==="appointments"&&appearance==="appointments";
 const [open,setOpen]=useState(false),[busy,start]=useTransition(),[error,setError]=useState(""),[success,setSuccess]=useState(""),[query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[requestGroup,setRequestGroup]=useState<"all"|"open"|"completed">("all"),[selected,setSelected]=useState<string|null>(null),[nextStatus,setNextStatus]=useState(""),[verified,setVerified]=useState(false);
 const filtered=useMemo(()=>records.filter(r=>
  (!appointmentDesign||requestGroup==="all"||(requestGroup==="open"?!["completed","cancelled"].includes(r.status):r.status==="completed"))
  &&(filter==="all"||r.status===filter)
  &&([r.customer_name,r.mobile,r.purpose,r.pickup_address,dealershipNames?.[r.dealership_id]].filter(Boolean).join(" ").toLowerCase().includes(query.toLowerCase()))
 ),[records,filter,query,dealershipNames,appointmentDesign,requestGroup]);
 const counts={all:records.length,open:records.filter(r=>!["completed","cancelled"].includes(r.status)).length,completed:records.filter(r=>r.status==="completed").length};
 function submit(form:FormData){setError("");setSuccess("");start(async()=>{const result=await createWorkflow(form);if(result.error)setError(result.error);else{setSuccess(cfg.label+" request saved to your dealership.");setOpen(false);router.refresh();}});}
 function setStatus(form:FormData){setError("");setSuccess("");start(async()=>{const result=await updateWorkflow(form);if(result.error)setError(result.error);else{setSuccess("Status updated.");setSelected(null);setNextStatus("");setVerified(false);router.refresh();}});}
 return <>
 {kind==="callbacks"&&<header className="crm-callback-page-header">
  <div className="crm-callback-page-identity">
   <Image src="/assets/artwork/customers-reference-robots.webp" alt="" aria-hidden="true" width={78} height={78} unoptimized className="crm-callback-page-art"/>
   <div><h1>Callbacks</h1><span className="crm-callback-page-accent" aria-hidden="true"/></div>
  </div>
  {canManage?<button type="button" className="crm-callback-page-new" onClick={()=>{setOpen(v=>!v);setError("");}}>{open?"Close form":"+ New Callback"}</button>:<span className="crm-ops-readonly">View only · Your dealership</span>}
 </header>}
 <section className={"crm-operations"+(kind==="callbacks"?" crm-callback-redesign":"")+(appointmentDesign?" crm-appointment-requests":"")} aria-label={cfg.label+" records"}>
  {kind!=="callbacks"&&!appointmentDesign&&<div className="crm-ops-heading"><div><h2>{cfg.label+" Management"}</h2>{cfg.description&&<p>{cfg.description}</p>}</div>{canManage?<button type="button" onClick={()=>{setOpen(v=>!v);setError("");}}>{open?"Close form":"+ New "+cfg.label}</button>:<span className="crm-ops-readonly">View only · Your dealership</span>}</div>}
  {kind==="callbacks"?<div className="crm-cb-kpis" aria-label="Callback status overview">{[
{name:"Total records",value:counts.all,art:"/reports/total-calls.webp"},
{name:"Open requests",value:counts.open,art:"/reports/callback.webp"},
{name:"Completed",value:counts.completed,art:"/reports/appointment.webp"}
].map((x,i)=><div className={"crm-cb-kpi"+(i===0?" is-active":"")} key={x.name}><span className="crm-cb-kpi-title">{x.name}</span><Image alt="" aria-hidden="true" src={x.art} width={70} height={65} unoptimized className="crm-cb-kpi-art"/><strong>{x.value}</strong></div>)}</div>:!appointmentDesign&&<div className="crm-ops-stats">{[{name:"Total records",value:counts.all,art:"contacts"},{name:"Open requests",value:counts.open,art:"task-schedule"},{name:"Completed",value:counts.completed,art:"checklist"}].map(x=><div key={x.name}><span>{x.name}</span><strong>{x.value}</strong></div>)}</div>}
  {error&&<p className="crm-ops-error" role="alert">{error}</p>}{success&&<p className="crm-ops-success" role="status">{success}</p>}
  {open&&canManage&&<form className="crm-ops-form" action={submit}>
    <input type="hidden" name="kind" value={kind}/><input type="hidden" name="dealership_id" value={dealershipId}/>
    <label>Customer name<input name="customer_name" required minLength={2} maxLength={150} autoComplete="name" placeholder="Customer's full name"/></label>
    <label>Mobile number<input name="mobile" required maxLength={20} inputMode="tel" placeholder="+919876543210"/></label>
    <label>{cfg.date}<input type="datetime-local" name="scheduled_at" required/></label>
    {kind==="callbacks"&&<label>Priority<select name="priority" defaultValue="medium"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>}
    {kind==="appointments"&&<label>Purpose<input name="purpose" minLength={2} maxLength={200} required defaultValue="Service visit"/></label>}
    {kind==="pickup-drop"&&<><label>Pickup address<input name="pickup_address" minLength={5} maxLength={500} required/></label><label>Drop address<input name="drop_address" minLength={5} maxLength={500} required/></label></>}
    <label className="crm-ops-notes">Notes<textarea name="notes" maxLength={2000} rows={2} placeholder="Only confirmed customer-provided details"/></label>
    <p className="crm-ops-form-hint">Manual entries are human follow-ups; only verified caller-requested AI callbacks can enter the separately enabled dial queue.</p>
    <button disabled={busy} type="submit">{busy?"Saving…":"Save request"}</button>
   </form>}
 <div className="crm-ops-toolbar"><input aria-label="Search records" placeholder="Search customer, phone or address..." value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Filter status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All statuses</option>{choices[kind].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select>{appointmentDesign&&<select aria-label="Filter appointment request group" value={requestGroup} onChange={e=>setRequestGroup(e.target.value as "all"|"open"|"completed")}><option value="all">Total records ({counts.all})</option><option value="open">Open requests ({counts.open})</option><option value="completed">Completed ({counts.completed})</option></select>}{appointmentDesign&&canManage&&<button type="button" className="crm-appointment-add-inline" onClick={()=>{setOpen(v=>!v);setError("");}}>{open?"Close form":"+ Add Appointment"}</button>}{kind!=="callbacks"&&!appointmentDesign&&<button type="button" onClick={()=>router.refresh()}>Refresh</button>}</div>
  <div className="tablewrap"><table className="crm-ops-table"><thead><tr><th>Customer</th>{kind==="callbacks"&&<th>Dealership</th>}{kind==="callbacks"&&<><th>Registration No.</th><th>Vehicle Model</th><th>Callback Reason</th><th>Last Called</th><th>Next Callback</th></>}<th>Due date / time</th><th>Details</th><th>Status</th><th>Actions</th></tr></thead><tbody>
   {filtered.map(r=><tr key={r.id}><td>{appointmentDesign?<div className="crm-appointment-person"><span className="crm-appointment-avatar" aria-hidden="true">{r.customer_name.trim().slice(0,1).toUpperCase()||"?"}</span><div><strong>{r.customer_name}</strong><small>{r.mobile}</small></div></div>:<><strong>{r.customer_name}</strong><small>{r.mobile}</small></>}{kind!=="callbacks"&&dealershipNames&&<small>{dealershipNames[r.dealership_id]??"Assigned dealership"}</small>}</td>{kind==="callbacks"&&<td>{dealershipNames?.[r.dealership_id]??"Assigned dealership"}</td>}{kind==="callbacks"&&<><td>{callbackTable?.[r.id]?.registration_number??"—"}</td><td>{callbackTable?.[r.id]?.vehicle_model??"—"}</td><td className="crm-cb-reason" title={callbackTable?.[r.id]?.callback_reason??""}>{callbackTable?.[r.id]?.callback_reason??"—"}</td><td>{shownTime(callbackTable?.[r.id]?.last_called??undefined)}</td><td>{shownTime(callbackTable?.[r.id]?.next_callback??undefined)}</td></>}<td>{shownTime(r.appointment_at??r.requested_at)}</td><td>{kind==="callbacks"?<><strong>{r.callback_mode==="ai"?"AI callback":"Human follow-up"}</strong><small>{r.priority} priority{r.callback_mode==="ai"?" · "+(r.ai_dispatch_status??"none"):""}</small></>:kind==="appointments"?r.purpose:<><div>{r.pickup_address}</div><small>To: {r.drop_address}</small></>}</td><td><span className="crm-ops-status">{r.status.replaceAll("_"," ")}</span></td><td>{canManage?<button type="button" onClick={()=>{setSelected(selected===r.id?null:r.id);setNextStatus(r.status);setVerified(Boolean(r.workshop_confirmed));}}>Update status</button>:<span>View only</span>}</td></tr>)}
   {!filtered.length&&<tr><td colSpan={kind==="callbacks"?11:5} className="crm-ops-empty">No {cfg.label.toLowerCase()} records found. Counts are based on actual dealership data.</td></tr>}
   </tbody></table></div>
  {selected&&canManage&&records.filter(r=>r.id===selected).map(r=><form key={r.id} action={setStatus} className="crm-ops-update">
   <input type="hidden" name="kind" value={kind}/><input type="hidden" name="dealership_id" value={r.dealership_id}/><input type="hidden" name="id" value={r.id}/><input type="hidden" name="verified" value={verified?"true":"false"}/>
   <div><strong>Update: {r.customer_name}</strong><small>Changes are recorded in the dealership database.</small></div>
   <label>New status<select name="status" value={nextStatus} onChange={e=>setNextStatus(e.target.value)}>{choices[kind].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></label>
   {kind!=="callbacks"&&<label className="crm-ops-verify"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/> Workshop has confirmed this booking</label>}
   {kind==="callbacks"&&r.callback_mode==="ai"&&r.ai_dispatch_status==="failed"&&nextStatus==="scheduled"&&
    <label>Reviewed retry time (IST)<input type="datetime-local" name="retry_at" required/><small>Only one retry after a verified busy/no-answer result, during Mon–Sat 10 AM–6 PM.</small></label>}
   <button type="submit" disabled={busy}>{busy?"Updating…":"Save status"}</button><button type="button" onClick={()=>setSelected(null)}>Cancel</button>
   </form>)}
 </section>
 </>;
}
