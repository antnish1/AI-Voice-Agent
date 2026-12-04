import {SarvamRequestQueue} from "../sarvam-request-queue";
import {requireMembership,canPrepare} from "@/lib/auth";
import {WorkflowManager,type WorkflowRecord} from "../workflow-manager";
import {AppointmentsDirectory} from "./appointments-directory";
import {BookingConsole} from "./booking-console";

type Slot={id:string;slot_at:string;kind:string;capacity:number;enabled:boolean;booked:number};
export default async function Appointments(){
 const {supabase,membership}=await requireMembership();
 if(!membership)return null;
 const [appointments,slotResult]=await Promise.all([
  supabase.from("crm_appointments").select("*").eq("dealership_id",membership.dealership_id).order("appointment_at",{ascending:false}).limit(200),
  supabase.from("crm_booking_slots").select("id,slot_at,kind,capacity,enabled").eq("dealership_id",membership.dealership_id).gte("slot_at",new Date(Date.now()-86400000).toISOString()).order("slot_at").limit(200)
 ]);
 if(appointments.error)throw new Error("Unable to load appointments records.");
 const slots:Slot[]=(slotResult.data??[]).map(s=>({...s,booked:0}));
 if(!slotResult.error&&slots.length){
  const {data:booked}=await supabase.from("crm_appointments").select("booking_slot_id").eq("dealership_id",membership.dealership_id).eq("status","confirmed").in("booking_slot_id",slots.map(s=>s.id));
  for(const r of booked??[]){const slot=slots.find(s=>s.id===r.booking_slot_id);if(slot)slot.booked++;}
 }
 const manage=["super_admin","dealership_manager"].includes(membership.role);
 return <AppointmentsDirectory>
  <BookingConsole dealershipId={membership.dealership_id} canManage={manage} slots={slots}/>
  <SarvamRequestQueue kind="appointments"/>
  <WorkflowManager kind="appointments" records={(appointments.data??[]) as WorkflowRecord[]} dealershipId={membership.dealership_id} canManage={canPrepare(membership.role)}/>
 </AppointmentsDirectory>;
}
