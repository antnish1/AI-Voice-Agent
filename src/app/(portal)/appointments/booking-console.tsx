"use client";
import {cloneElement,isValidElement,useEffect,useMemo,useRef,useState,useTransition,type ReactNode} from "react";
import {customerOutcome} from "@/lib/campaign-call-outcome";
import {Pagination} from "@/components/pagination";
import {CampaignCallDetails,type CampaignCallRecord,type CustomerCallGroup} from "../campaigns/campaign-call-records";
import {usePortalRouter as useRouter} from "@/components/portal-data";
import {useSearchParams} from "next/navigation";
import {bookStaffAppointment,linkAppointmentVehicle} from "./booking-actions";
import "./appointments-calendar-reference.css";
import type {WorkflowRecord} from "../workflow-manager";

type Appointment=WorkflowRecord & {booking_reference?:string|null;booking_source?:string|null;booking_slot_id?:string|null};
type Kind="all"|"service"|"pickup";

function GlossyFilter({label,value,options,onChange}:{label:string;value:string;options:{value:string;label:string}[];onChange:(value:string)=>void}){
 const [open,setOpen]=useState(false);
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!open)return;
  const close=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};
  document.addEventListener("pointerdown",close);
  return()=>document.removeEventListener("pointerdown",close);
 },[open]);
 const selected=options.find(o=>o.value===value)?.label??options[0]?.label;
 return <div className="ab-glossy-filter" ref={root}>
  <button type="button" className="ab-glossy-filter-trigger" aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={()=>setOpen(v=>!v)} onKeyDown={e=>{if(e.key==="Escape")setOpen(false);if(e.key==="ArrowDown"){e.preventDefault();setOpen(true);}}}>{selected}<span aria-hidden="true">⌄</span></button>
  {open&&<div className="ab-glossy-filter-menu" role="listbox" aria-label={label} onKeyDown={e=>{if(e.key==="Escape"){setOpen(false);root.current?.querySelector("button")?.focus();}if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();const buttons=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));const index=buttons.indexOf(document.activeElement as HTMLButtonElement);buttons[(index+(e.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length]?.focus();}}}>
   {options.map(o=><button key={o.value} type="button" role="option" aria-selected={value===o.value} className="ab-glossy-filter-option" onClick={()=>{onChange(o.value);setOpen(false);}}>{o.label}</button>)}
  </div>}
 </div>;
}

function DateRangeFilter({start,end,onChange}:{start:string;end:string;onChange:(start:string,end:string)=>void}){
 const [open,setOpen]=useState(false);
 const [month,setMonth]=useState(()=>new Date().toISOString().slice(0,7));
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const close=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false);};document.addEventListener("pointerdown",close);return()=>document.removeEventListener("pointerdown",close);},[open]);
 const [year,number]=month.split("-").map(Number);
 const first=new Date(year,number-1,1);
 const offset=first.getDay();
 const total=new Date(year,number,0).getDate();
 const cells=Array.from({length:Math.ceil((offset+total)/7)*7},(_,i)=>{const day=i-offset+1;return day>0&&day<=total?month+"-"+pad(day):null;});
 const navigate=(delta:number)=>{const next=new Date(year,number-1+delta,1);setMonth(next.getFullYear()+"-"+pad(next.getMonth()+1));};
 const choose=(date:string)=>{if(!start||end||date<start){onChange(date,"");return;}onChange(start,date);setOpen(false);};
 const label=start&&end?start+" – "+end:start?start+" – Select end":"Date Range";
 return <div className="ab-range-picker" ref={root}>
  <button type="button" className="ab-glossy-filter-trigger" aria-label="Date Range" aria-haspopup="dialog" aria-expanded={open} onClick={()=>{if(!open&&start)setMonth(start.slice(0,7));setOpen(v=>!v);}}>{label}<span aria-hidden="true">⌄</span></button>
  {open&&<div className="ab-range-calendar" role="dialog" aria-label="Select appointment date range">
   <div className="ab-range-calendar-header"><button type="button" aria-label="Previous month" onClick={()=>navigate(-1)}>‹</button><strong>{first.toLocaleDateString("en-IN",{month:"long",year:"numeric"})}</strong><button type="button" aria-label="Next month" onClick={()=>navigate(1)}>›</button></div>
   <div className="ab-range-calendar-grid">{["Su","Mo","Tu","We","Th","Fr","Sa"].map(d=><span key={d} className="ab-range-weekday">{d}</span>)}{cells.map((date,i)=>date?<button key={date} type="button" aria-label={date} aria-pressed={date===start||date===end} className={[date===start||date===end?"ab-range-endpoint":"",start&&end&&date>start&&date<end?"ab-range-between":""].join(" ")} onClick={()=>choose(date)}>{Number(date.slice(-2))}</button>:<span key={"empty-"+i}/>)}</div>
   <div className="ab-range-calendar-footer"><span>{start?(end?start+" to "+end:"Select end date"):"Select start date"}</span><button type="button" onClick={()=>{onChange("","");setOpen(false);}}>Clear</button></div>
  </div>}
 </div>;
}

type AppointmentTableDetails={vehicle_number:string;vehicle_model:string;service_type:string;reminder_status:string;driver_status:string};
type VehicleChoice={registration_number:string;vehicle_model:string;service_type:string;customer_name:string};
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
const calendarMonths=["January","February","March","April","May","June","July","August","September","October","November","December"];
const APPOINTMENTS_PAGE_SIZE=10;
export function BookingConsole({dealershipId,canManage,records,appointmentTable,callSummaries,appointmentCampaignNumbers,vehicleOptions,children,reminders,dealershipNames,isGlobalView}:{
 dealershipId:string;dealershipName:string;dealershipNames:Record<string,string>;isGlobalView:boolean;canManage:boolean;records:Appointment[];appointmentTable:Record<string,AppointmentTableDetails>;callSummaries:Record<string,CampaignCallRecord[]>;appointmentCampaignNumbers:Record<string,string>;vehicleOptions:VehicleChoice[];children?:ReactNode;reminders?:ReactNode;
}){
 const router=useRouter();
 const searchParams=useSearchParams();
 const today=todayIST();
 const [day,setDay]=useState(()=>{const counts=new Map<string,number>();for(const r of records){if(!r.appointment_at)continue;const d=at(r.appointment_at).date;counts.set(d,(counts.get(d)??0)+1);}return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0]??today;});
 const [month,setMonth]=useState(()=>day.slice(0,7));
 const [calendarPicker,setCalendarPicker]=useState<"month"|"year"|null>(null);
 const calendarPickerRef=useRef<HTMLDivElement>(null);
 const calendarMenuRef=useRef<HTMLDivElement>(null);
 const calendarYear=Number(month.slice(0,4));
 const calendarMonth=Number(month.slice(5,7));
 const yearOptions=useMemo(()=>Array.from({length:61},(_,i)=>Number(today.slice(0,4))-30+i),[today]);
 const selectCalendarPeriod=(year:number,monthNumber:number)=>{
  const targetMonth=year+"-"+pad(monthNumber);
  const maxDay=new Date(year,monthNumber,0,12).getDate();
  setMonth(targetMonth);
  const counts=new Map<string,number>();for(const r of records){if(!r.appointment_at)continue;const d=at(r.appointment_at).date;if(d.startsWith(targetMonth))counts.set(d,(counts.get(d)??0)+1);}setDay([...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0]??(targetMonth===today.slice(0,7)?today:targetMonth+"-01"));
  setCalendarPicker(null);
 };
 useEffect(()=>{
  if(!calendarPicker)return;
  const closeOutside=(event:PointerEvent)=>{
   if(event.target instanceof Node&&!calendarPickerRef.current?.contains(event.target))setCalendarPicker(null);
  };
  const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==="Escape")setCalendarPicker(null);};
  document.addEventListener("pointerdown",closeOutside);
  document.addEventListener("keydown",closeOnEscape);
  const menu=calendarMenuRef.current;
  const selected=menu?.querySelector<HTMLElement>('[aria-selected="true"]');
  if(menu&&selected)menu.scrollTop=selected.offsetTop-menu.offsetTop-menu.clientHeight/2+selected.offsetHeight/2;
  return()=>{document.removeEventListener("pointerdown",closeOutside);document.removeEventListener("keydown",closeOnEscape);};
 },[calendarPicker]);
 const [tab,setTab]=useState<"calendar"|"all"|"requests"|"reminders">("calendar");
 const [requestToolbarTarget,setRequestToolbarTarget]=useState<HTMLDivElement|null>(null);
 const [reminderToolbarTarget,setReminderToolbarTarget]=useState<HTMLDivElement|null>(null);
 const [kind,setKind]=useState<Kind>("all");
 const [dateStart,setDateStart]=useState("");
 const [dateEnd,setDateEnd]=useState("");
 const [search,setSearch]=useState("");
 const [page,setPage]=useState(1);
 const tableScroll=useRef<HTMLDivElement>(null);
 const [pageSize,setPageSize]=useState(APPOINTMENTS_PAGE_SIZE);
 useEffect(()=>{
  if(tab!=="all"||!tableScroll.current)return;
  const area=tableScroll.current;
  const measure=()=>{
   const header=area.querySelector("thead")?.getBoundingClientRect().height??40;
   const bodyRows=Array.from(area.querySelectorAll("tbody tr"));
   const rowHeight=Math.max(48,...bodyRows.map(row=>row.getBoundingClientRect().height));
   const capacity=Math.max(1,Math.min(APPOINTMENTS_PAGE_SIZE,Math.floor((area.clientHeight-header-20)/rowHeight)));
   setPageSize(previous=>previous===capacity?previous:capacity);
  };
  const observer=new ResizeObserver(measure);
  observer.observe(area);
  measure();
  return()=>observer.disconnect();
 },[tab]);
 const [bookingOpen,setBookingOpen]=useState(false);
 const [details,setDetails]=useState<Appointment|null>(null);
 const [callDetails,setCallDetails]=useState<CustomerCallGroup|null>(null);
 const showRowDetails=(r:Appointment)=>{const calls=callSummaries[r.id]??[];if(!calls.length){setDetails(r);return;}const ordered=[...calls].sort((a,b)=>(a.reportingDate??"").localeCompare(b.reportingDate??""));const latest=ordered[ordered.length-1];setCallDetails({key:r.id,phone:latest.phone,calls:ordered,latest,meaningful:[...ordered].reverse().find(c=>c.summary)||latest,booked:true,outcome:customerOutcome(ordered)});};
 const [vehicleSelection,setVehicleSelection]=useState("");
 const [vehicleConfirmation,setVehicleConfirmation]=useState(false);
 const [vehicleError,setVehicleError]=useState("");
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
  if(tab==="all"&&dateStart&&at(r.appointment_at!).date<dateStart)return false;
  if(tab==="all"&&dateEnd&&at(r.appointment_at!).date>dateEnd)return false;
  const q=search.trim().toLowerCase();
  return !q||[r.customer_name,r.mobile,r.booking_reference,r.purpose,r.notes,dealershipNames[r.dealership_id],appointmentTable[r.id]?.vehicle_number,appointmentTable[r.id]?.vehicle_model,appointmentTable[r.id]?.service_type].some(s=>String(s??"").toLowerCase().includes(q));
 }),[real,kind,tab,dateStart,dateEnd,search,appointmentTable,dealershipNames]);
 const pages=Math.max(1,Math.ceil(matched.length/pageSize));
 const currentPage=Math.min(page,pages);
 const pageStart=(currentPage-1)*pageSize;
 const pageRows=matched.slice(pageStart,pageStart+pageSize);
 const changePage=(next:number)=>{setPage(next);};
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
 const simultaneous=groups.filter(([,rows])=>rows.length>1).length;
 const showBooking=(date=day,time="09:00")=>{
  const target=date<today?today:date;
  setBookingDate(target);setBookingTime(time);
  setMode("service");setPickup("");setSameReturn(false);setConsent(false);
  setError("");setBookingOpen(true);
 };
 useEffect(()=>{
  const requested=searchParams.get("bookingDate");
  if(!requested||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(requested))return;
  const parsed=new Date(requested+"T12:00:00+05:30");
  if(!Number.isFinite(parsed.getTime())||parsed.toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})!==requested)return;
  setDay(requested);setMonth(requested.slice(0,7));setTab("calendar");
  if(canManage)showBooking(requested);
 },[searchParams,canManage]);
 const save=(form:FormData)=>{
  setError("");
  start(async()=>{
   const result=await bookStaffAppointment(form);
   if(result.error){setError(result.error);return;}
   setBookingOpen(false);setNotice("Appointment booked · "+(result.reference??""));
   router.refresh();
  });
 };
 return <section className="ab" data-appointment-view={tab} aria-label="Appointments workspace">
  <div className="ab-heading ab-illustrated-heading">
   <div className="ab-heading-identity"><img className="ab-heading-robot" src="/assets/robot-icons/calendar.png" alt="" aria-hidden="true"/><div><h1>Appointments</h1><span className="ab-title-accent" aria-hidden="true"/></div></div>
   <div className="ab-heading-actions">
    {canManage&&<button type="button" className="ab-button ab-primary" onClick={()=>showBooking()}>+ New booking</button>}</div>
  </div>
  {notice&&<div className="ab-notice" role="status">{notice}<button type="button" onClick={()=>setNotice("")}>Dismiss</button></div>}
  <div className="ab-panel ab-illustrated-panel">
   <div className="ab-tabs ab-redesigned-tabs ab-four-view-tabs">
    <div role="tablist" aria-label="Appointment views">
     <button type="button" role="tab" aria-selected={tab==="calendar"} className={tab==="calendar"?"active":""} onClick={()=>{setTab("calendar");}}>Calendar</button>
     <button type="button" role="tab" aria-selected={tab==="all"} className={tab==="all"?"active":""} onClick={()=>{setTab("all");}}>All Appointments</button>
     <button type="button" role="tab" aria-selected={tab==="requests"} className={tab==="requests"?"active":""} onClick={()=>{setTab("requests");}}>Requests</button>
     <button type="button" role="tab" aria-selected={tab==="reminders"} className={tab==="reminders"?"active":""} onClick={()=>{setTab("reminders");}}>Booking Reminders</button>
    </div>
   {tab==="requests"&&<div className="ab-request-toolbar-slot" ref={setRequestToolbarTarget}/>}
   {tab==="reminders"&&<div className="ab-reminder-toolbar-slot" ref={setReminderToolbarTarget}/>}
   {tab!=="requests"&&tab!=="reminders"&&<div className="ab-filters ab-redesigned-filters">
    <label className="ab-search-field"><span aria-hidden="true">⌕</span><input type="search" value={search} onChange={e=>{setSearch(e.target.value);changePage(1);}} placeholder="Search customer, mobile or reference" aria-label="Search appointments"/></label>
    <GlossyFilter label="Booking type" value={kind} options={[{value:"all",label:"All types"},{value:"service",label:"Self-visit"},{value:"pickup",label:"Pickup & drop"}]} onChange={v=>{setKind(v as Kind);changePage(1);}}/>
    {tab==="all"&&<DateRangeFilter start={dateStart} end={dateEnd} onChange={(from,to)=>{setDateStart(from);setDateEnd(to);changePage(1);}}/>}
   </div>}
   </div>
   {tab==="calendar"&&<div className="ab-calendar-layout">
    <aside className="ab-month">
     <div className="ab-month-top">
      <div className="ab-calendar-title">
       <span className="ab-calendar-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6M17 2v6M3 10h18"/><circle cx="8" cy="14" r=".9" fill="currentColor"/><circle cx="13" cy="14" r=".9" fill="currentColor"/><circle cx="8" cy="18" r=".9" fill="currentColor"/><circle cx="13" cy="18" r=".9" fill="currentColor"/></svg></span>
       <div className="ab-calendar-period-pickers" ref={calendarPickerRef}>
        <div className="ab-calendar-picker">
         <button type="button" className="ab-calendar-period-trigger" aria-label="Choose calendar month" aria-haspopup="listbox" aria-expanded={calendarPicker==="month"} onClick={()=>setCalendarPicker(p=>p==="month"?null:"month")}>{calendarMonths[calendarMonth-1]}</button>
         {calendarPicker==="month"&&<div className="ab-calendar-picker-menu" role="listbox" aria-label="Choose month" ref={calendarMenuRef}>{calendarMonths.map((name,index)=><button key={name} type="button" role="option" aria-selected={calendarMonth===index+1} onClick={()=>selectCalendarPeriod(calendarYear,index+1)}>{name}</button>)}</div>}
        </div>
        <div className="ab-calendar-picker">
         <button type="button" className="ab-calendar-period-trigger" aria-label="Choose calendar year" aria-haspopup="listbox" aria-expanded={calendarPicker==="year"} onClick={()=>setCalendarPicker(p=>p==="year"?null:"year")}>{calendarYear}</button>
         {calendarPicker==="year"&&<div className="ab-calendar-picker-menu ab-calendar-year-menu" role="listbox" aria-label="Choose year" ref={calendarMenuRef}>{yearOptions.map(y=><button key={y} type="button" role="option" aria-selected={calendarYear===y} onClick={()=>selectCalendarPeriod(y,calendarMonth)}>{y}</button>)}</div>}
        </div>
       </div>
      </div>
      <div className="ab-calendar-nav">
       <button type="button" onClick={()=>{setMonth(today.slice(0,7));setDay(today);setCalendarPicker(null);}}>Today</button>
      </div>
     </div>
     <div className="ab-month-grid">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(w=><span className="ab-weekday" key={w}>{w}</span>)}
      {days.map((d,i)=>d?<button key={d} type="button" className={"ab-date"+(d===day?" selected":"")+(d===today?" today":"")} aria-pressed={d===day} aria-label={displayDate(d)+", "+(byDay.get(d)?.length??0)+" bookings"} onClick={()=>setDay(d)}>
       <span className="ab-date-number">{Number(d.slice(-2))}</span>
       {byDay.has(d)&&<i className={(byDay.get(d)?.length??0)>=3?"ab-count-many":"ab-count-few"} title={(byDay.get(d)?.length??0)+" bookings"}>{byDay.get(d)?.length}</i>}
      </button>:<span className="ab-date-empty" key={"gap"+i}/>)}
     </div>
     <div className="ab-calendar-legend" aria-label="Calendar legend">
      <span><i className="ab-legend-dot ab-legend-one"/>1 Booking</span>
      <span><i className="ab-legend-dot ab-legend-many"/>3+ Bookings</span>
      <span><i className="ab-legend-dot ab-legend-selected"/>Selected Date</span>
      <span className="ab-legend-note"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></svg>Numbers indicate actual appointments</span>
     </div>
    </aside>
    <div className="ab-day-panel">
     <div className="ab-day-heading"><div><h2>{displayDate(day)}</h2><p>{dayRecords.length} appointment{dayRecords.length===1?"":"s"} · {simultaneous} shared time{simultaneous===1?"":"s"}</p></div>
      {canManage&&<button type="button" className="ab-button ab-primary" onClick={()=>showBooking(day)}>+ Book this date</button>}</div>
     {groups.length?<div className="ab-time-groups">{groups.map(([time,rows])=><section className="ab-time-group ab-time-slot-card" key={time}>
      <header className="ab-slot-heading">
       <div className="ab-slot-time"><span className="ab-slot-clock" aria-hidden="true"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg></span><strong>{timeLabel(time)}</strong><span className="ab-slot-count">{rows.length} appointment{rows.length===1?"":"s"}</span></div>
       {canManage&&day>=today&&<button type="button" className="ab-slot-add" onClick={()=>showBooking(day,time)}>+ Add another</button>}
      </header>
      <div className="ab-customer-list">{rows.map(r=><button type="button" key={r.id} className="ab-customer-row ab-slot-customer" onClick={()=>setDetails(r)} aria-label={"View appointment for "+r.customer_name+" at "+timeLabel(time)}>
       <span className={"ab-avatar ab-slot-avatar "+(kindOf(r)==="pickup"?"ab-pickup":"")} aria-hidden="true">{r.customer_name?.trim().slice(0,1).toUpperCase()||"?"}</span>
       <span className="ab-customer-info"><strong>{r.customer_name}</strong>{isGlobalView&&<small>{dealershipNames[r.dealership_id]??"Unknown dealership"}</small>}</span><span className="ab-slot-meta"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 16.7v3a2 2 0 0 1-2.2 2 19.7 19.7 0 0 1-8.6-3.1 19.3 19.3 0 0 1-5.9-5.9A19.7 19.7 0 0 1 2.2 4 2 2 0 0 1 4.2 2h3a2 2 0 0 1 2 1.7l.5 3a2 2 0 0 1-.6 2L7.8 10a16 16 0 0 0 6.2 6.2l1.3-1.3a2 2 0 0 1 2-.6l3 .5a2 2 0 0 1 1.7 1.9Z"/></svg><span>{r.mobile}</span><span aria-hidden="true" className="ab-slot-meta-divider">│</span><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{kindOf(r)==="pickup"?<><path d="M5 17h14l2-6-2-5H5l-2 5 2 6Z"/><path d="M3 11h18M7 6l2-3h6l2 3"/><circle cx="7" cy="17" r="1.5"/><circle cx="17" cy="17" r="1.5"/></>:<><circle cx="12" cy="7" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></>}</svg><span>{kindOf(r)==="pickup"?"Pickup & drop":"Self-visit"}</span></span>
       <span className="ab-reference">{r.booking_reference?"#"+r.booking_reference:"No reference"}</span>
       <span className={"ab-status ab-"+r.status}>{r.status==="confirmed"&&<svg viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#079447"/><path d="m5.5 10 3 3 6-6" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}{r.status.replaceAll("_"," ")}</span><span className="ab-arrow" aria-hidden="true">›</span>
      </button>)}</div>
     </section>)}</div>:<div className="ab-empty"><div>📅</div><h3>No appointments for this date</h3><p>Customer bookings will appear here, even when several share the same time.</p>
      {canManage&&day>=today&&<button type="button" className="ab-button ab-primary" onClick={()=>showBooking(day)}>+ Create booking</button>}</div>}
    </div>
   </div>}
   {tab==="all"&&<><div className="ab-table-wrap ab-paginated-table" ref={tableScroll}>{matched.length?<table className="ab-table ab-appointments-expanded"><thead><tr><th>Customer</th><th>Mobile Number</th><th className="ab-reference-column">Ref. No.</th><th className="ab-campaign-column">Campaign No.</th>{isGlobalView&&<th className="ab-dealership-heading">Dealership</th>}<th className="ab-date-column">Appointment Date &amp; Time (IST)</th><th className="ab-type-column">Appointment Type</th><th className="ab-reminder-column">Reminder Status</th><th className="ab-driver-column">Driver Status</th></tr></thead>
    <tbody>{pageRows.map(r=>{const detail=appointmentTable[r.id];return <tr key={r.id} className="ab-clickable-appointment-row" role="button" tabIndex={0} aria-label={"View appointment details for "+r.customer_name} onClick={e=>{if(e.target instanceof Element&&e.target.closest("button,a,input,select,textarea")!==null)return;showRowDetails(r);}} onKeyDown={e=>{if(e.target!==e.currentTarget)return;if(e.key==="Enter"||e.key===" "){e.preventDefault();showRowDetails(r);}}}><td><div className="ab-table-customer"><span className="ab-table-avatar" aria-hidden="true">{r.customer_name?.trim().charAt(0).toUpperCase()||"?"}</span><div><button type="button" className="ab-customer-details-trigger" aria-label={"View appointment details for "+r.customer_name} onClick={()=>showRowDetails(r)}>{r.customer_name}</button></div></div></td><td className="ab-mobile-column">{r.mobile||"—"}</td><td className="ab-reference-column">{r.booking_reference?.trim()||"—"}</td><td className="ab-campaign-column" title={appointmentCampaignNumbers[r.id]??""}>{appointmentCampaignNumbers[r.id]??"—"}</td>
     {isGlobalView&&<td className="ab-dealership-column">{dealershipNames[r.dealership_id]??"Unknown dealership"}</td>}
     <td className="ab-date-column">{displayDate(at(r.appointment_at!).date)} · {timeLabel(at(r.appointment_at!).time)}</td>
     <td className="ab-type-column"><span className={"ab-appointment-type-badge "+(kindOf(r)==="pickup"?"ab-type-pickup":"ab-type-self")}>{kindOf(r)==="pickup"?"Pickup & drop":"Self-visit"}</span></td>
     <td className="ab-reminder-column"><span className="ab-operation-state">{detail?.reminder_status??"—"}</span></td>
     <td className="ab-driver-column"><span className="ab-operation-state">{detail?.driver_status??"—"}</span></td>

     </tr>;})}</tbody></table>:<div className="ab-empty ab-glossy-empty-state"><img src="/assets/artwork/Glossy%20Clipboard%20with%20Megaphone%20and%20Checkmark.png" alt="" decoding="async"/><strong>No appointments yet</strong><span>Appointments will appear here when available.</span></div>}</div><footer className="ab-pagination-footer"><span role="status">Showing {matched.length?pageStart+1:0}–{Math.min(pageStart+pageSize,matched.length)} of {matched.length} records</span><Pagination label="Appointment pages" page={currentPage} pages={pages} onChange={changePage}/></footer></>}
   {tab==="requests"&&<div className="ab-requests">{requestToolbarTarget&&isValidElement<{appointmentToolbarTarget?:HTMLElement}>(children)?cloneElement(children,{appointmentToolbarTarget:requestToolbarTarget}):children}</div>}
   {tab==="reminders"&&<div className="ab-reminders">{reminderToolbarTarget&&isValidElement<{reminderToolbarTarget?:HTMLElement}>(reminders)?cloneElement(reminders,{reminderToolbarTarget}):reminders}</div>}
  </div>
  {callDetails&&<CampaignCallDetails group={callDetails} onClose={()=>setCallDetails(null)}/>}
  {details&&<div className="ab-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setDetails(null);}}>
   <div className="ab-dialog ab-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="ab-details-title">
    <header className="ab-detail-header">
     <div className="ab-detail-header-title"><span className="ab-detail-calendar-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M7 14h3M7 17h3"/><circle cx="18" cy="18" r="4" fill="#123566"/><path d="M18 16v2l1.4 1" stroke="#fff" strokeWidth="1.2"/></svg></span><span className="ab-detail-heading-divider" aria-hidden="true"/><h2 id="ab-details-title">Appointment Details</h2></div>
     <button type="button" onClick={()=>setDetails(null)} className="ab-detail-close-icon" aria-label="Close appointment details"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </header>
    <div className="ab-detail-content">
     <section className="ab-detail-identity">
      <span className="ab-detail-person-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M4.5 21c0-4.4 3-7 7.5-7s7.5 2.6 7.5 7z"/></svg></span>
      <div className="ab-detail-person"><h3>{details.customer_name}</h3><p>{details.mobile}</p>{isGlobalView&&<p>{dealershipNames[details.dealership_id]??"Unknown dealership"}</p>}</div>
      <div className="ab-detail-reference"><span className="ab-detail-ref-icon" aria-hidden="true">▦</span><div><small>Booking Reference</small><strong>{details.booking_reference??"—"}</strong></div></div>
     </section>
     <dl className="ab-detail-rows">
      <div><dt><span className="ab-detail-row-icon blue" aria-hidden="true">▦</span><span>Date &amp; Time</span></dt><dd>{displayDate(at(details.appointment_at!).date)} · {timeLabel(at(details.appointment_at!).time)}</dd></div>
      <div><dt><span className="ab-detail-row-icon purple" aria-hidden="true">▰</span><span>Type</span></dt><dd>{kindOf(details)==="pickup"?"Pickup & drop":"Self-visit"}</dd></div>
      <div><dt><span className="ab-detail-row-icon green" aria-hidden="true">✓</span><span>Status</span></dt><dd><span className={"ab-detail-status ab-detail-status-"+details.status.replace(/[^a-z]/gi,"").toLowerCase()}>{details.status==="confirmed"?"✓ ":""}{details.status.replaceAll("_"," ")}</span></dd></div>
      <div><dt><span className="ab-detail-row-icon blue" aria-hidden="true">▰</span><span>Vehicle Details</span></dt><dd>{appointmentTable[details.id]?.vehicle_number??"—"} · {appointmentTable[details.id]?.vehicle_model??"—"}</dd></div>
      <div><dt><span className="ab-detail-row-icon mint" aria-hidden="true">✓</span><span>Service Type</span></dt><dd>{appointmentTable[details.id]?.service_type??"—"}</dd></div>
      {details.pickup_address&&<div><dt><span className="ab-detail-row-icon blue" aria-hidden="true">⌂</span><span>Pickup Address</span></dt><dd>{details.pickup_address}</dd></div>}
      {details.drop_address&&<div><dt><span className="ab-detail-row-icon purple" aria-hidden="true">♦</span><span>Drop Address</span></dt><dd>{details.drop_address}</dd></div>}
      {details.notes&&<div className="ab-detail-notes"><dt><span className="ab-detail-row-icon neutral" aria-hidden="true">≡</span><span>Notes</span></dt><dd>{details.notes}</dd></div>}
     </dl>
     {canManage&&(!isGlobalView||details.dealership_id===dealershipId)&&<form className="ab-vehicle-link-form" onSubmit={e=>{
      e.preventDefault();
      setVehicleError("");
      const form=new FormData(e.currentTarget);
      form.set("dealership_id",dealershipId);
      form.set("appointment_id",details.id);
      start(async()=>{
       const result=await linkAppointmentVehicle(form);
       if(result.error)setVehicleError(result.error);
       else {setDetails(null);setVehicleSelection("");setVehicleConfirmation(false);router.refresh();}
      });
     }}>
      <label htmlFor="ab-link-vehicle">Link verified vehicle to this appointment</label>
      <select id="ab-link-vehicle" name="vehicle_registration_number" required value={vehicleSelection} onChange={e=>{setVehicleSelection(e.target.value);setVehicleConfirmation(false);}}>
       <option value="">Select dealership vehicle</option>
       {vehicleOptions.map(v=><option value={v.registration_number} key={v.registration_number}>{v.registration_number} · {v.vehicle_model} · {v.service_type} · {v.customer_name}</option>)}
      </select>
      <label className="ab-vehicle-link-confirmation"><input type="checkbox" name="vehicle_verified" required checked={vehicleConfirmation} onChange={e=>setVehicleConfirmation(e.target.checked)}/> I verified the customer's vehicle registration.</label>
      {vehicleError&&<span role="alert" className="ab-vehicle-link-error">{vehicleError}</span>}
      <button type="submit" disabled={pending||!vehicleSelection||!vehicleConfirmation}>{pending?"Saving…":"Link Vehicle"}</button>
     </form>}

    </div>
    <footer className="ab-detail-footer"><button className="ab-detail-close-button" type="button" onClick={()=>setDetails(null)}><span aria-hidden="true">×</span> Close</button></footer>
   </div>
  </div>}
  {bookingOpen&&<div className="ab-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!pending)setBookingOpen(false);}}>
   <div className="ab-dialog ab-new-appointment-dialog" role="dialog" aria-modal="true" aria-label="New appointment">
    <div className="ab-dialog-top"><div className="ab-new-dialog-heading"><span className="ab-new-heading-art" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6M17 2v6M3 10h18M12 14h6M15 11v6"/></svg></span><span className="ab-new-heading-divider" aria-hidden="true"/><h2>New Appointment</h2></div><button type="button" onClick={()=>setBookingOpen(false)} disabled={pending} aria-label="Close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    {error&&<div className="ab-error" role="alert">{error}</div>}
    <form className="ab-form" action={save}>
     <input type="hidden" name="dealership_id" value={dealershipId}/>
     <div className="ab-segment"><button type="button" className={mode==="service"?"active":""} aria-pressed={mode==="service"} onClick={()=>setMode("service")}><span aria-hidden="true">♟</span> Self-visit</button><button type="button" className={mode==="pickup"?"active":""} aria-pressed={mode==="pickup"} onClick={()=>setMode("pickup")}><span aria-hidden="true">▰</span> Pickup &amp; drop</button></div>
     <input type="hidden" name="kind" value={mode}/>
     <div className="ab-form-row"><label>Appointment date<input type="date" name="date" min={today} value={bookingDate} onChange={e=>setBookingDate(e.target.value)} required/></label>
      <label>Time (IST)<input type="time" name="time" value={bookingTime} onChange={e=>setBookingTime(e.target.value)} required/></label></div>
     <div className="ab-form-row"><label>Customer name<input name="customer_name" minLength={2} maxLength={150} placeholder="Customer full name" required/></label>
      <label>Mobile number<input name="mobile" inputMode="tel" placeholder="+919876543210" required/></label></div>
     {mode==="pickup"&&<><label className="ab-pickup-address">Pickup address<input name="pickup_address" value={pickup} onChange={e=>setPickup(e.target.value)} placeholder="Building / house, locality, city" minLength={5} maxLength={500} required/></label>
      {sameReturn?<input type="hidden" name="drop_address" value={pickup}/>:<label className="ab-drop-address">Drop address<input name="drop_address" placeholder="Full return address" minLength={5} maxLength={500} required/></label>}
      <label className="ab-checkbox ab-same-return"><input type="checkbox" checked={sameReturn} onChange={e=>setSameReturn(e.target.checked)}/> Customer confirmed return to the same address</label></>}
     <label>Notes (optional)<textarea name="notes" rows={2} maxLength={1800} placeholder="Service details or coordination notes"/></label>
     <label className="ab-checkbox ab-consent"><input type="checkbox" name="customer_approved" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Customer explicitly approved this date, time and the relevant pickup/drop details</label>
     
     <div className="ab-actions"><button type="button" className="ab-button" onClick={()=>setBookingOpen(false)} disabled={pending}>Cancel</button>
      <button type="submit" className="ab-button ab-primary" disabled={pending||!consent}>{pending?"Saving…":"Confirm booking"}</button></div>
    </form>
   </div></div>}
 </section>;
}
