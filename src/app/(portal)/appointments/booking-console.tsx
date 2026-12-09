"use client";
import {useMemo,useState,useTransition,type ReactNode} from "react";
import {useRouter} from "next/navigation";
import {bookStaffAppointment} from "./booking-actions";
import "./appointments-calendar-reference.css";
import type {WorkflowRecord} from "../workflow-manager";

type VisualIcon="calendar"|"clock"|"pending"|"check"|"list"|"people"|"bell"|"chevron"|"user"|"refresh"|"plus"|"info"|"badge";
function Visual({name,size=18}:{name:VisualIcon;size?:number}){
 const paths:Record<VisualIcon,React.ReactNode>={
 calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6M17 2v6M3 10h18M8 14h2M13 14h2M8 18h2"/></>,
 clock:<><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></>,
 pending:<><path d="M7 3h10M7 21h10M8 4c0 5 8 5 8 8s-8 3-8 8M16 4c0 5-8 5-8 8s8 3 8 8"/></>,
 check:<><circle cx="12" cy="12" r="9"/><path d="m7 12 3 3 7-7"/></>,
 list:<><path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></>,
 people:<><circle cx="9" cy="8" r="3"/><path d="M2 20v-2c0-3 3-5 7-5s7 2 7 5v2M17 6a3 3 0 0 1 0 6M18 14c3 .5 4 2 4 5v1"/></>,
 bell:<><path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 10h18c0-2-3-3-3-10M10 21h4"/></>,
 chevron:<path d="m9 18 6-6-6-6"/>,
 user:<><circle cx="12" cy="8" r="4"/><path d="M4 22c0-5 3-8 8-8s8 3 8 8"/></>,
 refresh:<><path d="M20 6v5h-5M4 18v-5h5"/><path d="M6 9a7 7 0 0 1 12-2l2 4M18 15a7 7 0 0 1-12 2l-2-4"/></>,
 plus:<path d="M12 5v14M5 12h14"/>,
 info:<><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></>,
 badge:<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h4M7 13h3M14 11h4M14 15h4"/></>
 };
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
type Appointment=WorkflowRecord & {booking_reference?:string|null;booking_source?:string|null;booking_slot_id?:string|null};
type Kind="all"|"service"|"pickup";
const zone="Asia/Kolkata";
const pad=(n:number)=>String(n).padStart(2,"0");
function at(value:string){
 const p=new Intl.DateTimeFormat("en-GB",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(value));
 const v=(k:string)=>p.find(x=>x.type===k)?.value??"";
 return {date:v("year")+"-"+v("month")+"-"+v("day"),time:v("hour")+":"+v("minute")};
}
function todayIST(){return at(new Date().toISOString()).date;}
function displayDate(day:string){return new Date(day+"T12:00:00").toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"short",year:"numeric"});}
function timeLabel(v:string){return new Date("2000-01-01T"+v+":00").toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"});}
function kindOf(a:Appointment){return a.purpose?.toLowerCase().includes("pickup")?"pickup":"service";}
function nextMonth(month:string,delta:number){const [y,m]=month.split("-").map(Number);const d=new Date(y,m-1+delta,1,12);return d.getFullYear()+"-"+pad(d.getMonth()+1);}
const statusOptions=["all","confirmed","requested","pending","completed","cancelled"];
export function BookingConsole({dealershipId,canManage,records,children,reminders}:{
 dealershipId:string;dealershipName:string;canManage:boolean;records:Appointment[];children?:ReactNode;reminders?:ReactNode;
}){
 const router=useRouter();
 const today=todayIST();
 const [day,setDay]=useState(today);
 const [month,setMonth]=useState(today.slice(0,7));
 const [tab,setTab]=useState<"calendar"|"all"|"requests"|"reminders">("all");
 const [kind,setKind]=useState<Kind>("all");
 const [status,setStatus]=useState("all");
 const [search,setSearch]=useState("");
 const [bookingOpen,setBookingOpen]=useState(false);
 const [details,setDetails]=useState<Appointment|null>(null);
 const [mode,setMode]=useState<"service"|"pickup">("service");
 const [bookingDate,setBookingDate]=useState(today);
 const [bookingTime,setBookingTime]=useState("09:00");
 const [pickup,setPickup]=useState("");
 const [sameReturn,setSameReturn]=useState(false);
 const [consent,setConsent]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [pending,start]=useTransition();
 const real=useMemo(()=>records.filter(r=>r.appointment_at),[records]);
 const days=useMemo(()=>{
  const [y,m]=month.split("-").map(Number);
  const first=new Date(y,m-1,1,12),total=new Date(y,m,0).getDate();
  return [...Array.from({length:first.getDay()},()=>null as string|null),
   ...Array.from({length:total},(_,i)=>month+"-"+pad(i+1))];
 },[month]);
 const matched=useMemo(()=>real.filter(r=>{
  if(kind!=="all"&&kindOf(r)!==kind)return false;
  if(status!=="all"&&r.status!==status)return false;
  const q=search.trim().toLowerCase();
  return !q||[r.customer_name,r.mobile,r.booking_reference,r.purpose,r.notes].some(s=>String(s??"").toLowerCase().includes(q));
 }),[real,kind,status,search]);
 const byDay=useMemo(()=>{
  const grouped=new Map<string,Appointment[]>();
  for(const r of matched){const d=at(r.appointment_at!).date;grouped.set(d,[...(grouped.get(d)??[]),r]);}
  return grouped;
 },[matched]);
 const dayRecords=useMemo(()=>[...(byDay.get(day)??[])].sort((a,b)=>at(a.appointment_at!).time.localeCompare(at(b.appointment_at!).time)),[byDay,day]);
 const groups=useMemo(()=>{
  const out=new Map<string,Appointment[]>();
  for(const r of dayRecords){const k=at(r.appointment_at!).time;out.set(k,[...(out.get(k)??[]),r]);}
  return [...out].sort(([a],[b])=>a.localeCompare(b));
 },[dayRecords]);
 const upcoming=real.filter(r=>r.status==="confirmed"&&new Date(r.appointment_at!).getTime()>=Date.now()).length;
 const todayCount=real.filter(r=>at(r.appointment_at!).date===today&&r.status==="confirmed").length;
 const pendingCount=real.filter(r=>["requested","pending"].includes(r.status)).length;
 const simultaneous=groups.filter(([,rows])=>rows.length>1).length;
 const showBooking=(date=day,time="09:00")=>{
  const target=date<today?today:date;
  setBookingDate(target);setBookingTime(time);
  setMode("service");setPickup("");setSameReturn(false);setConsent(false);
  setError("");setBookingOpen(true);
 };
 const save=(form:FormData)=>{
  setError("");
  start(async()=>{
   const result=await bookStaffAppointment(form);
   if(result.error){setError(result.error);return;}
   setBookingOpen(false);setNotice("Appointment booked · "+(result.reference??""));
   router.refresh();
  });
 };
 return <section className="ab" aria-label="Appointments workspace">
  <div className="ab-heading ab-illustrated-heading">
   <div className="ab-heading-identity"><img className="ab-heading-robot" src="/assets/robot-icons/calendar.png" alt="" aria-hidden="true"/><div><h1>Appointments</h1><span className="ab-title-accent" aria-hidden="true"/></div></div>
   <div className="ab-heading-actions">
    {canManage&&<button type="button" className="ab-button ab-primary" onClick={()=>showBooking()}>+ New booking</button>}</div>
  </div>
  <div className="ab-stats">
   {[{label:"Today",value:todayCount,art:"calendar"},{label:"Upcoming",value:upcoming,art:"task-schedule"},{label:"Pending",value:pendingCount,art:"call-pending"},{label:"Total Appointments",value:real.length,art:"checklist"}].map((metric,i)=><div className={"ab-illustrated-stat"+(i===0?" ab-stat-featured":"")} key={metric.label}><img src={"/assets/robot-icons/"+metric.art+".png"} alt="" aria-hidden="true"/><div><small>{metric.label}</small><strong>{metric.value}</strong></div></div>)}
  </div>
  {notice&&<div className="ab-notice" role="status">{notice}<button type="button" onClick={()=>setNotice("")}>Dismiss</button></div>}
  <div className="ab-panel ab-illustrated-panel">
   <div className="ab-tabs ab-redesigned-tabs">
    <div role="tablist" aria-label="Appointment views">
     <button type="button" role="tab" aria-selected={tab==="calendar"} className={tab==="calendar"?"active":""} onClick={()=>setTab("calendar")}>Calendar</button>
     <button type="button" role="tab" aria-selected={tab==="all"} className={tab==="all"?"active":""} onClick={()=>setTab("all")}>All appointments</button>
     <button type="button" role="tab" aria-selected={tab==="requests"} className={tab==="requests"?"active":""} onClick={()=>setTab("requests")}>Requests</button>
     <button type="button" role="tab" aria-selected={tab==="reminders"} className={tab==="reminders"?"active":""} onClick={()=>setTab("reminders")}>Booking Reminders</button>
    </div>
   </div>
   {tab!=="requests"&&tab!=="reminders"&&<div className="ab-filters ab-redesigned-filters">
    <label className="ab-search-field"><span aria-hidden="true">⌕</span><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search customer, mobile or reference" aria-label="Search appointments"/></label>
    <select value={kind} onChange={e=>setKind(e.target.value as Kind)} aria-label="Booking type"><option value="all">All types</option><option value="service">Self-visit</option><option value="pickup">Pickup & drop</option></select>
    <select value={status} onChange={e=>setStatus(e.target.value)} aria-label="Status">{statusOptions.map(s=><option key={s} value={s}>{s==="all"?"All statuses":s[0].toUpperCase()+s.slice(1)}</option>)}</select>
   </div>}
   {tab==="calendar"&&<div className="ab-calendar-layout">
    <aside className="ab-month">
     <div className="ab-month-top"><strong><Visual name="calendar" size={19}/> {new Date(month+"-01T12:00:00").toLocaleDateString("en-IN",{month:"long",year:"numeric"})}</strong>
      <span className="ab-month-nav"><button type="button" onClick={()=>setMonth(nextMonth(month,-1))} aria-label="Previous month">‹</button>
      <button type="button" onClick={()=>{setMonth(today.slice(0,7));setDay(today);}}>Today</button>
      <button type="button" onClick={()=>setMonth(nextMonth(month,1))} aria-label="Next month">›</button></span></div>
     <div className="ab-month-grid">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(w=><span className="ab-weekday" key={w}>{w}</span>)}
      {days.map((d,i)=>d?<button key={d} type="button"
       className={"ab-date"+(d===day?" selected":"")+(d===today?" today":"")+(byDay.has(d)?" has-bookings":"")}
       aria-pressed={d===day}
       aria-label={displayDate(d)+", "+(byDay.get(d)?.length??0)+" appointments"}
       onClick={()=>setDay(d)}>
       <span className="ab-date-number">{Number(d.slice(-2))}</span>
       {byDay.has(d)&&<i className={(byDay.get(d)?.length??0)>=3?"ab-booking-many":"ab-booking-few"}>{byDay.get(d)?.length}</i>}
       </button>:<span className="ab-date-spacer" key={"gap"+i}/>)}
     </div>
     <div className="ab-calendar-legend" aria-label="Calendar legend">
       <span><i className="ab-legend-dot ab-legend-one"/> 1–2 Bookings</span>
       <span><i className="ab-legend-dot ab-legend-many"/> 3+ Bookings</span>
       <span><i className="ab-legend-dot ab-legend-selected"/> Selected Date</span>
       <span className="ab-legend-explanation"><Visual name="info" size={16}/> Numbers indicate actual appointments</span>
     </div>
    </aside>
    <div className="ab-day-panel">
     <div className="ab-day-heading"><div className="ab-day-heading-copy"><span className="ab-day-heading-icon"><Visual name="calendar" size={22}/></span><div><h2>{displayDate(day)}</h2><p>{dayRecords.length} appointment{dayRecords.length===1?"":"s"} · {simultaneous} shared time{simultaneous===1?"":"s"}</p></div></div>
      {canManage&&<button type="button" className="ab-button ab-primary" onClick={()=>showBooking(day)}><Visual name="calendar" size={15}/> Book this date</button>}</div>
     {groups.length?<div className="ab-time-groups">{groups.map(([time,rows])=><section className="ab-time-group" key={time}>
      <header><strong><Visual name="clock" size={16}/> {timeLabel(time)}</strong><span>{rows.length} appointment{rows.length===1?"":"s"}</span>
       {canManage&&day>=today&&<button type="button" onClick={()=>showBooking(day,time)}>+ Add another</button>}</header>
      <div className="ab-customer-list">{rows.map(r=><button type="button" key={r.id} className="ab-customer-row" onClick={()=>setDetails(r)}>
       <span className={"ab-avatar "+(kindOf(r)==="pickup"?"ab-pickup":"")}><Visual name="user" size={21}/></span>
       <span className="ab-customer-info"><strong>{r.customer_name}</strong><small>{r.mobile} · {kindOf(r)==="pickup"?"Pickup & drop":"Self-visit"}</small></span>
       <span className="ab-reference"><Visual name="badge" size={15}/>{r.booking_reference??"No reference"}</span>
       <span className={"ab-status ab-"+r.status}>{r.status==="confirmed"&&<Visual name="check" size={13}/>} {r.status}</span><span className="ab-arrow"><Visual name="chevron" size={17}/></span>
      </button>)}</div>
     </section>)}</div>:<div className="ab-empty"><div>📅</div><h3>No appointments for this date</h3><p>Customer bookings will appear here, even when several share the same time.</p>
      {canManage&&day>=today&&<button type="button" className="ab-button ab-primary" onClick={()=>showBooking(day)}>+ Create booking</button>}</div>}
    </div>
   </div>}
   {tab==="all"&&<div className="ab-table-wrap">{matched.length?<table className="ab-table"><thead><tr><th>Customer</th><th>Date & time (IST)</th><th>Type</th><th>Reference</th><th>Status</th><th/></tr></thead>
    <tbody>{matched.map(r=><tr key={r.id}><td><div className="ab-table-customer"><span className="ab-table-avatar" aria-hidden="true">{r.customer_name?.trim().charAt(0).toUpperCase()||"?"}</span><div><strong>{r.customer_name}</strong><small>{r.mobile}</small></div></div></td>
     <td>{displayDate(at(r.appointment_at!).date)} · {timeLabel(at(r.appointment_at!).time)}</td>
     <td>{kindOf(r)==="pickup"?"Pickup & drop":"Self-visit"}</td><td>{r.booking_reference??"—"}</td>
     <td><span className={"ab-status ab-"+r.status}>{r.status}</span></td>
     <td><button type="button" className="ab-view-button" aria-label={"View booking "+(r.booking_reference??r.customer_name)} onClick={()=>setDetails(r)}>View ›</button></td></tr>)}</tbody></table>:<div className="ab-empty">No matching appointments.</div>}</div>}
   {tab==="requests"&&<div className="ab-requests">{children}</div>}
   {tab==="reminders"&&<div className="ab-reminders">{reminders}</div>}
  </div>
  {details&&<div className="ab-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setDetails(null);}}>
   <div className="ab-dialog ab-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="ab-details-title">
    <header className="ab-detail-header">
     <div className="ab-detail-header-title"><span className="ab-detail-calendar-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M7 14h3M7 17h3"/><circle cx="18" cy="18" r="4" fill="#123566"/><path d="M18 16v2l1.4 1" stroke="#fff" strokeWidth="1.2"/></svg></span><span className="ab-detail-heading-divider" aria-hidden="true"/><h2 id="ab-details-title">Appointment Details</h2></div>
     <button type="button" onClick={()=>setDetails(null)} className="ab-detail-close-icon" aria-label="Close appointment details">×</button>
    </header>
    <div className="ab-detail-content">
     <section className="ab-detail-identity">
      <span className="ab-detail-person-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M4.5 21c0-4.4 3-7 7.5-7s7.5 2.6 7.5 7z"/></svg></span>
      <div className="ab-detail-person"><h3>{details.customer_name}</h3><p>{details.mobile}</p></div>
      <div className="ab-detail-reference"><span className="ab-detail-ref-icon" aria-hidden="true">▦</span><div><small>Booking Reference</small><strong>{details.booking_reference??"—"}</strong></div></div>
     </section>
     <dl className="ab-detail-rows">
      <div><dt><span className="ab-detail-row-icon blue" aria-hidden="true">▦</span><span>Date &amp; Time</span></dt><dd>{displayDate(at(details.appointment_at!).date)} · {timeLabel(at(details.appointment_at!).time)}</dd></div>
      <div><dt><span className="ab-detail-row-icon purple" aria-hidden="true">▰</span><span>Type</span></dt><dd>{kindOf(details)==="pickup"?"Pickup & drop":"Self-visit"}</dd></div>
      <div><dt><span className="ab-detail-row-icon mint" aria-hidden="true">＃</span><span>Booking Reference</span></dt><dd>{details.booking_reference??"—"}</dd></div>
      <div><dt><span className="ab-detail-row-icon green" aria-hidden="true">✓</span><span>Status</span></dt><dd><span className={"ab-detail-status ab-detail-status-"+details.status.replace(/[^a-z]/gi,"").toLowerCase()}>{details.status==="confirmed"?"✓ ":""}{details.status.replaceAll("_"," ")}</span></dd></div>
      {details.pickup_address&&<div><dt><span className="ab-detail-row-icon blue" aria-hidden="true">⌂</span><span>Pickup Address</span></dt><dd>{details.pickup_address}</dd></div>}
      {details.drop_address&&<div><dt><span className="ab-detail-row-icon purple" aria-hidden="true">♦</span><span>Drop Address</span></dt><dd>{details.drop_address}</dd></div>}
      {details.notes&&<div><dt><span className="ab-detail-row-icon neutral" aria-hidden="true">≡</span><span>Notes</span></dt><dd>{details.notes}</dd></div>}
     </dl>
    </div>
    <footer className="ab-detail-footer"><button className="ab-detail-close-button" type="button" onClick={()=>setDetails(null)}><span aria-hidden="true">×</span> Close</button></footer>
   </div>
  </div>}
  {bookingOpen&&<div className="ab-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!pending)setBookingOpen(false);}}>
   <div className="ab-dialog" role="dialog" aria-modal="true" aria-label="New appointment">
    <div className="ab-dialog-top"><div><h2>New appointment</h2><p>Any future date and time · no slot limits</p></div><button type="button" onClick={()=>setBookingOpen(false)} disabled={pending} aria-label="Close">×</button></div>
    {error&&<div className="ab-error" role="alert">{error}</div>}
    <form className="ab-form" action={save}>
     <input type="hidden" name="dealership_id" value={dealershipId}/>
     <div className="ab-segment"><button type="button" className={mode==="service"?"active":""} onClick={()=>setMode("service")}>Self-visit</button><button type="button" className={mode==="pickup"?"active":""} onClick={()=>setMode("pickup")}>Pickup & drop</button></div>
     <input type="hidden" name="kind" value={mode}/>
     <div className="ab-form-row"><label>Appointment date<input type="date" name="date" min={today} value={bookingDate} onChange={e=>setBookingDate(e.target.value)} required/></label>
      <label>Time (IST)<input type="time" name="time" value={bookingTime} onChange={e=>setBookingTime(e.target.value)} required/></label></div>
     <div className="ab-form-row"><label>Customer name<input name="customer_name" minLength={2} maxLength={150} placeholder="Customer full name" required/></label>
      <label>Mobile number<input name="mobile" inputMode="tel" placeholder="+919876543210" required/></label></div>
     {mode==="pickup"&&<><label>Pickup address<input name="pickup_address" value={pickup} onChange={e=>setPickup(e.target.value)} placeholder="Building / house, locality, city" minLength={5} maxLength={500} required/></label>
      <label className="ab-checkbox"><input type="checkbox" checked={sameReturn} onChange={e=>setSameReturn(e.target.checked)}/> Customer confirmed return to the same address</label>
      {sameReturn?<input type="hidden" name="drop_address" value={pickup}/>:<label>Drop address<input name="drop_address" placeholder="Full return address" minLength={5} maxLength={500} required/></label>}</>}
     <label>Notes (optional)<textarea name="notes" rows={2} maxLength={1800} placeholder="Service details or coordination notes"/></label>
     <label className="ab-checkbox ab-consent"><input type="checkbox" name="customer_approved" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Customer explicitly approved this date, time and the relevant pickup/drop details</label>
     <p className="ab-form-note">The CRM records the requested appointment time. Driver assignment and actual pickup arrangements require separate coordination.</p>
     <div className="ab-actions"><button type="button" className="ab-button" onClick={()=>setBookingOpen(false)} disabled={pending}>Cancel</button>
      <button type="submit" className="ab-button ab-primary" disabled={pending||!consent}>{pending?"Saving…":"Confirm booking"}</button></div>
    </form>
   </div></div>}
 </section>;
}
