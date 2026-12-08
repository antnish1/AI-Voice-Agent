"use client";
import {useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import {assignDriver,recordOperationalAction} from "./booking-operations-actions";

export type ReminderItem={id:string;dealership_id:string;status:string;due_at:string;actual_contact_at:string|null;delivery_mode:string;dispatch_status:string;provider_outcome:string|null;sarvam_campaign_id:string|null;crm_appointments:{id:string;customer_name:string;mobile:string;appointment_at:string;booking_reference:string|null;purpose:string;status:string}|null};
export type DriverItem={id:string;dealership_id:string;driver_name:string;driver_mobile:string;departure_at:string;notice_due_at:string;notice_status:string;notice_called_at:string|null;assignment_status:string;crm_appointments:{id:string;customer_name:string;mobile:string;appointment_at:string;booking_reference:string|null;pickup_address:string|null}|null};
export type PickupOption={id:string;customer_name:string;mobile:string;booking_reference:string|null;appointment_at:string;pickup_address:string|null};
const fmt=(s:string)=>new Date(s).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:true});
function Badge({value}:{value:string}){return <span className={"bo-badge bo-"+value.replace(/[^a-z]/g,"")}>{value.replace(/_/g," ")}</span>}
function Card({label,value,desc}:{label:string;value:number;desc:string}){return <div className="bo-stat"><span>{label}</span><strong>{value}</strong><small>{desc}</small></div>}
function Actions({dealer,id,kind}:{dealer:string;id:string;kind:"reminder"|"driver"}){
 const [busy,start]=useTransition(),[message,setMessage]=useState("");
 function run(action:"called"|"cancelled"){start(async()=>{const f=new FormData();f.set("dealership_id",dealer);f.set("id",id);f.set("kind",kind);f.set("action",action);const r=await recordOperationalAction(f);setMessage(r.message);});}
 return <div className="bo-action-wrap"><button type="button" disabled={busy} onClick={()=>run("called")} className="bo-button bo-primary">{busy?"Saving...":"Mark called"}</button><button type="button" disabled={busy} className="bo-button" onClick={()=>run("cancelled")}>Cancel</button>{message&&<small role="status">{message}</small>}</div>;
}
export function ReminderDashboard({items,dealer}:{items:ReminderItem[];dealer:string}){
 const [search,setSearch]=useState(""),[status,setStatus]=useState("all");
 const visible=items.filter(x=>(status==="all"||x.status===status)&&[x.crm_appointments?.customer_name,x.crm_appointments?.mobile,x.crm_appointments?.booking_reference].join(" ").toLowerCase().includes(search.toLowerCase()));
 return <div className="bo-wrap">
 <header className="bo-header"><div><span className="bo-eyebrow">Appointment follow-up</span><h2>Booking Reminders</h2><p>Scheduled customer calls, delivery outcomes and exceptions in one queue.</p></div><a href="/driver-assignments" className="bo-button">Driver Assignments →</a></header>
 <section className="bo-stats"><Card label="Total reminders" value={items.length} desc="Confirmed bookings"/><Card label="Scheduled" value={items.filter(x=>x.status==="scheduled").length} desc="Awaiting reminder time"/><Card label="Needs a call" value={items.filter(x=>["due","missed"].includes(x.status)).length} desc="Service-team action"/><Card label="Completed" value={items.filter(x=>x.status==="completed").length} desc="Customer contacted"/></section>
 <section className="bo-panel"><div className="bo-panelhead"><div><h2>Reminder queue</h2><p>Default reminder: 10:00 AM IST one day before appointment. Recent bookings are queued promptly.</p></div><div className="bo-filters"><input aria-label="Search reminders" placeholder="Search customer, mobile or reference" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filter reminder status" value={status} onChange={e=>setStatus(e.target.value)}>{["all","scheduled","due","missed","completed","cancelled"].map(v=><option key={v} value={v}>{v==="all"?"All statuses":v}</option>)}</select></div></div>
 <div className="bo-scroll"><table className="bo-table"><thead><tr><th>Customer</th><th>Appointment</th><th>Reminder due</th><th>Mode</th><th>Delivery</th><th>Status</th><th>Action</th></tr></thead><tbody>{visible.map(x=><tr key={x.id}><td><strong>{x.crm_appointments?.customer_name??"Unknown"}</strong><small>{x.crm_appointments?.mobile??"—"}</small></td><td>{fmt(x.crm_appointments?.appointment_at??x.due_at)}<small>Ref {x.crm_appointments?.booking_reference??"—"} · {x.crm_appointments?.purpose??"Service"}</small></td><td>{fmt(x.due_at)}</td><td>{x.delivery_mode==="staff_call"?"Service team call":"Kajal AI reminder"}</td><td><Badge value={x.dispatch_status}/>{x.provider_outcome&&<small>{x.provider_outcome}</small>}</td><td><Badge value={x.status}/></td><td>{["claimed","campaign_created","submitted"].includes(x.dispatch_status)?"AI call processing":["scheduled","due","missed"].includes(x.status)?<div className="bo-action-wrap"><a className="bo-button" href={"tel:"+String(x.crm_appointments?.mobile??"").replace(/[^+0-9]/g,"")}>Call customer</a><Actions id={x.id} dealer={dealer} kind="reminder"/></div>:"—"}</td></tr>)}{!visible.length&&<tr><td colSpan={7} className="bo-empty">No matching reminders. Confirmed future appointments create entries automatically.</td></tr>}</tbody></table></div></section>
 <p className="bo-note">These records track reminder obligations. Automatic Kajal reminder dialing uses a dedicated appointment-aware agent only when enabled for authorized contacts. A scheduled or submitted campaign is not a completed call; staff can see failures and follow up.</p>
 </div>;
}
export function DriverDashboard({items,bookings,dealer}:{items:DriverItem[];bookings:PickupOption[];dealer:string}){
 const router=useRouter();
 const [search,setSearch]=useState(""),[view,setView]=useState<"pending"|"today"|"assigned"|"all">("pending");
 const [show,setShow]=useState(false),[selectedBooking,setSelectedBooking]=useState(""),[driverName,setDriverName]=useState(""),[driverMobile,setDriverMobile]=useState(""),[busy,start]=useTransition(),[message,setMessage]=useState("");
 const now=Date.now();
 const dateIST=(iso:string)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(iso));
 const today=dateIST(new Date(now).toISOString());
 const activeAssignments=new Map(items.filter(a=>a.assignment_status!=="cancelled"&&a.crm_appointments?.id).map(a=>[a.crm_appointments!.id,a]));
 const unassigned=bookings.filter(b=>!activeAssignments.has(b.id));
 const todayPending=unassigned.filter(b=>dateIST(b.appointment_at)===today);
 const todayTotal=bookings.filter(b=>dateIST(b.appointment_at)===today).length;
 const callsDue=items.filter(a=>a.assignment_status!=="cancelled"&&["due","missed"].includes(a.notice_status)).length;
 const recentDrivers=Array.from(items.reduce((acc,a)=>{
  if(a.assignment_status==="cancelled"||!a.driver_mobile)return acc;
  const prev=acc.get(a.driver_mobile);
  acc.set(a.driver_mobile,{name:a.driver_name,mobile:a.driver_mobile,count:(prev?.count??0)+1});
  return acc;
 },new Map<string,{name:string;mobile:string;count:number}>()).values()).sort((a,b)=>b.count-a.count).slice(0,3);
 type QueueRow={id:string;customer:string;mobile:string;reference:string|null;pickupAt:string;address:string|null;assignment:DriverItem|null;booking:PickupOption|null};
 const waiting:QueueRow[]=unassigned.map(b=>({id:b.id,customer:b.customer_name,mobile:b.mobile,reference:b.booking_reference,pickupAt:b.appointment_at,address:b.pickup_address,assignment:null,booking:b}));
 const assigned:QueueRow[]=items.filter(a=>a.assignment_status!=="cancelled"&&a.crm_appointments).map(a=>({id:a.id,customer:a.crm_appointments!.customer_name,mobile:a.crm_appointments!.mobile,reference:a.crm_appointments!.booking_reference,pickupAt:a.crm_appointments!.appointment_at,address:a.crm_appointments!.pickup_address,assignment:a,booking:bookings.find(b=>b.id===a.crm_appointments?.id)??null}));
 const rows=(view==="pending"?waiting:view==="today"?[...waiting,...assigned].filter(r=>dateIST(r.pickupAt)===today):view==="assigned"?assigned:[...waiting,...assigned])
  .filter(r=>[r.customer,r.mobile,r.reference,r.address,r.assignment?.driver_name,r.assignment?.driver_mobile].join(" ").toLowerCase().includes(search.trim().toLowerCase()))
  .sort((a,b)=>new Date(a.pickupAt).getTime()-new Date(b.pickupAt).getTime());
 const open=(booking?:PickupOption)=>{setSelectedBooking(booking?.id??"");setDriverName("");setDriverMobile("");setMessage("");setShow(true);};
 const close=()=>{if(!busy){setShow(false);setMessage("");}};
 const viewOptions=[{key:"pending",label:"Needs assignment",count:unassigned.length},{key:"today",label:"Today",count:todayTotal},{key:"assigned",label:"Assigned",count:assigned.length},{key:"all",label:"All",count:waiting.length+assigned.length}] as const;
 return <div className="bo-wrap bo-unified">
  <header className="bo-compact-heading">
   <div><span className="bo-eyebrow">Pickup & drop operations</span><h1>Driver Assignments</h1><p>See pending pickups, assign a driver and track customer calls in one place.</p></div>
   <div className="bo-header-actions"><a href="/appointments" className="bo-button">Appointments</a><button className="bo-button bo-primary" type="button" onClick={()=>open()}>+ Assign driver</button></div>
  </header>
  <div className="bo-metrics" aria-label="Pickup overview">
   <span><strong>{todayTotal}</strong> Today's pickups</span>
   <span className={todayPending.length?"bo-attention":""}><strong>{todayPending.length}</strong> Pending today</span>
   <span><strong>{unassigned.length}</strong> Unassigned overall</span>
   <span className={callsDue?"bo-attention":""}><strong>{callsDue}</strong> Calls due</span>
  </div>
  <section className="bo-worklist" aria-label="Pickup worklist">
   <div className="bo-worklist-toolbar"><div><h2>Pickup worklist</h2><p>{unassigned.length?unassigned.length+" booking"+(unassigned.length===1?" needs":"s need")+" a driver":"No unassigned pickup bookings"}</p></div>
    <label className="bo-search"><span className="bo-sr-only">Search pickups</span><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search customer, reference or driver"/></label>
   </div>
   <div className="bo-worklist-tabs" role="group" aria-label="Filter pickup worklist">
    {viewOptions.map(o=><button key={o.key} type="button" className={view===o.key?"active":""} aria-pressed={view===o.key} onClick={()=>setView(o.key)}>{o.label} <span>{o.count}</span></button>)}
   </div>
   <div className="bo-pickup-list">{rows.map(r=>{
    const minutes=Math.floor((new Date(r.pickupAt).getTime()-now)/60000);
    const isPending=!r.assignment;
    const priority=minutes<0?"Overdue":minutes<=120?"Urgent":dateIST(r.pickupAt)===today?"Today":"Upcoming";
    const canAssign=isPending&&minutes>65;
    return <article className="bo-pickup-row" key={(r.assignment?"assigned-":"pending-")+r.id}>
     <div className="bo-pickup-primary"><div className="bo-pickup-name">{r.customer}<span className="bo-ref">#{r.reference??"No ref"}</span></div><p>{r.mobile} · {r.address??"Pickup address unavailable"}</p></div>
     <div className="bo-pickup-schedule"><strong>{fmt(r.pickupAt)}</strong><small>{isPending?"Pickup appointment":r.assignment?.driver_name+" · "+r.assignment?.driver_mobile}</small></div>
     <div className="bo-pickup-status">{isPending?<span className={"bo-badge bo-"+priority.toLowerCase()}>{priority==="Upcoming"?"Unassigned":priority+" · unassigned"}</span>:<><Badge value={r.assignment!.notice_status}/><small>Call by {fmt(r.assignment!.notice_due_at)}</small></>}</div>
     <div className="bo-pickup-action">{isPending?(canAssign&&r.booking?<button type="button" className="bo-button bo-primary" onClick={()=>open(r.booking!)}>Assign driver</button>:<a className="bo-button" href="/appointments">Review booking</a>):["pending","due","missed"].includes(r.assignment!.notice_status)?<div className="bo-action-wrap"><a className="bo-button" href={"tel:"+r.mobile.replace(/[^+0-9]/g,"")}>Call</a><Actions dealer={dealer} id={r.assignment!.id} kind="driver"/></div>:<span className="bo-row-done">{r.assignment!.assignment_status.replace(/_/g," ")}</span>}</div>
    </article>;
   })}{!rows.length&&<div className="bo-worklist-empty"><strong>No matching pickups</strong><p>{search?"Clear the search or switch the view.":"Bookings and active assignments will appear here automatically."}</p></div>}</div>
  </section>
  <p className="bo-note">Pickup requests are detected automatically from confirmed bookings. Historical driver suggestions are not live availability. Advance customer calls must be confirmed separately.</p>
  {show&&<div className="bo-drawer-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close();}}>
   <aside className="bo-assignment-drawer" role="dialog" aria-modal="true" aria-label="Assign driver">
    <div className="bo-drawer-heading"><div><span className="bo-eyebrow">Pickup coordination</span><h2>Assign a driver</h2><p>Confirm an available driver and departure time.</p></div><button type="button" className="bo-drawer-close" onClick={close} disabled={busy} aria-label="Close assignment form">×</button></div>
    {recentDrivers.length>0&&<div className="bo-driver-suggest"><strong>Previously used drivers</strong><span>Not verified as available. Choose only after confirmation.</span><div>{recentDrivers.map(d=><button type="button" className="bo-button" key={d.mobile} onClick={()=>{setDriverName(d.name);setDriverMobile(d.mobile);}}>{d.name}</button>)}</div></div>}
    <form className="bo-drawer-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);f.set("dealership_id",dealer);start(async()=>{const result=await assignDriver(f);setMessage(result.message);if(result.ok){setShow(false);setSelectedBooking("");router.refresh();}});}}>
     <label>Pickup booking<select name="appointment_id" required value={selectedBooking} onChange={e=>setSelectedBooking(e.target.value)}><option value="" disabled>Select a confirmed pickup</option>{bookings.map(b=><option key={b.id} value={b.id}>{b.customer_name} · {b.booking_reference??"No ref"} · {fmt(b.appointment_at)}</option>)}</select></label>
     <div className="bo-drawer-grid"><label>Driver name<input name="driver_name" required minLength={2} maxLength={150} value={driverName} onChange={e=>setDriverName(e.target.value)}/></label><label>Driver mobile<input name="driver_mobile" type="tel" pattern="[+]?[0-9]{10,15}" required value={driverMobile} onChange={e=>setDriverMobile(e.target.value)}/></label></div>
     <div className="bo-drawer-grid"><label>Departure date (IST)<input name="date" type="date" required/></label><label>Departure time (IST)<input name="time" type="time" required/></label></div>
     <label>Instructions (optional)<input name="notes" maxLength={900} placeholder="Pickup instructions"/></label>
     <p className="bo-drawer-help">Departure must allow the existing one-hour customer notice plus five-minute buffer.</p>
     {message&&<p role="status" className="bo-form-message">{message}</p>}
     <div className="bo-drawer-footer"><button type="button" className="bo-button" disabled={busy} onClick={close}>Cancel</button><button type="submit" className="bo-button bo-primary" disabled={busy}>{busy?"Saving...":"Save assignment"}</button></div>
    </form>
   </aside>
  </div>}
 </div>;
}
