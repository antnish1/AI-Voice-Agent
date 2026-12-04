import "./appointments-workspace.css";
import {createClient as createAdminClient} from "@supabase/supabase-js";
import {CRM_LIVE_RECORDS_SINCE} from "@/lib/crm-live-records";
import {requireMembership,canPrepare} from "@/lib/auth";
import {WorkflowManager,type WorkflowRecord} from "../workflow-manager";
import {BookingConsole} from "./booking-console";

type Slot={id:string;slot_at:string;kind:string;capacity:number;enabled:boolean;booked:number;slot_source:string};
type Schedule={dealership_id:string;kind:"service"|"pickup";weekdays:number[];start_time:string;end_time:string;slot_minutes:number;capacity:number;enabled:boolean};
type Blackout={id:string;day:string;kind:"all"|"service"|"pickup";reason:string};

export default async function Appointments(){
 const {supabase,membership}=await requireMembership();
 if(!membership)return null;
 const dealer=membership.dealership_id;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(url&&key){
  const admin=createAdminClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {error}=await admin.rpc("frontier_generate_booking_slots",{p_dealership_id:dealer,p_force:false});
  if(error)throw new Error("Unable to refresh automatic booking slots.");
 }
 const now=Date.now();
 const from=new Date(now-86400000).toISOString();
 const until=new Date(now+31*86400000).toISOString();
 const [appointments,rulesResponse,closedResponse]=await Promise.all([
  supabase.from("crm_appointments").select("*").eq("dealership_id",dealer).gte("created_at",CRM_LIVE_RECORDS_SINCE).order("appointment_at",{ascending:false}).limit(200),
  supabase.from("crm_booking_schedule_rules").select("dealership_id,kind,weekdays,start_time,end_time,slot_minutes,capacity,enabled").eq("dealership_id",dealer),
  supabase.from("crm_booking_blackouts").select("id,day,kind,reason").eq("dealership_id",dealer).gte("day",new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())).order("day").limit(100)
 ]);
 if(appointments.error)throw new Error("Unable to load appointments.");
 if(rulesResponse.error||closedResponse.error)throw new Error("Unable to load availability settings.");

 // Paginate: a 30-minute schedule for two booking types can exceed 1000 slots.
 const rawSlots:Omit<Slot,"booked">[]=[];
 for(let offset=0;offset<3000;offset+=500){
  const {data,error}=await supabase.from("crm_booking_slots")
   .select("id,slot_at,kind,capacity,enabled,slot_source")
   .eq("dealership_id",dealer).gte("slot_at",from).lt("slot_at",until)
   .order("slot_at").range(offset,offset+499);
  if(error)throw new Error("Unable to load workshop availability.");
  rawSlots.push(...(data??[]));
  if((data??[]).length<500)break;
 }
 const slots:Slot[]=rawSlots.map(s=>({...s,booked:0}));
 if(slots.length){
  const counts=new Map<string,number>();
  for(let offset=0;offset<slots.length;offset+=150){
   const ids=slots.slice(offset,offset+150).map(s=>s.id);
   const {data,error}=await supabase.from("crm_appointments")
    .select("booking_slot_id").eq("dealership_id",dealer)
    .eq("status","confirmed").in("booking_slot_id",ids).limit(1000);
   if(error)throw new Error("Unable to count reserved slots.");
   for(const row of data??[])if(row.booking_slot_id)counts.set(row.booking_slot_id,(counts.get(row.booking_slot_id)??0)+1);
  }
  for(const s of slots)s.booked=counts.get(s.id)??0;
 }
 const blackouts=(closedResponse.data??[]) as Blackout[];
 // A closed day also blocks manually created slots: bookings are rejected in the DB.
 const istDay=(stamp:string)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(stamp));
 for(const s of slots)if(blackouts.some(b=>b.day===istDay(s.slot_at)&&(b.kind==="all"||b.kind===s.kind)))s.enabled=false;
 const manage=["super_admin","dealership_manager"].includes(membership.role);
 return <BookingConsole
  dealershipId={dealer}
  dealershipName={membership.dealerships?.name??"Your dealership"}
  canManage={manage}
  slots={slots}
  rules={(rulesResponse.data??[]) as Schedule[]}
  blackouts={blackouts}
  records={(appointments.data??[]) as WorkflowRecord[]}>
  <details className="aw-manual-tools">
   <summary>Manual request tracker</summary>
   <WorkflowManager kind="appointments" records={(appointments.data??[]) as WorkflowRecord[]} dealershipId={dealer} canManage={canPrepare(membership.role)}/>
  </details>
 </BookingConsole>;
}
