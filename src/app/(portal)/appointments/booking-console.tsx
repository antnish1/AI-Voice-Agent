"use client";

import {useEffect,useMemo,useState,useTransition,type ReactNode} from "react";
import {useRouter} from "next/navigation";
import {bookStaffAppointment,createBookingSlot,saveBookingSchedule,blockBookingDay,unblockBookingDay} from "./booking-actions";
import type {WorkflowRecord} from "../workflow-manager";

type Slot={id:string;slot_at:string;kind:string;capacity:number;enabled:boolean;booked:number;slot_source:string};
type Schedule={dealership_id:string;kind:"service"|"pickup";weekdays:number[];start_time:string;end_time:string;slot_minutes:number;capacity:number;enabled:boolean};
type Blackout={id:string;day:string;kind:"all"|"service"|"pickup";reason:string};
type Appointment=WorkflowRecord & {booking_reference?:string|null;booking_source?:string|null;booking_slot_id?:string|null};
type Tab="bookings"|"availability"|"requests";
type Modal="booking"|"slot"|"details"|"schedule"|"block"|null;
type Kind="service"|"pickup";
type Result={ok?:boolean;error?:string;reference?:string};
const zone="Asia/Kolkata";
const formatter=new Intl.DateTimeFormat("en-GB",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const monthNames=["January","February","March","April","May","June","July","August","September","October","November","December"];
const weekdays=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const longDays=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const shortTime=(v:string)=>v.slice(0,5);
const prettyDays=(days:number[])=>days.length===7?"Every day":days.join(",") === "1,2,3,4,5,6"?"Mon–Sat":days.map(d=>weekdays[d]).join(", ");
function parts(value:Date|string){
 const p=formatter.formatToParts(new Date(value));
 const field=(type:string)=>p.find(x=>x.type===type)?.value??"";
 return {date:field("year")+"-"+field("month")+"-"+field("day"),time:field("hour")+":"+field("minute")};
}
function humanDate(date:string){
 return new Date(date+"T12:00:00").toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short",year:"numeric"});
}
function humanSlot(value:string){
 const p=parts(value);
 return humanDate(p.date)+" · "+new Date(value).toLocaleTimeString("en-IN",{timeZone:zone,hour:"2-digit",minute:"2-digit"});
}
function addMonths(month:string,delta:number){
 const [year,index]=month.split("-").map(Number);
 const d=new Date(year,index-1+delta,1,12);
 return String(d.getFullYear())+"-"+String(d.getMonth()+1).padStart(2,"0");
}
function Icon({name,size=18}:{name:"plus"|"calendar"|"clock"|"check"|"refresh"|"search"|"arrow"|"close"|"copy"|"car"|"truck"|"list"|"chevron-left"|"chevron-right";size?:number}){
 const strokes:Record<typeof name,ReactNode>={
  plus:<path d="M12 5v14M5 12h14"/>,
  calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/></>,
  clock:<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  check:<path d="m5 12 4 4L19 6"/>,
  refresh:<><path d="M20 11a8 8 0 0 0-14-5L3 9"/><path d="M3 4v5h5M4 13a8 8 0 0 0 14 5l3-3M21 20v-5h-5"/></>,
  search:<><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></>,
  arrow:<path d="M5 12h14m-6-6 6 6-6 6"/>,
  close:<path d="M5 5l14 14M19 5 5 19"/>,
  copy:<><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></>,
  car:<><path d="M5 12 7 7h10l2 5M4 12h16v7H4z"/><circle cx="7.5" cy="17" r="1"/><circle cx="16.5" cy="17" r="1"/></>,
  truck:<><rect x="3" y="7" width="12" height="11" rx="1"/><path d="M15 10h3l3 4v4h-6"/><circle cx="7" cy="18" r="1.8"/><circle cx="18" cy="18" r="1.8"/></>,
  list:<><path d="M9 6h12M9 12h12M9 18h12"/><circle cx="5" cy="6" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="5" cy="18" r="1"/></>,
  "chevron-left":<path d="m15 6-6 6 6 6"/>,
  "chevron-right":<path d="m9 6 6 6-6 6"/>
 };
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{strokes[name]}</svg>;
}
function Status({value}:{value:string}){
 const status=value.toLowerCase();
 return <span className={"aw-status aw-status-"+status}>{status.replaceAll("_"," ")}</span>;
}

export function BookingConsole({dealershipId,dealershipName,canManage,records,slots,rules,blackouts,children}:{
 dealershipId:string;dealershipName:string;canManage:boolean;records:Appointment[];slots:Slot[];rules:Schedule[];blackouts:Blackout[];children?:ReactNode;
}){
 const router=useRouter();
 const [tab,setTab]=useState<Tab>("bookings");
 const [modal,setModal]=useState<Modal>(null);
 const [working,start]=useTransition();
 const [error,setError]=useState("");
 const [toast,setToast]=useState("");
 const [search,setSearch]=useState("");
 const [statusFilter,setStatusFilter]=useState("all");
 const [typeFilter,setTypeFilter]=useState<"all"|Kind>("all");
 const today=parts(new Date()).date;
 const [chosenDate,setChosenDate]=useState(today);
 const [month,setMonth]=useState(today.slice(0,7));
 const [slotKind,setSlotKind]=useState<Kind>("service");
 const [bookingKind,setBookingKind]=useState<Kind>("service");
 const [slotId,setSlotId]=useState("");
 const [pickupAddress,setPickupAddress]=useState("");
 const [sameReturn,setSameReturn]=useState(false);
 const [approved,setApproved]=useState(false);
 const [selected,setSelected]=useState<Appointment|null>(null);
 const [scheduleKind,setScheduleKind]=useState<Kind>("service");
 const [scheduleEnabled,setScheduleEnabled]=useState(false);
 const [selectedWeekdays,setSelectedWeekdays]=useState<number[]>([1,2,3,4,5,6]);
 const [blockKind,setBlockKind]=useState<"all"|Kind>("all");
 const editedRule=rules.find(r=>r.kind===scheduleKind);
 const selectedBlackouts=blackouts.filter(b=>b.day===chosenDate);

 const upcoming=useMemo(()=>slots.filter(s=>s.enabled&&s.booked<s.capacity&&new Date(s.slot_at).getTime()>Date.now()).sort((a,b)=>a.slot_at.localeCompare(b.slot_at)),[slots]);
 const forKind=useMemo(()=>upcoming.filter(s=>s.kind===bookingKind),[upcoming,bookingKind]);
 const activeId=forKind.some(s=>s.id===slotId)?slotId:(forKind[0]?.id??"");
 const activeSlot=forKind.find(s=>s.id===activeId);
 const selectedSlotDate=activeSlot?parts(activeSlot.slot_at):null;
 const scheduled=records.filter(r=>r.status==="confirmed"&&new Date(r.appointment_at??"").getTime()>=Date.now());
 const pending=records.filter(r=>["pending","requested"].includes(r.status));
 const todayBookings=records.filter(r=>parts(r.appointment_at??r.created_at).date===today&&r.status==="confirmed");
 const remaining=upcoming.reduce((sum,s)=>sum+s.capacity-s.booked,0);
 const displayed=useMemo(()=>records.filter(r=>{
  if(statusFilter!=="all"&&r.status!==statusFilter)return false;
  const q=search.trim().toLowerCase();
  return !q||[r.customer_name,r.mobile,r.purpose,r.booking_reference,r.notes].some(x=>(x??"").toLowerCase().includes(q));
 }),[records,search,statusFilter]);
 const slotsForDay=slots.filter(s=>parts(s.slot_at).date===chosenDate&&(typeFilter==="all"||s.kind===typeFilter)).sort((a,b)=>a.slot_at.localeCompare(b.slot_at));
 const monthDays=useMemo(()=>{
  const [year,monthNumber]=month.split("-").map(Number);
  const first=new Date(year,monthNumber-1,1,12);
  const count=new Date(year,monthNumber,0).getDate();
  const prefix=Array.from({length:first.getDay()},()=>null as string|null);
  return [...prefix,...Array.from({length:count},(_,i)=>month+"-"+String(i+1).padStart(2,"0"))];
 },[month]);
 const slotDays=useMemo(()=>new Set(slots.filter(s=>s.enabled).map(s=>parts(s.slot_at).date)),[slots]);

 useEffect(()=>{
  if(!modal)return;
  const previous=document.body.style.overflow;
  document.body.style.overflow="hidden";
  const esc=(event:KeyboardEvent)=>{if(event.key==="Escape"&&!working)setModal(null);};
  window.addEventListener("keydown",esc);
  return ()=>{document.body.style.overflow=previous;window.removeEventListener("keydown",esc);};
 },[modal,working]);

 function openSchedule(kind:Kind){
  const rule=rules.find(r=>r.kind===kind);
  setScheduleKind(kind);
  setScheduleEnabled(rule?.enabled??false);
  setSelectedWeekdays(rule?.weekdays??(kind==="pickup"?[0,1,2,3,4,5,6]:[1,2,3,4,5,6]));
  showModal("schedule");
 }
 function reopen(id:string){
  setError("");
  start(async()=>{
   const data=new FormData();
   data.set("dealership_id",dealershipId);
   data.set("id",id);
   const result=await unblockBookingDay(data);
   if(result.error){setToast("Could not reopen date: "+result.error);return;}
   setToast("Date reopened");
   router.refresh();
  });
 }
 function showModal(mode:Modal){
  setError("");setApproved(false);setPickupAddress("");setSameReturn(false);
  if(mode==="booking"&&!slotId)setSlotId(upcoming[0]?.id??"");
  setModal(mode);
 }
 function openSlotBooking(slot:Slot){
  setBookingKind(slot.kind as Kind);setSlotId(slot.id);setError("");setApproved(false);setPickupAddress("");setSameReturn(false);setModal("booking");
 }
 function submit(form:FormData,action:"booking"|"slot"|"schedule"|"block"){
  setError("");
  start(async()=>{
   const result:Result=action==="booking"?await bookStaffAppointment(form):action==="slot"?await createBookingSlot(form):action==="schedule"?await saveBookingSchedule(form):await blockBookingDay(form);
   if(result.error){setError(result.error);return;}
   setModal(null);
   setToast(action==="booking"?"Booking confirmed · "+(result.reference??""):action==="schedule"?"Automatic schedule updated":action==="block"?"Date blocked":"Slot saved");
   router.refresh();
  });
 }
 function copy(value:string){void navigator.clipboard.writeText(value).then(()=>setToast("Reference copied")).catch(()=>setToast("Could not copy reference"));}
 function selectDay(day:string){setChosenDate(day);setMonth(day.slice(0,7));}
 const changingTab=(next:Tab)=>{setTab(next);setError("");};
 const modalTitle=modal==="slot"?"Add availability":modal==="booking"?"New booking":modal==="schedule"?(scheduleKind==="pickup"?"Pickup schedule":"Service schedule"):modal==="block"?"Block booking date":"Appointment details";

 return <section className="aw" aria-label="Appointments workspace">
  <header className="aw-header">
   <div><div className="aw-eyebrow"><span className="aw-dot"/> {dealershipName} <span className="aw-separator">/</span> IST</div><h1>Appointments</h1><p>Bookings and workshop availability</p></div>
   <div className="aw-header-actions">
    <button type="button" className="aw-button aw-button-quiet" onClick={()=>router.refresh()} title="Refresh appointments"><Icon name="refresh"/> <span>Refresh</span></button>
    {canManage&&<><button type="button" className="aw-button aw-button-outline" onClick={()=>{setTab("availability");openSchedule("service");}}><Icon name="calendar"/> Auto schedule</button><button type="button" className="aw-button aw-button-quiet" onClick={()=>showModal("slot")}><Icon name="plus"/> Add slot</button><button type="button" className="aw-button aw-button-primary" onClick={()=>showModal("booking")}><Icon name="plus"/> New booking</button></>}
   </div>
  </header>
  <div className="aw-stats" aria-label="Appointment summary">
   <div className="aw-stat"><span className="aw-stat-label">Today</span><strong>{todayBookings.length}</strong><span className="aw-stat-foot">Confirmed appointments</span><span className="aw-stat-icon"><Icon name="calendar"/></span></div>
   <div className="aw-stat"><span className="aw-stat-label">Upcoming</span><strong>{scheduled.length}</strong><span className="aw-stat-foot">Confirmed bookings</span><span className="aw-stat-icon"><Icon name="check"/></span></div>
   <div className="aw-stat"><span className="aw-stat-label">Pending</span><strong>{pending.length}</strong><span className="aw-stat-foot">Requests to review</span><span className="aw-stat-icon"><Icon name="clock"/></span></div>
   <div className="aw-stat"><span className="aw-stat-label">Free places</span><strong>{remaining}</strong><span className="aw-stat-foot">Across {upcoming.length} open slots</span><span className="aw-stat-icon"><Icon name="car"/></span></div>
  </div>

  {toast&&<div className="aw-toast" role="status"><Icon name="check"/><span>{toast}</span><button type="button" aria-label="Dismiss notification" onClick={()=>setToast("")}><Icon name="close" size={16}/></button></div>}
  <div className="aw-panel">
   <div className="aw-panel-bar">
    <div className="aw-tabs" role="tablist" aria-label="Appointment views">
     {([["bookings","Bookings"],["availability","Availability"],["requests","AI requests"]] as const).map(([key,label])=><button key={key} type="button" role="tab" aria-selected={tab===key} className={tab===key?"aw-tab aw-tab-active":"aw-tab"} onClick={()=>changingTab(key)}>{label}</button>)}
    </div>
    <div className="aw-panel-side">{tab==="availability"?<span>{humanDate(chosenDate)}</span>:tab==="bookings"?<span>{displayed.length} appointment{displayed.length===1?"":"s"}</span>:null}</div>
   </div>

   {tab==="bookings"&&<>
    <div className="aw-toolbar">
     <label className="aw-search"><Icon name="search"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name, mobile or reference" aria-label="Search appointments"/></label>
     <select className="aw-filter" aria-label="Filter bookings by status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option><option value="confirmed">Confirmed</option><option value="requested">Requested</option><option value="pending">Pending</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select>
    </div>
    {displayed.length?<div className="aw-table-scroll"><table className="aw-table"><thead><tr><th>Customer</th><th>Date &amp; time</th><th>Service</th><th>Reference</th><th>Status</th><th className="aw-right">Action</th></tr></thead><tbody>
      {displayed.map(r=><tr key={r.id}>
       <td><span className="aw-customer">{r.customer_name}</span><span className="aw-secondary">{r.mobile}</span></td>
       <td><span className="aw-row-main">{humanSlot(r.appointment_at??r.created_at)}</span></td>
       <td><span className="aw-type"><Icon name={r.purpose?.toLowerCase().includes("pickup")?"truck":"car"} size={15}/>{r.purpose?.toLowerCase().includes("pickup")?"Pickup & drop":"Service visit"}</span></td>
       <td>{r.booking_reference?<button className="aw-copy" type="button" onClick={()=>copy(r.booking_reference!)} title="Copy booking reference">{r.booking_reference}<Icon name="copy" size={14}/></button>:<span className="aw-muted">—</span>}</td>
       <td><Status value={r.status}/></td>
       <td className="aw-right"><button type="button" className="aw-link-button" onClick={()=>{setSelected(r);showModal("details");}}>View <Icon name="arrow" size={15}/></button></td>
      </tr>)}
     </tbody></table></div>:<div className="aw-empty"><span className="aw-empty-icon"><Icon name="calendar" size={26}/></span><strong>{records.length?"No matching appointments":"No appointments yet"}</strong><p>{records.length?"Try another search or filter.":"Set your weekly schedule once, then book from the generated slots."}</p>{!records.length&&canManage&&<button type="button" className="aw-button aw-button-outline" onClick={()=>{setTab("availability");openSchedule("service");}}><Icon name="calendar"/> Set up auto schedule</button>}</div>}
   </>}

   {tab==="availability"&&<div className="aw-schedule-strip">
    {(["service","pickup"] as Kind[]).map(kind=>{
     const rule=rules.find(x=>x.kind===kind);
     return <div className="aw-schedule-card" key={kind}>
      <span className="aw-schedule-icon"><Icon name={kind==="pickup"?"truck":"car"}/></span>
      <div className="aw-schedule-info"><div><strong>{kind==="pickup"?"Pickup & drop":"Service visits"}</strong><span className={rule?.enabled?"aw-auto-on":"aw-auto-off"}>{rule?.enabled?"Auto on":"Auto off"}</span></div>
       <p>{rule?.enabled?prettyDays(rule.weekdays)+" · "+shortTime(rule.start_time)+"–"+shortTime(rule.end_time)+" · "+rule.slot_minutes+" min · "+rule.capacity+" /slot":"Set working days and hours once"}</p></div>
      {canManage&&<button className="aw-schedule-edit" type="button" onClick={()=>openSchedule(kind)}>{rule?"Edit":"Set up"} <Icon name="arrow" size={14}/></button>}
     </div>;
    })}
   </div>}
   {tab==="availability"&&<div className="aw-availability">
    <div className="aw-calendar">
     <div className="aw-calendar-header"><strong>{monthNames[Number(month.slice(5,7))-1]} {month.slice(0,4)}</strong><div className="aw-calendar-nav"><button type="button" onClick={()=>setMonth(addMonths(month,-1))} aria-label="Previous month"><Icon name="chevron-left"/></button><button type="button" onClick={()=>{setMonth(today.slice(0,7));setChosenDate(today);}}>Today</button><button type="button" onClick={()=>setMonth(addMonths(month,1))} aria-label="Next month"><Icon name="chevron-right"/></button></div></div>
     <div className="aw-calendar-grid">{weekdays.map(x=><span key={x} className="aw-weekday">{x}</span>)}{monthDays.map((day,i)=>day?<button type="button" key={day} className={"aw-day"+(day===chosenDate?" aw-day-active":"")+(day===today?" aw-day-today":"")} onClick={()=>selectDay(day)} aria-pressed={day===chosenDate}><span>{Number(day.slice(-2))}</span>{slotDays.has(day)&&<span className="aw-day-dot"/>}</button>:<span key={"pad"+i} className="aw-day-pad"/>)}</div>
     <div className="aw-calendar-legend"><span className="aw-legend-dot"/> Availability set</div>
    </div>
    <div className="aw-day-panel">
     <div className="aw-day-header"><div><h2>{humanDate(chosenDate)}</h2><p>{slotsForDay.length} slot{slotsForDay.length===1?"":"s"}</p></div>{canManage&&<div className="aw-day-actions"><button className="aw-button aw-button-quiet aw-button-small" type="button" onClick={()=>showModal("block")}>Block date</button><button className="aw-button aw-button-outline aw-button-small" type="button" onClick={()=>showModal("slot")}><Icon name="plus"/> Add slot</button></div>}</div>
     {selectedBlackouts.length>0&&<div className="aw-blocked-days">{selectedBlackouts.map(b=><span key={b.id} className="aw-blocked-tag">Closed · {b.kind==="all"?"All bookings":b.kind==="pickup"?"Pickup":"Service"}{canManage&&<button type="button" onClick={()=>reopen(b.id)} disabled={working}>Reopen</button>}</span>)}</div>}
     <div className="aw-kind-filters" role="group" aria-label="Filter slot types">{([["all","All"],["service","Self-visit"],["pickup","Pickup"]] as const).map(([type,label])=><button key={type} type="button" className={typeFilter===type?"aw-kind-active":""} aria-pressed={typeFilter===type} onClick={()=>setTypeFilter(type)}>{label}</button>)}</div>
     <div className="aw-slots">
      {slotsForDay.length?slotsForDay.map(s=>{const free=Math.max(0,s.capacity-s.booked);const open=s.enabled&&free>0&&new Date(s.slot_at).getTime()>Date.now();return <div className="aw-slot" key={s.id}>
       <div className="aw-slot-icon"><Icon name={s.kind==="pickup"?"truck":"car"} size={20}/></div>
       <div className="aw-slot-detail"><strong>{new Date(s.slot_at).toLocaleTimeString("en-IN",{timeZone:zone,hour:"2-digit",minute:"2-digit"})}</strong><span>{s.kind==="pickup"?"Pickup & drop":"Self-visit"} · {s.slot_source==="auto"?"Automatic":"Manual"}</span><div className="aw-capacity"><span className="aw-capacity-track"><i style={{width:(Math.min(100,100*s.booked/s.capacity))+"%"}}/></span><small>{s.booked}/{s.capacity} booked</small></div></div>
       <div className="aw-slot-action">{open?<><span className="aw-slot-free">{free} free</span>{canManage&&<button type="button" className="aw-button aw-button-primary aw-button-small" onClick={()=>openSlotBooking(s)}>Book</button>}</>:<span className="aw-slot-full">{!s.enabled?"Disabled":free===0?"Full":"Past"}</span>}</div>
      </div>}):<div className="aw-day-empty"><Icon name="clock" size={27}/><strong>No slots on this date</strong><p>Choose another date or set up automatic availability.</p>{canManage&&<button type="button" className="aw-button aw-button-outline aw-button-small" onClick={()=>showModal("slot")}><Icon name="plus"/> Add slot</button>}</div>}
     </div>
    </div>
   </div>}

   {tab==="requests"&&<div className="aw-requests">{children}</div>}
  </div>

  {modal&&<div className="aw-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!working)setModal(null);}}>
   <div className="aw-dialog" role="dialog" aria-modal="true" aria-label={modalTitle}>
    <div className="aw-dialog-header"><div><span className="aw-dialog-kicker">{modal==="booking"?"RESERVE SLOT":modal==="slot"?"WORKSHOP AVAILABILITY":modal==="schedule"?"RECURRING AVAILABILITY":modal==="block"?"CLOSE AVAILABILITY":"BOOKING RECORD"}</span><h2>{modalTitle}</h2></div><button className="aw-icon-button" type="button" aria-label="Close" onClick={()=>setModal(null)} disabled={working}><Icon name="close"/></button></div>
    {error&&<div className="aw-error" role="alert">{error}</div>}
    {modal==="schedule"&&<form className="aw-form" action={fd=>submit(fd,"schedule")} key={scheduleKind}>
     <input type="hidden" name="dealership_id" value={dealershipId}/>
     <input type="hidden" name="kind" value={scheduleKind}/>
     <div className="aw-autonote"><Icon name="calendar" size={18}/> Automatically maintains a rolling <strong>30-day calendar</strong>.</div>
     <div className="aw-days-heading">Working days</div>
     <div className="aw-day-picks">
      {longDays.map((day,index)=><label key={day} className={selectedWeekdays.includes(index)?"aw-day-picked":""}>
       <input type="checkbox" name="weekday" value={index} checked={selectedWeekdays.includes(index)}
        onChange={e=>setSelectedWeekdays(old=>e.target.checked?[...old,index].sort((a,b)=>a-b):old.filter(d=>d!==index))}/>
       {weekdays[index]}
      </label>)}
     </div>
     <div className="aw-form-row"><label>From (IST)<input name="start_time" type="time" defaultValue={shortTime(editedRule?.start_time??(scheduleKind==="pickup"?"08:00":"09:00"))} required/></label><label>To (IST)<input name="end_time" type="time" defaultValue={shortTime(editedRule?.end_time??"18:00")} required/></label></div>
     <div className="aw-form-row"><label>Slot duration<select name="slot_minutes" defaultValue={editedRule?.slot_minutes??60}>{[15,30,45,60,90,120].map(n=><option key={n} value={n}>{n} minutes</option>)}</select></label><label>Capacity per slot<input type="number" name="capacity" defaultValue={editedRule?.capacity??1} min={1} max={20} required/></label></div>
     <label className="aw-consent aw-checkline"><input type="checkbox" name="enabled" checked={scheduleEnabled} onChange={e=>setScheduleEnabled(e.target.checked)}/><span>Enable automatic slots for {scheduleKind==="pickup"?"pickup & drop":"service visits"}</span></label>
     <footer className="aw-dialog-footer"><button type="button" className="aw-button aw-button-quiet" onClick={()=>setModal(null)}>Cancel</button><button className="aw-button aw-button-primary" type="submit" disabled={working||selectedWeekdays.length===0}>{working?"Saving…":"Save schedule"}</button></footer>
    </form>}
    {modal==="block"&&<form className="aw-form" action={fd=>submit(fd,"block")}>
     <input type="hidden" name="dealership_id" value={dealershipId}/>
     <label>Date<input type="date" name="day" defaultValue={chosenDate} required/></label>
     <label>Apply to<select name="kind" value={blockKind} onChange={e=>setBlockKind(e.target.value as "all"|Kind)}><option value="all">All bookings</option><option value="service">Service visits</option><option value="pickup">Pickup & drop</option></select></label>
     <label>Reason <span className="aw-optional">Optional</span><input name="reason" maxLength={150} placeholder="Holiday / fully staffed elsewhere"/></label>
     <footer className="aw-dialog-footer"><button type="button" className="aw-button aw-button-quiet" onClick={()=>setModal(null)}>Cancel</button><button className="aw-button aw-button-primary" type="submit" disabled={working}>{working?"Blocking…":"Block date"}</button></footer>
    </form>}
    {modal==="slot"&&<form className="aw-form" action={fd=>submit(fd,"slot")}>
     <input type="hidden" name="dealership_id" value={dealershipId}/>
     <div className="aw-form-row"><label>Date<input type="date" name="date" min={today} defaultValue={chosenDate<today?today:chosenDate} required/></label><label>Time (IST)<input type="time" name="time" defaultValue="08:00" required/></label></div>
     <div className="aw-form-row"><label>Slot type<select name="kind" value={slotKind} onChange={e=>setSlotKind(e.target.value as Kind)}><option value="service">Self-visit</option><option value="pickup">Pickup & drop</option></select></label><label>Capacity<input type="number" name="capacity" defaultValue={1} min={1} max={20} required/></label></div>
     <footer className="aw-dialog-footer"><button type="button" className="aw-button aw-button-quiet" onClick={()=>setModal(null)}>Cancel</button><button className="aw-button aw-button-primary" disabled={working} type="submit">{working?"Saving…":"Save slot"}</button></footer>
    </form>}
    {modal==="booking"&&<form className="aw-form" action={fd=>submit(fd,"booking")}>
     <input type="hidden" name="dealership_id" value={dealershipId}/>
     <input type="hidden" name="kind" value={bookingKind}/>
     <input type="hidden" name="date" value={selectedSlotDate?.date??""}/>
     <input type="hidden" name="time" value={selectedSlotDate?.time??""}/>
     <div className="aw-segment aw-segment-full" role="group" aria-label="Booking type"><button type="button" className={bookingKind==="service"?"active":""} onClick={()=>{setBookingKind("service");setSlotId("");}}><Icon name="car"/> Self-visit</button><button type="button" className={bookingKind==="pickup"?"active":""} onClick={()=>{setBookingKind("pickup");setSlotId("");}}><Icon name="truck"/> Pickup & drop</button></div>
     {forKind.length?<><label>Available slot (IST)<select value={activeId} onChange={e=>setSlotId(e.target.value)} aria-label="Select an available appointment slot" required>{forKind.map(s=><option key={s.id} value={s.id}>{humanSlot(s.slot_at)} · {s.capacity-s.booked} free</option>)}</select></label><div className="aw-form-row"><label>Customer name<input name="customer_name" placeholder="Full name" minLength={2} maxLength={150} required autoFocus/></label><label>Mobile number<input name="mobile" inputMode="tel" placeholder="+919876543210" required/></label></div>
      {bookingKind==="pickup"&&<><label>Pickup address<input name="pickup_address" value={pickupAddress} onChange={e=>setPickupAddress(e.target.value)} placeholder="Complete collection address" minLength={5} maxLength={500} required/></label><label className="aw-checkline"><input type="checkbox" checked={sameReturn} onChange={e=>setSameReturn(e.target.checked)}/> Customer confirmed same return address</label>{sameReturn?<input type="hidden" name="drop_address" value={pickupAddress}/>:<label>Drop address<input name="drop_address" placeholder="Complete return address" minLength={5} maxLength={500} required/></label>}</>}
      <label>Notes <span className="aw-optional">Optional</span><textarea name="notes" rows={2} maxLength={1800} placeholder="Service details"/></label>
      <label className="aw-checkline aw-consent"><input type="checkbox" name="customer_approved" checked={approved} onChange={e=>setApproved(e.target.checked)}/> Customer approved this date and time</label>
      <footer className="aw-dialog-footer"><button type="button" className="aw-button aw-button-quiet" onClick={()=>setModal(null)}>Cancel</button><button type="submit" className="aw-button aw-button-primary" disabled={working||!approved||!activeSlot}>{working?"Confirming…":"Confirm booking"}</button></footer>
     </>:<div className="aw-dialog-empty"><Icon name="calendar" size={25}/><strong>No {bookingKind==="pickup"?"pickup":"self-visit"} slots available</strong><p>Enable automatic availability or add a manual slot.</p><button className="aw-button aw-button-outline" type="button" onClick={()=>{setTab("availability");openSchedule(bookingKind);}}><Icon name="calendar"/> Set up schedule</button></div>}
    </form>}
    {modal==="details"&&selected&&<div className="aw-record-details"><div className="aw-detail-top"><div><strong>{selected.customer_name}</strong><span>{selected.mobile}</span></div><Status value={selected.status}/></div><dl><div><dt>Date &amp; time</dt><dd>{humanSlot(selected.appointment_at??selected.created_at)}</dd></div><div><dt>Type</dt><dd>{selected.purpose?.toLowerCase().includes("pickup")?"Pickup & drop":"Service visit"}</dd></div><div><dt>Reference</dt><dd>{selected.booking_reference?<button type="button" className="aw-copy" onClick={()=>copy(selected.booking_reference!)}>{selected.booking_reference}<Icon name="copy" size={15}/></button>:"—"}</dd></div>{selected.pickup_address&&<div><dt>Pickup address</dt><dd>{selected.pickup_address}</dd></div>}{selected.drop_address&&<div><dt>Drop address</dt><dd>{selected.drop_address}</dd></div>}{selected.notes&&<div><dt>Notes</dt><dd>{selected.notes}</dd></div>}</dl><footer className="aw-dialog-footer"><button className="aw-button aw-button-primary" type="button" onClick={()=>setModal(null)}>Close</button></footer></div>}
   </div>
  </div>}
 </section>;
}
