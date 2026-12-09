"use client";
import {useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import {assignDriver,recordOperationalAction} from "./booking-operations-actions";
import {linkAppointmentVehicle} from "./appointments/booking-actions";

export type ReminderItem={id:string;dealership_id:string;status:string;due_at:string;actual_contact_at:string|null;delivery_mode:string;dispatch_status:string;provider_outcome:string|null;sarvam_campaign_id:string|null;crm_appointments:{id:string;customer_name:string;mobile:string;appointment_at:string;booking_reference:string|null;purpose:string;status:string}|null};
export type DriverItem={id:string;dealership_id:string;driver_name:string;driver_mobile:string;departure_at:string;notice_due_at:string;notice_status:string;notice_called_at:string|null;assignment_status:string;crm_appointments:{id:string;customer_name:string;mobile:string;appointment_at:string;booking_reference:string|null;pickup_address:string|null}|null};
export type PickupOption={id:string;customer_name:string;mobile:string;booking_reference:string|null;appointment_at:string;pickup_address:string|null;vehicle_registration_number?:string|null};
const fmt=(s:string)=>new Date(s).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:true});
function Badge({value}:{value:string}){return <span className={"bo-badge bo-"+value.replace(/[^a-z]/g,"")}>{value.replace(/_/g," ")}</span>}
function Actions({dealer,id,kind}:{dealer:string;id:string;kind:"reminder"|"driver"}){
 const [busy,start]=useTransition(),[message,setMessage]=useState("");
 function run(action:"called"|"cancelled"){start(async()=>{const f=new FormData();f.set("dealership_id",dealer);f.set("id",id);f.set("kind",kind);f.set("action",action);const r=await recordOperationalAction(f);setMessage(r.message);});}
 return <div className="bo-action-wrap"><button type="button" disabled={busy} onClick={()=>run("called")} className="bo-button bo-primary">{busy?"Saving...":"Mark called"}</button><button type="button" disabled={busy} className="bo-button" onClick={()=>run("cancelled")}>Cancel</button>{message&&<small role="status">{message}</small>}</div>;
}
export function ReminderDashboard({items,dealer}:{items:ReminderItem[];dealer:string}){
 const [search,setSearch]=useState(""),[status,setStatus]=useState("all");
 const visible=items.filter(x=>(status==="all"||x.status===status)&&[x.crm_appointments?.customer_name,x.crm_appointments?.mobile,x.crm_appointments?.booking_reference].join(" ").toLowerCase().includes(search.toLowerCase()));
 return <div className="bo-wrap">
 
 <section className="bo-panel"><div className="bo-panelhead"><div><h2>Reminder queue</h2></div><div className="bo-filters"><input aria-label="Search reminders" placeholder="Search customer, mobile or reference" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filter reminder status" value={status} onChange={e=>setStatus(e.target.value)}>{["all","scheduled","due","missed","completed","cancelled"].map(v=><option key={v} value={v}>{v==="all"?"All statuses":v}</option>)}</select><a href="/driver-assignments" className="bo-button bo-reminder-driver-link">Driver Assignments →</a></div></div>
 <div className="bo-scroll"><table className="bo-table"><thead><tr><th>Customer</th><th>Appointment</th><th>Reminder due</th><th>Mode</th><th>Delivery</th><th>Status</th><th>Action</th></tr></thead><tbody>{visible.map(x=><tr key={x.id}><td><strong>{x.crm_appointments?.customer_name??"Unknown"}</strong><small>{x.crm_appointments?.mobile??"—"}</small></td><td>{fmt(x.crm_appointments?.appointment_at??x.due_at)}<small>Ref {x.crm_appointments?.booking_reference??"—"} · {x.crm_appointments?.purpose??"Service"}</small></td><td>{fmt(x.due_at)}</td><td>{x.delivery_mode==="staff_call"?"Service team call":"Kajal AI reminder"}</td><td><Badge value={x.dispatch_status}/>{x.provider_outcome&&<small>{x.provider_outcome}</small>}</td><td><Badge value={x.status}/></td><td>{["claimed","campaign_created","submitted"].includes(x.dispatch_status)?"AI call processing":["scheduled","due","missed"].includes(x.status)?<div className="bo-action-wrap"><a className="bo-button" href={"tel:"+String(x.crm_appointments?.mobile??"").replace(/[^+0-9]/g,"")}>Call customer</a><Actions id={x.id} dealer={dealer} kind="reminder"/></div>:"—"}</td></tr>)}{!visible.length&&<tr><td colSpan={7} className="bo-empty">No matching reminders. Confirmed future appointments create entries automatically.</td></tr>}</tbody></table></div></section>
 </div>;
}
export function DriverDashboard({items,bookings,dealer,vehicleByAppointment,canLinkVehicle,vehicleOptions}:{items:DriverItem[];bookings:PickupOption[];dealer:string;vehicleByAppointment:Record<string,{vehicle_number:string;vehicle_model:string}>;canLinkVehicle:boolean;vehicleOptions:{registration_number:string;vehicle_model:string;service_type:string;customer_name:string}[]}){
 const router=useRouter();
 const [search,setSearch]=useState(""),[coordination,setCoordination]=useState<"all"|"assigned"|"due"|"called">("all"),[filterDate,setFilterDate]=useState(""),[filterStatus,setFilterStatus]=useState("all");
 const [show,setShow]=useState(false),[selectedBooking,setSelectedBooking]=useState(""),[driverName,setDriverName]=useState(""),[driverMobile,setDriverMobile]=useState(""),[busy,start]=useTransition(),[message,setMessage]=useState("");
 const [vehicleBooking,setVehicleBooking]=useState<PickupOption|null>(null);
 const [vehicleSelection,setVehicleSelection]=useState("");
 const [vehicleVerified,setVehicleVerified]=useState(false);
 const [vehicleError,setVehicleError]=useState("");
 const [vehicleBusy,vehicleStart]=useTransition();
 const chooseVehicle=(booking:PickupOption)=>{setVehicleBooking(booking);setVehicleSelection("");setVehicleVerified(false);setVehicleError("");};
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
 const rows=[...waiting,...assigned]
  .filter(r=>[r.customer,r.mobile,r.reference,r.address,r.assignment?.driver_name,r.assignment?.driver_mobile].join(" ").toLowerCase().includes(search.trim().toLowerCase()))
  .sort((a,b)=>new Date(a.pickupAt).getTime()-new Date(b.pickupAt).getTime());
 const assignmentRows=items.filter(a=>(coordination==="all"||coordination==="assigned"&&a.assignment_status!=="cancelled"||coordination==="due"&&a.assignment_status!=="cancelled"&&["due","missed"].includes(a.notice_status)||coordination==="called"&&a.notice_status==="called")&&[a.driver_name,a.driver_mobile,a.crm_appointments?.customer_name,a.crm_appointments?.mobile,a.crm_appointments?.booking_reference].join(" ").toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>new Date(a.departure_at).getTime()-new Date(b.departure_at).getTime());
 const filteredRows=rows.filter(r=>(filterStatus==="all"||filterStatus==="unassigned"&&!r.assignment||filterStatus==="assigned"&&!!r.assignment||filterStatus==="today"&&dateIST(r.pickupAt)===today)&&(!filterDate||dateIST(r.pickupAt)===filterDate));
 const coordTabs=[{key:"all",label:"All Assignments",count:items.length},{key:"assigned",label:"Assigned",count:items.filter(a=>a.assignment_status!=="cancelled").length},{key:"due",label:"Call Due",count:callsDue},{key:"called",label:"Called",count:items.filter(a=>a.notice_status==="called").length}] as const;
 const open=(booking?:PickupOption)=>{setSelectedBooking(booking?.id??"");setDriverName("");setDriverMobile("");setMessage("");setShow(true);};
 const close=()=>{if(!busy){setShow(false);setMessage("");}};
 return <div className="bo-wrap bo-redesign">
 <header className="bo-redesign-hero"><div className="bo-redesign-title"><img src="/assets/robot-icons/contacts.png" alt="" aria-hidden="true"/><div><h1>Driver Assignments</h1><span className="bo-redesign-accent" aria-hidden="true"/></div></div><div className="bo-header-actions"><a href="/booking-reminders" className="bo-button bo-redesign-outline">Booking Reminders</a><button className="bo-button bo-primary bo-redesign-primary" type="button" onClick={()=>open()}>＋ Assign Driver</button></div></header>
 <section className="bo-redesign-stats" aria-label="Pickup overview">{[{label:"Today's Pickups",value:todayTotal,art:"outgoing-call"},{label:"Today's Unassigned",value:todayPending.length,art:"checklist"},{label:"Total Unassigned",value:unassigned.length,art:"task-schedule"},{label:"Advance Calls Due",value:callsDue,art:"phone-call"}].map((k,i)=><div key={k.label} className={"bo-redesign-stat "+(i===0?"first":"")}><img src={"/assets/robot-icons/"+k.art+".png"} alt="" aria-hidden="true"/><div><span>{k.label}</span><strong>{k.value}</strong></div></div>)}</section>
 <section className="bo-redesign-panel" aria-label="Pickup assignment queue">
  <div className="bo-redesign-toolbar"><div className="bo-redesign-panel-heading"><span aria-hidden="true">♙</span><h2>Assignment Queue</h2></div><label className="bo-redesign-search"><span aria-hidden="true">⌕</span><input type="search" aria-label="Search pickups and assignments" placeholder="Search customer, driver or reference..." value={search} onChange={e=>setSearch(e.target.value)}/></label><div className="bo-redesign-toolbar-spacer"/><select aria-label="Pickup status" value={filterStatus} onChange={e=>setFilterStatus(e.target.value)}><option value="all">All Status</option><option value="unassigned">Unassigned</option><option value="assigned">Assigned</option><option value="today">Today</option></select><input aria-label="Pickup date" type="date" value={filterDate} onChange={e=>setFilterDate(e.target.value)}/></div>
  <div className="bo-redesign-table-scroll"><table className="bo-redesign-table bo-pickup-expanded"><thead><tr><th>Customer / Reference</th><th>Vehicle Details</th><th>Pickup Date &amp; Time (IST)</th><th>Pickup Address</th><th>Driver Details</th><th>Departure Time</th><th>Customer Call Status</th><th>Pickup Status</th><th>Action</th></tr></thead><tbody>
  {filteredRows.map(r=>{const minutes=Math.floor((new Date(r.pickupAt).getTime()-now)/60000),isPending=!r.assignment,priority=minutes<0?"Overdue":minutes<=120?"Urgent":dateIST(r.pickupAt)===today?"Today":"Upcoming",canAssign=isPending&&minutes>65;
   const vehicle=vehicleByAppointment[r.booking?.id??r.assignment?.crm_appointments?.id??r.id];
   const callStatus=r.assignment? r.assignment.notice_status.replace(/_/g," "):"—";
   const pickupStatus=r.assignment?"Assigned":priority;
   return <tr key={(isPending?"pending-":"assigned-")+r.id}>
    <td><div className="bo-redesign-person"><span className="bo-redesign-avatar" aria-hidden="true">{r.customer.trim().slice(0,1).toUpperCase()||"?"}</span><div><strong>{r.customer}</strong><small>{r.mobile}</small><small>Ref {r.reference??"—"}</small></div></div></td>
    <td><div className="bo-pickup-vehicle"><strong>{vehicle?.vehicle_number??"—"}</strong><small>{vehicle?.vehicle_model??"—"}</small>{canLinkVehicle&&r.booking&&(vehicle?.vehicle_number??"—")==="—"&&<button className="bo-link-vehicle-inline" type="button" onClick={()=>chooseVehicle(r.booking!)}>Link Vehicle</button>}</div></td>
    <td>{fmt(r.pickupAt)}</td>
    <td className="bo-redesign-address">{r.address||"—"}</td>
    <td>{r.assignment?<div className="bo-driver-detail"><strong>{r.assignment.driver_name}</strong><small>{r.assignment.driver_mobile||"—"}</small></div>:<span className="bo-row-done">Unassigned</span>}</td>
    <td>{r.assignment?fmt(r.assignment.departure_at):"—"}</td>
    <td><span className={"bo-pickup-call-status"+(["due","missed"].includes(r.assignment?.notice_status??"")?" is-due":"")}>{callStatus}</span></td>
    <td><span className={"bo-redesign-pill "+(isPending?"pending":"assigned")}>{pickupStatus}</span></td>
    <td>{isPending?(canAssign&&r.booking?<button className="bo-button bo-primary" type="button" onClick={()=>open(r.booking!)}>Assign Driver →</button>:<a className="bo-button" href="/appointments">Review Booking</a>):["pending","due","missed"].includes(r.assignment!.notice_status)?<div className="bo-action-wrap"><a className="bo-button" href={"tel:"+r.mobile.replace(/[^+0-9]/g,"")}>Call Customer</a><Actions dealer={dealer} id={r.assignment!.id} kind="driver"/></div>:<span className="bo-row-done">{r.assignment!.assignment_status.replace(/_/g," ")}</span>}</td>
   </tr>;})}
  {!filteredRows.length&&<tr><td colSpan={9} className="bo-empty">No pickup bookings match these filters.</td></tr>}
  </tbody></table></div>
 </section>
 <section className="bo-redesign-panel" aria-label="Driver coordination"><div className="bo-redesign-toolbar bo-redesign-coordination"><div className="bo-redesign-panel-heading"><span aria-hidden="true">♧</span><h2>Driver Coordination</h2></div><select className="bo-coordination-select" aria-label="Driver coordination filter" value={coordination} onChange={e=>setCoordination(e.target.value as typeof coordination)}>{coordTabs.map(t=><option key={t.key} value={t.key}>{t.label} · {t.count}</option>)}</select></div>
 <div className="bo-redesign-table-scroll"><table className="bo-redesign-table"><thead><tr><th>Customer / Booking</th><th>Driver</th><th>Planned Departure</th><th>Call Customer By</th><th>Status</th><th>Action</th></tr></thead><tbody>
 {assignmentRows.map(a=><tr key={a.id}><td><strong>{a.crm_appointments?.customer_name??"Unknown"}</strong><small>Ref {a.crm_appointments?.booking_reference??"—"} · {a.crm_appointments?.mobile??"—"}</small></td><td><strong>{a.driver_name}</strong><small>{a.driver_mobile}</small></td><td>{fmt(a.departure_at)}</td><td>{fmt(a.notice_due_at)}</td><td><Badge value={a.assignment_status==="cancelled"?"cancelled":a.notice_status}/></td><td>{a.assignment_status==="cancelled"?"—":["pending","due","missed"].includes(a.notice_status)?<div className="bo-action-wrap"><a className="bo-button" href={"tel:"+String(a.crm_appointments?.mobile??"").replace(/[^+0-9]/g,"")}>Call Customer</a><Actions dealer={dealer} id={a.id} kind="driver"/></div>:"—"}</td></tr>)}
 {!assignmentRows.length&&<tr><td colSpan={6} className="bo-empty">No driver assignments in this view.</td></tr>}
 </tbody></table></div></section>
  {vehicleBooking&&canLinkVehicle&&<div className="bo-vehicle-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!vehicleBusy)setVehicleBooking(null);}}>
   <section className="bo-vehicle-modal" role="dialog" aria-modal="true" aria-labelledby="bo-link-vehicle-title">
    <div className="bo-vehicle-modal-heading"><h2 id="bo-link-vehicle-title">Link Vehicle</h2><button type="button" aria-label="Close vehicle linking" disabled={vehicleBusy} onClick={()=>setVehicleBooking(null)}>×</button></div>
    <p><strong>{vehicleBooking.customer_name}</strong> · Ref {vehicleBooking.booking_reference??"—"}</p>
    <form onSubmit={e=>{
     e.preventDefault();
     setVehicleError("");
     const form=new FormData(e.currentTarget);
     form.set("appointment_id",vehicleBooking.id);
     form.set("dealership_id",dealer);
     vehicleStart(async()=>{
      const result=await linkAppointmentVehicle(form);
      if(result.error)setVehicleError(result.error);
      else {setVehicleBooking(null);router.refresh();}
     });
    }}>
     <label htmlFor="bo-vehicle-picker">Select verified dealership vehicle</label>
     <select id="bo-vehicle-picker" name="vehicle_registration_number" required value={vehicleSelection} onChange={e=>{setVehicleSelection(e.target.value);setVehicleVerified(false);}}>
      <option value="">Select vehicle registration</option>
      {vehicleOptions.map(v=><option key={v.registration_number} value={v.registration_number}>{v.registration_number} · {v.vehicle_model} · {v.service_type} · {v.customer_name}</option>)}
     </select>
     <label className="bo-vehicle-verification"><input type="checkbox" name="vehicle_verified" checked={vehicleVerified} onChange={e=>setVehicleVerified(e.target.checked)} required/> I verified the customer and vehicle registration.</label>
     {vehicleError&&<p className="bo-vehicle-error" role="alert">{vehicleError}</p>}
     <div className="bo-vehicle-actions"><button type="button" disabled={vehicleBusy} onClick={()=>setVehicleBooking(null)}>Cancel</button><button type="submit" disabled={vehicleBusy||!vehicleSelection||!vehicleVerified}>{vehicleBusy?"Saving…":"Link Vehicle"}</button></div>
    </form>
   </section>
  </div>}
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
