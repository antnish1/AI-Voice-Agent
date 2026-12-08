import "./appointments-workspace.css";
import "./appointment-ledger.css";
import "../booking-operations.css";
import {ReminderDashboard,type ReminderItem} from "../booking-operations";
import {CRM_LIVE_RECORDS_SINCE} from "@/lib/crm-live-records";
import {requireMembership,canPrepare} from "@/lib/auth";
import {WorkflowManager,type WorkflowRecord} from "../workflow-manager";
import {BookingConsole} from "./booking-console";

export default async function Appointments(){
 const {supabase,membership}=await requireMembership();
 if(!membership)return null;
 const dealer=membership.dealership_id;
 // Appointment records, not generated slot inventory, are the booking source of truth.
 // Pages are explicit so the standard PostgREST 1000-row limit does not hide bookings.
 const records:WorkflowRecord[]=[];
 for(let offset=0;offset<5000;offset+=500){
  const {data,error}=await supabase.from("crm_appointments").select("*")
   .eq("dealership_id",dealer)
   .gte("created_at",CRM_LIVE_RECORDS_SINCE)
   .order("appointment_at",{ascending:false})
   .range(offset,offset+499);
  if(error)throw new Error("Unable to load appointment records.");
  records.push(...(data??[]) as WorkflowRecord[]);
  if((data??[]).length<500)break;
 }
 const {data:reminders,error:remindersError}=await supabase.from("crm_booking_reminders")
  .select("id,dealership_id,status,due_at,actual_contact_at,delivery_mode,dispatch_status,provider_outcome,sarvam_campaign_id,crm_appointments(id,customer_name,mobile,appointment_at,booking_reference,purpose,status)")
  .eq("dealership_id",dealer).order("due_at",{ascending:true}).limit(500);
 if(remindersError)throw new Error("Unable to load booking reminders.");
 const manage=["super_admin","dealership_manager"].includes(membership.role);
 return <BookingConsole
  dealershipId={dealer}
  dealershipName={membership.dealerships?.name??"Your dealership"}
  canManage={manage}
  records={records}
  reminders={<ReminderDashboard items={(reminders??[]) as unknown as ReminderItem[]} dealer={dealer}/>}>
  <details className="aw-manual-tools"><summary>Manual request tracker</summary>
   <WorkflowManager kind="appointments" records={records} dealershipId={dealer} canManage={canPrepare(membership.role)}/>
  </details>
 </BookingConsole>;
}
