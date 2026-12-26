"use client";
import {useEffect,useRef,useState,useTransition} from "react";
import {createPortal} from "react-dom";
import {Pagination} from "@/components/pagination";
import {usePortalRouter as useRouter} from "@/components/portal-data";
import {assignDriver,recordOperationalAction} from "./booking-operations-actions";

export type ReminderItem={id:string;dealership_id:string;status:string;due_at:string;actual_contact_at:string|null;delivery_mode:string;dispatch_status:string;provider_outcome:string|null;sarvam_campaign_id:string|null;crm_appointments:{id:string;customer_name:string;mobile:string;appointment_at:string;booking_reference:string|null;purpose:string;status:string}|null};
export type DriverItem={id:string;dealership_id:string;driver_name:string;driver_mobile:string;departure_at:string;notice_due_at:string;notice_status:string;notice_called_at:string|null;assignment_status:string;crm_appointments:{id:string;dealership_id:string;customer_name:string;mobile:string;appointment_at:string;booking_reference:string|null;pickup_address:string|null;vehicle_registration_number:string|null}|null};
export type PickupOption={id:string;dealership_id:string;customer_name:string;mobile:string;booking_reference:string|null;appointment_at:string;pickup_address:string|null;vehicle_registration_number?:string|null};
const DRIVER_PAGE_SIZE=10;
const fmt=(s:string)=>new Date(s).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:true});
function Badge({value}:{value:string}){return <span className={"bo-badge bo-"+value.replace(/[^a-z]/g,"")}>{value.replace(/_/g," ")}</span>}
function Actions({dealer,id,kind}:{dealer:string;id:string;kind:"reminder"|"driver"}){
 const [busy,start]=useTransition(),[message,setMessage]=useState("");
 function run(action:"called"|"cancelled"){start(async()=>{const f=new FormData();f.set("dealership_id",dealer);f.set("id",id);f.set("kind",kind);f.set("action",action);const r=await recordOperationalAction(f);setMessage(r.message);});}
 return <div className="bo-action-wrap"><button type="button" disabled={busy} onClick={()=>run("called")} className="bo-button bo-primary">{busy?"Saving...":"Mark called"}</button><button type="button" disabled={busy} className="bo-button" onClick={()=>run("cancelled")}>Cancel</button>{message&&<small role="status">{message}</small>}</div>;
}
function DriverStatusAction({dealer,id,mobile}:{dealer:string;id:string;mobile:string}){
 const [open,setOpen]=useState(false);
 const trigger=useRef<HTMLButtonElement>(null),closeButton=useRef<HTMLButtonElement>(null);
 const close=()=>{setOpen(false);trigger.current?.focus({preventScroll:true});};
 useEffect(()=>{
  if(!open)return;
  const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();close();}};
  window.addEventListener("keydown",onKey);
  closeButton.current?.focus({preventScroll:true});
  return()=>window.removeEventListener("keydown",onKey);
 },[open]);
 return <>
  <button ref={trigger} className="bo-button bo-status-trigger" type="button" aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>Update Status</button>
  {open&&typeof document!=="undefined"&&createPortal(
   <div className="bo-driver-status-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)close();}}>
    <div className="bo-status-popover bo-driver-status-dialog" role="dialog" aria-modal="true" aria-labelledby={"driver-status-title-"+id}>
     <div className="bo-status-popover-header"><strong id={"driver-status-title-"+id}>Update Status</strong><button ref={closeButton} type="button" aria-label="Close status options" onClick={close}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
     <a className="bo-button bo-status-call" href={"tel:"+mobile.replace(/[^+0-9]/g,"")}>Call Customer</a>
     <Actions dealer={dealer} id={id} kind="driver"/>
    </div>
   </div>,document.body)}
 </>;
}
function ReminderStatusAction({item,dealer}:{item:ReminderItem;dealer:string}){
 const [position,setPosition]=useState<{top:number;left:number}|null>(null);
 const trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
 const close=()=>{setPosition(null);trigger.current?.focus({preventScroll:true});};
 useEffect(()=>{
  if(!position)return;
  const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!panel.current?.contains(e.target)&&!trigger.current?.contains(e.target))setPosition(null);};
  const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){setPosition(null);trigger.current?.focus({preventScroll:true});}};
  const scroll=(e:Event)=>{if(e.target instanceof Node&&panel.current?.contains(e.target))return;setPosition(null);};
  const resize=()=>setPosition(null);
  document.addEventListener("pointerdown",outside);window.addEventListener("keydown",key);window.addEventListener("scroll",scroll,true);window.addEventListener("resize",resize);
  panel.current?.querySelector<HTMLButtonElement>("button")?.focus({preventScroll:true});
  return()=>{document.removeEventListener("pointerdown",outside);window.removeEventListener("keydown",key);window.removeEventListener("scroll",scroll,true);window.removeEventListener("resize",resize);};
 },[position]);
 const open=()=>{
  if(position){close();return;}
  const rect=(trigger.current?.closest("tr")??trigger.current)?.getBoundingClientRect();if(!rect)return;
  const width=Math.min(300,window.innerWidth-24),height=240,gap=6;
  setPosition({left:Math.max(12,Math.min(rect.left,window.innerWidth-width-12)),top:rect.bottom+gap+height<=window.innerHeight-12?rect.bottom+gap:Math.max(12,rect.top-height-gap)});
 };
 return <>
  <button ref={trigger} type="button" className="bo-button bo-status-trigger" aria-haspopup="dialog" aria-expanded={!!position} onClick={open}>Update Status</button>
  {position&&typeof document!=="undefined"&&createPortal(<div ref={panel} role="dialog" aria-label="Update reminder status" className="bo-status-popover bo-reminder-popover" style={{position:"fixed",top:position.top,left:position.left,zIndex:3000}}>
   <div className="bo-status-popover-header"><div className="bo-reminder-popup-title"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M8 13l3 3 5-6"/></svg><div><strong>Update Status</strong><small>Booking reminder · Ref {item.crm_appointments?.booking_reference??"—"}</small></div></div><button className="bo-reminder-close" type="button" aria-label="Close status options" onClick={close}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
   <div className="bo-reminder-current"><span>Reminder status</span><Badge value={item.status}/></div>
   <a className="bo-button bo-status-call" href={"tel:"+String(item.crm_appointments?.mobile??"").replace(/[^+0-9]/g,"")}><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 3c-4-2-6-4-8-8l3-2-2-5z"/></svg>Call customer</a>
   <Actions id={item.id} dealer={dealer} kind="reminder"/>
  </div>,document.body)}
 </>;
}
export function ReminderDashboard({items,dealer,reminderToolbarTarget}:{items:ReminderItem[];dealer:string;reminderToolbarTarget?:HTMLElement}){
 const [search,setSearch]=useState(""),[status,setStatus]=useState("all");
 const visible=items.filter(x=>(status==="all"||x.status===status)&&[x.crm_appointments?.customer_name,x.crm_appointments?.mobile,x.crm_appointments?.booking_reference].join(" ").toLowerCase().includes(search.toLowerCase()));
 const reminderToolbar=<div className="bo-filters"><label className="ab-search-field"><span aria-hidden="true">⌕</span><input type="search" aria-label="Search reminders" placeholder="Search customer, mobile or reference" value={search} onChange={e=>setSearch(e.target.value)}/></label><select aria-label="Filter reminder status" value={status} onChange={e=>setStatus(e.target.value)}>{["all","scheduled","due","missed","completed","cancelled"].map(v=><option key={v} value={v}>{v==="all"?"All statuses":v}</option>)}</select><a href="/driver-assignments" className="bo-button bo-reminder-driver-link">Driver Assignments</a></div>;
 return <div className="bo-wrap">
 {reminderToolbarTarget&&createPortal(reminderToolbar,reminderToolbarTarget)}
 <section className="bo-panel">{!reminderToolbarTarget&&<div className="bo-panelhead"><div><h2>Reminder queue</h2></div>{reminderToolbar}</div>}
 <div className="bo-scroll"><table className="bo-table bo-reminder-table"><thead><tr><th>Customer</th><th>Appointment</th><th>Service Details</th><th>Reminder due</th><th>Mode</th><th>Delivery</th><th>Status</th></tr></thead><tbody>{visible.map(x=><tr key={x.id} className={["scheduled","due","missed"].includes(x.status)?"bo-clickable-reminder-row":undefined} role={["scheduled","due","missed"].includes(x.status)?"button":undefined} tabIndex={["scheduled","due","missed"].includes(x.status)?0:undefined} aria-label={["scheduled","due","missed"].includes(x.status)?"Update reminder status for "+(x.crm_appointments?.customer_name??"customer"):undefined} onClick={e=>{if(e.target instanceof Element&&e.target.closest("button,a,input,select"))return;e.currentTarget.querySelector<HTMLButtonElement>(".bo-reminder-row-action .bo-status-trigger")?.click();}} onKeyDown={e=>{if(e.target!==e.currentTarget)return;if(e.key==="Enter"||e.key===" "){e.preventDefault();e.currentTarget.click();}}}><td><strong>{x.crm_appointments?.customer_name??"Unknown"}</strong><small>{x.crm_appointments?.mobile??"—"}</small></td><td>{fmt(x.crm_appointments?.appointment_at??x.due_at)}</td><td className="bo-reminder-service"><strong>{x.crm_appointments?.purpose??"Service"}</strong><small>Ref {x.crm_appointments?.booking_reference??"—"}</small></td><td>{fmt(x.due_at)}</td><td>{x.delivery_mode==="staff_call"?"Service team call":"Kajal AI reminder"}</td><td className="bo-reminder-delivery"><Badge value={x.dispatch_status}/>{x.provider_outcome&&<small>{x.provider_outcome}</small>}</td><td className="bo-reminder-status"><Badge value={x.status}/><span className="bo-reminder-row-action">{["cancelled","completed"].includes(x.status)?<Badge value={x.status}/>:["claimed","campaign_created","submitted"].includes(x.dispatch_status)?<span className="bo-reminder-processing">AI call processing</span>:["scheduled","due","missed"].includes(x.status)?<ReminderStatusAction item={x} dealer={dealer}/>:<Badge value={x.status}/>}</span></td></tr>)}{!visible.length&&<tr><td colSpan={7} className="bo-empty"><div className="ab-glossy-empty-state"><img src="/assets/artwork/Glossy%20Clipboard%20with%20Megaphone%20and%20Checkmark.png" alt="" decoding="async"/><strong>No booking reminders yet</strong><span>Confirmed future appointments create reminders automatically.</span></div></td></tr>}</tbody></table></div></section>
 </div>;
}
export function DriverDashboard({items,bookings,dealer,vehicleByAppointment,dealershipNames}:{items:DriverItem[];bookings:PickupOption[];dealer:string;vehicleByAppointment:Record<string,{vehicle_number:string;vehicle_model:string}>;dealershipNames:Record<string,string>;isGlobalView:boolean}){
 const router=useRouter();
 const [search,setSearch]=useState(""),[filterStatus,setFilterStatus]=useState("all"),[page,setPage]=useState(1);
 const [show,setShow]=useState(false),[selectedBooking,setSelectedBooking]=useState(""),[driverName,setDriverName]=useState(""),[driverMobile,setDriverMobile]=useState(""),[busy,start]=useTransition(),[message,setMessage]=useState("");
 const now=Date.now();
 const dateIST=(iso:string)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(iso));
 const today=dateIST(new Date(now).toISOString());
 const activeAssignments=new Map(items.filter(a=>a.assignment_status!=="cancelled"&&a.crm_appointments?.id).map(a=>[a.crm_appointments!.id,a]));
 const unassigned=bookings.filter(b=>!activeAssignments.has(b.id));
 const recentDrivers=Array.from(items.reduce((acc,a)=>{
  if(a.assignment_status==="cancelled"||!a.driver_mobile)return acc;
  const prev=acc.get(a.driver_mobile);
  acc.set(a.driver_mobile,{name:a.driver_name,mobile:a.driver_mobile,count:(prev?.count??0)+1});
  return acc;
 },new Map<string,{name:string;mobile:string;count:number}>()).values()).sort((a,b)=>b.count-a.count).slice(0,3);
 type QueueRow={id:string;dealershipId:string;customer:string;mobile:string;reference:string|null;pickupAt:string;address:string|null;assignment:DriverItem|null;booking:PickupOption|null};
 const waiting:QueueRow[]=unassigned.map(b=>({id:b.id,dealershipId:b.dealership_id,customer:b.customer_name,mobile:b.mobile,reference:b.booking_reference,pickupAt:b.appointment_at,address:b.pickup_address,assignment:null,booking:b}));
 const assigned:QueueRow[]=items.filter(a=>a.assignment_status!=="cancelled"&&a.crm_appointments).map(a=>({id:a.id,dealershipId:a.dealership_id,customer:a.crm_appointments!.customer_name,mobile:a.crm_appointments!.mobile,reference:a.crm_appointments!.booking_reference,pickupAt:a.crm_appointments!.appointment_at,address:a.crm_appointments!.pickup_address,assignment:a,booking:bookings.find(b=>b.id===a.crm_appointments?.id)??null}));
 const rows=[...waiting,...assigned]
  .filter(r=>[r.customer,r.mobile,r.reference,dealershipNames[r.dealershipId],r.address,r.assignment?.driver_name,r.assignment?.driver_mobile].join(" ").toLowerCase().includes(search.trim().toLowerCase()))
  .sort((a,b)=>new Date(a.pickupAt).getTime()-new Date(b.pickupAt).getTime());
 const filteredRows=rows.filter(r=>(filterStatus==="all"||filterStatus==="unassigned"&&!r.assignment||filterStatus==="assigned"&&!!r.assignment||filterStatus==="today"&&dateIST(r.pickupAt)===today));
 const pages=Math.max(1,Math.ceil(filteredRows.length/DRIVER_PAGE_SIZE));
 const currentPage=Math.min(page,pages);
 const pageStart=(currentPage-1)*DRIVER_PAGE_SIZE;
 const pageRows=filteredRows.slice(pageStart,pageStart+DRIVER_PAGE_SIZE);
 useEffect(()=>{setPage(1);},[search,filterStatus]);
 const selectableBookings=bookings.filter(b=>b.dealership_id===dealer);
 const open=(booking?:PickupOption)=>{setSelectedBooking(booking?.id??"");setDriverName("");setDriverMobile("");setMessage("");setShow(true);};
 const close=()=>{if(!busy){setShow(false);setMessage("");}};
 return <div className="bo-wrap bo-redesign">
 
 <section className="bo-redesign-panel" aria-label="Pickup assignment queue">
  <header className="bo-redesign-toolbar bo-driver-unified-toolbar"><div className="bo-redesign-title"><img src="/assets/robot-icons/contacts.png" alt="" aria-hidden="true"/><h1>Driver Assignments</h1></div><label className="bo-redesign-search"><span aria-hidden="true">⌕</span><input type="search" aria-label="Search pickups and assignments" placeholder="Search customer, driver or reference..." value={search} onChange={e=>setSearch(e.target.value)}/></label><select aria-label="Pickup status" value={filterStatus} onChange={e=>setFilterStatus(e.target.value)}><option value="all">All Status</option><option value="unassigned">Unassigned</option><option value="assigned">Assigned</option><option value="today">Today</option></select><div className="bo-header-actions"><a href="/booking-reminders" className="bo-button bo-redesign-outline">Booking Reminders</a><button className="bo-button bo-primary bo-redesign-primary" type="button" onClick={()=>open()}>＋ Assign Driver</button></div></header>
  <div className="bo-redesign-table-scroll"><table className="bo-redesign-table bo-pickup-expanded"><thead><tr><th>Customer Details</th><th>Reference No.</th><th>Dealership</th><th>Pickup Date &amp; Time (IST)</th><th>Pickup Address</th><th>Driver Details</th><th>Departure Time</th><th>Customer Call Status</th><th>Pickup Status</th></tr></thead><tbody>
  {pageRows.map(r=>{const minutes=Math.floor((new Date(r.pickupAt).getTime()-now)/60000),isPending=!r.assignment,priority=minutes<0?"Overdue":minutes<=120?"Urgent":dateIST(r.pickupAt)===today?"Today":"Upcoming",canAssign=isPending&&minutes>65;
   const callStatus=r.assignment? r.assignment.notice_status.replace(/_/g," "):"—";
   const canEditDealer=r.dealershipId===dealer;
   const pickupStatus=r.assignment?"Assigned":priority;
   return <tr key={(isPending?"pending-":"assigned-")+r.id} className="bo-clickable-driver-row" role="button" tabIndex={0} aria-label={(isPending?"Assign driver or review booking for ":"Update or review driver assignment for ")+r.customer} onClick={e=>{if(e.target instanceof Element&&e.target.closest("button,a"))return;if(isPending){if(canEditDealer&&canAssign&&r.booking)open(r.booking);else router.push("/appointments");}else if(canEditDealer&&["pending","due","missed"].includes(r.assignment!.notice_status)){e.currentTarget.querySelector<HTMLButtonElement>(".bo-status-trigger")?.click();}}} onKeyDown={e=>{if(e.target!==e.currentTarget)return;if(e.key==="Enter"||e.key===" "){e.preventDefault();e.currentTarget.click();}}}>
    <td><div className="bo-redesign-person"><span className="bo-redesign-avatar" aria-hidden="true">{r.customer.trim().slice(0,1).toUpperCase()||"?"}</span><div><strong>{r.customer}</strong><small>{r.mobile}</small></div></div></td>
    <td className="bo-pickup-reference">{r.reference??"—"}</td>
    <td className="bo-pickup-dealership">{dealershipNames[r.dealershipId]??"Unknown dealership"}</td>
    <td>{fmt(r.pickupAt)}</td>
    <td className="bo-redesign-address">{r.address||"—"}</td>
    <td>{r.assignment?<div className="bo-driver-detail"><strong>{r.assignment.driver_name}</strong><small>{r.assignment.driver_mobile||"—"}</small></div>:<span className="bo-row-done">Unassigned</span>}</td>
    <td>{r.assignment?fmt(r.assignment.departure_at):"—"}</td>
    <td><span className={"bo-pickup-call-status"+(["due","missed"].includes(r.assignment?.notice_status??"")?" is-due":"")+(r.assignment?.notice_status==="cancelled"?" is-cancelled":"")}>{callStatus}</span></td>
    <td><span className={"bo-redesign-pill "+(isPending?"pending":"assigned")}>{pickupStatus}</span>{!isPending&&canEditDealer&&["pending","due","missed"].includes(r.assignment!.notice_status)&&<span className="bo-driver-hidden-action"><DriverStatusAction dealer={dealer} id={r.assignment!.id} mobile={r.mobile}/></span>}</td>
   </tr>;})}
  {!filteredRows.length&&<tr className="bo-glossy-empty-row"><td colSpan={9} className="bo-empty bo-glossy-empty-cell"><div className="bo-glossy-empty-content"><img src="/assets/artwork/Glossy%20Clipboard%20with%20Megaphone%20and%20Checkmark.png" alt="" decoding="async"/><strong>No pickup bookings yet</strong><span>Bookings will appear here when available.</span></div></td></tr>}
  </tbody></table></div>
  <footer className="bo-driver-pagination"><span role="status">Showing {filteredRows.length?pageStart+1:0}–{Math.min(pageStart+DRIVER_PAGE_SIZE,filteredRows.length)} of {filteredRows.length} records</span><Pagination label="Driver assignment pages" page={currentPage} pages={pages} onChange={setPage}/></footer>
 </section>
  {show&&<div className="bo-drawer-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close();}}>
   <aside className="bo-assignment-drawer" role="dialog" aria-modal="true" aria-label="Assign driver">
    <div className="bo-drawer-heading"><div><span className="bo-eyebrow">Pickup coordination</span><h2>Assign a driver</h2></div><button type="button" className="bo-drawer-close" onClick={close} disabled={busy} aria-label="Close assignment form">×</button></div>
    {recentDrivers.length>0&&<div className="bo-driver-suggest"><strong>Previously used drivers</strong><div>{recentDrivers.map(d=><button type="button" className="bo-button" key={d.mobile} onClick={()=>{setDriverName(d.name);setDriverMobile(d.mobile);}}>{d.name}</button>)}</div></div>}
    <form className="bo-drawer-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);f.set("dealership_id",dealer);start(async()=>{const result=await assignDriver(f);setMessage(result.message);if(result.ok){setShow(false);setSelectedBooking("");router.refresh();}});}}>
     <label>Pickup booking<select name="appointment_id" required value={selectedBooking} onChange={e=>setSelectedBooking(e.target.value)}><option value="" disabled>Select a confirmed pickup</option>{selectableBookings.map(b=><option key={b.id} value={b.id}>{b.customer_name} · {b.booking_reference??"No ref"} · {fmt(b.appointment_at)}</option>)}</select></label>
     <div className="bo-drawer-grid"><label>Driver name<input name="driver_name" required minLength={2} maxLength={150} value={driverName} onChange={e=>setDriverName(e.target.value)}/></label><label>Driver mobile<input name="driver_mobile" type="tel" pattern="[+]?[0-9]{10,15}" required value={driverMobile} onChange={e=>setDriverMobile(e.target.value)}/></label></div>
     <div className="bo-drawer-grid"><label>Departure date (IST)<input name="date" type="date" required/></label><label>Departure time (IST)<input name="time" type="time" required/></label></div>
     <label>Instructions (optional)<input name="notes" maxLength={900} placeholder="Pickup instructions"/></label>
     
     {message&&<p role="status" className="bo-form-message">{message}</p>}
     <div className="bo-drawer-footer"><button type="button" className="bo-button" disabled={busy} onClick={close}>Cancel</button><button type="submit" className="bo-button bo-primary" disabled={busy}>{busy?"Saving...":"Save assignment"}</button></div>
    </form>
   </aside>
  </div>}
 </div>;
}
