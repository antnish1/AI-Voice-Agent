import "../booking-operations.css";
import {requireMembership} from "@/lib/auth";
import {ReminderDashboard,type ReminderItem} from "../booking-operations";
export const dynamic="force-dynamic";
export default async function BookingRemindersPage(){
 const {supabase,membership}=await requireMembership();
 if(!membership)return null;
 const {data,error}=await supabase.from("crm_booking_reminders")
 .select("id,dealership_id,status,due_at,actual_contact_at,delivery_mode,dispatch_status,provider_outcome,sarvam_campaign_id,crm_appointments(id,customer_name,mobile,appointment_at,booking_reference,purpose,status)")
 .eq("dealership_id",membership.dealership_id).order("due_at",{ascending:true}).limit(500);
 if(error)throw new Error("Unable to load booking reminder queue.");
 return <ReminderDashboard items={(data??[]) as unknown as ReminderItem[]} dealer={membership.dealership_id}/>;
}
