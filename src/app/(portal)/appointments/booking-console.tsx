"use client";
import {useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import {bookStaffAppointment,createBookingSlot} from "./booking-actions";

type Slot={id:string;slot_at:string;kind:string;capacity:number;enabled:boolean;booked:number};
const format=(v:string)=>new Date(v).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",weekday:"short",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});
export function BookingConsole({dealershipId,canManage,slots}:{dealershipId:string;canManage:boolean;slots:Slot[]}){
 const router=useRouter();
 const [busy,start]=useTransition();
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const [kind,setKind]=useState<"service"|"pickup">("service");
 const [customerApproved,setApproved]=useState(false);
 function action(fn:(f:FormData)=>Promise<{error?:string;ok?:boolean;reference?:string}>,form:FormData){
  setError("");setMessage("");
  start(async()=>{const result=await fn(form);if(result.error)setError(result.error);else{setMessage(result.reference?"Appointment confirmed · "+result.reference:"Slot saved.");router.refresh();}});
 }
 const available=slots.filter(s=>s.enabled&&s.booked<s.capacity&&new Date(s.slot_at).getTime()>Date.now());
 return <section className="crm-operations" aria-label="Live appointment booking">
  <div className="crm-ops-heading"><div><h2>Workshop slot booking</h2><p>Manage real slot capacity and issue booking references only after the database reserves a place.</p></div><span className="crm-ops-readonly">{available.length} available slots</span></div>
  {error&&<p role="alert" className="crm-ops-error">{error}</p>}
  {message&&<p role="status" className="crm-ops-success">{message}</p>}
  <div className="crm-ops-stats">
   <div><span>Configured slots</span><strong>{slots.length}</strong></div>
   <div><span>Available now</span><strong>{available.length}</strong></div>
   <div><span>Confirmed reservations</span><strong>{slots.reduce((n,s)=>n+s.booked,0)}</strong></div>
  </div>
  {canManage?<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(290px,1fr))",gap:18,marginTop:16}}>
   <form className="crm-ops-form" action={f=>action(createBookingSlot,f)}>
    <input type="hidden" name="dealership_id" value={dealershipId}/>
    <h3>Add available workshop slot</h3><p>Only slots created here can be booked by Kajal or staff. Sunday pickup at 8 AM may be configured.</p>
    <label>Date<input type="date" name="date" required/></label>
    <label>Exact time (IST)<input type="time" name="time" required defaultValue="08:00"/></label>
    <label>Booking type<select name="kind" defaultValue="service"><option value="service">Self-visit service</option><option value="pickup">Pickup for service</option></select></label>
    <label>Concurrent capacity<input name="capacity" type="number" defaultValue={1} min={1} max={20} required/></label>
    <button type="submit" disabled={busy}>{busy?"Saving…":"+ Save available slot"}</button>
   </form>
   <form className="crm-ops-form" action={f=>action(bookStaffAppointment,f)}>
    <input type="hidden" name="dealership_id" value={dealershipId}/>
    <h3>Confirm a customer booking</h3><p>Booking is confirmed only if an enabled slot has capacity. No calling is initiated.</p>
    <label>Customer name<input name="customer_name" minLength={2} maxLength={150} required/></label>
    <label>Mobile<input name="mobile" inputMode="tel" placeholder="+919876543210" required/></label>
    <label>Date<input name="date" type="date" required/></label>
    <label>Time (IST)<input name="time" type="time" required/></label>
    <label>Type<select name="kind" value={kind} onChange={e=>setKind(e.target.value as "service"|"pickup")}><option value="service">Service self-visit</option><option value="pickup">Service pickup/drop</option></select></label>
    {kind==="pickup"&&<><label>Complete pickup address<input name="pickup_address" minLength={5} maxLength={500} required/></label><label>Complete drop address<input name="drop_address" minLength={5} maxLength={500} required/></label></>}
    <label>Notes<textarea name="notes" maxLength={1800} rows={2} placeholder="Customer-reported requirements"/></label>
    <label style={{display:"flex",gap:9,alignItems:"center"}}><input type="checkbox" name="customer_approved" checked={customerApproved} onChange={e=>setApproved(e.target.checked)}/> Customer agreed to this exact appointment</label>
    <button type="submit" disabled={busy||!customerApproved}>{busy?"Confirming…":"Confirm appointment & issue reference"}</button>
   </form>
  </div>:<p className="crm-ops-bottom-note">Only authorized dealership managers can configure availability or reserve appointments.</p>}
  <div className="tablewrap" style={{marginTop:18}}><table className="crm-ops-table"><thead><tr><th>Slot (IST)</th><th>Type</th><th>Reserved</th><th>Remaining</th><th>Status</th></tr></thead><tbody>
   {slots.map(s=><tr key={s.id}><td>{format(s.slot_at)}</td><td>{s.kind==="pickup"?"Pickup / drop":"Self-visit"}</td><td>{s.booked}/{s.capacity}</td><td>{Math.max(0,s.capacity-s.booked)}</td><td>{!s.enabled?"Disabled":s.booked>=s.capacity?"Full":"Open"}</td></tr>)}
   {!slots.length&&<tr><td colSpan={5} className="crm-ops-empty">No bookable slots yet. Add workshop availability before enabling live agent booking.</td></tr>}
  </tbody></table></div>
 </section>;
}
