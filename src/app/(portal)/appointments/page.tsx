import "./appointments-workspace.css";
import "./appointment-ledger.css";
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
 const manage=["super_admin","dealership_manager"].includes(membership.role);
 return <BookingConsole
  dealershipId={dealer}
  dealershipName={membership.dealerships?.name??"Your dealership"}
  canManage={manage}
  records={records}>
  <details className="aw-manual-tools"><summary>Manual request tracker</summary>
   <WorkflowManager kind="appointments" records={records} dealershipId={dealer} canManage={canPrepare(membership.role)}/>
  </details>
 </BookingConsole>;
}
