import "./appointments-workspace.css";
import {SarvamRequestQueue} from "../sarvam-request-queue";
import {requireMembership,canPrepare} from "@/lib/auth";
import {WorkflowManager,type WorkflowRecord} from "../workflow-manager";
import {BookingConsole} from "./booking-console";

type Slot={id:string;slot_at:string;kind:string;capacity:number;enabled:boolean;booked:number};
export default async function Appointments(){
 const {supabase,membership}=await requireMembership();
 if(!membership)return null;
 const [appointments,slotResult]=await Promise.all([
  supabase.from("crm_appointments").select("*").eq("dealership_id",membership.dealership_id).order("appointment_at",{ascending:false}).limit(200),
  supabase.from("crm_booking_slots").select("id,slot_at,kind,capacity,enabled").eq("dealership_id",membership.dealership_id).gte("slot_at",new Date(Date.now()-86400000).toISOString()).order("slot_at").limit(200)
 ]);
 if(appointments.error)throw new Error("Unable to load appointments.");
 if(slotResult.error)throw new Error("Unable to load workshop availability.");
 const slots:Slot[]=(slotResult.data??[]).map(s=>({...s,booked:0}));
 if(slots.length){
  const {data:booked,error}=await supabase.from("crm_appointments").select("booking_slot_id").eq("dealership_id",membership.dealership_id).eq("status","confirmed").in("booking_slot_id",slots.map(s=>s.id));
  if(error)throw new Error("Unable to count reserved places.");
  const counts=new Map<string,number>();
  for(const row of booked??[])if(row.booking_slot_id)counts.set(row.booking_slot_id,(counts.get(row.booking_slot_id)??0)+1);
  for(const s of slots)s.booked=counts.get(s.id)??0;
 }
 const manage=["super_admin","dealership_manager"].includes(membership.role);
 return <BookingConsole
  dealershipId={membership.dealership_id}
  dealershipName={membership.dealerships?.name??"Your dealership"}
  canManage={manage}
  slots={slots}
  records={(appointments.data??[]) as WorkflowRecord[]}>
  <SarvamRequestQueue kind="appointments"/>
  <details className="aw-manual-tools">
   <summary>Manual request tracker</summary>
   <WorkflowManager kind="appointments" records={(appointments.data??[]) as WorkflowRecord[]} dealershipId={membership.dealership_id} canManage={canPrepare(membership.role)}/>
  </details>
 </BookingConsole>;
}
