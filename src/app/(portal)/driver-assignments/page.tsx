import "../booking-operations.css";
import {requireMembership} from "@/lib/auth";
import {DriverDashboard,type DriverItem,type PickupOption} from "../booking-operations";
export const dynamic="force-dynamic";
export default async function DriverAssignmentsPage(){
 const {supabase,membership}=await requireMembership();
 if(!membership)return null;
 const dealer=membership.dealership_id;
 const [{data,error},{data:bookings,error:bookError}]=await Promise.all([
  supabase.from("crm_driver_assignments").select("id,dealership_id,driver_name,driver_mobile,departure_at,notice_due_at,notice_status,notice_called_at,assignment_status,crm_appointments(id,customer_name,mobile,appointment_at,booking_reference,pickup_address)").eq("dealership_id",dealer).order("departure_at",{ascending:true}).limit(500),
  supabase.from("crm_appointments").select("id,customer_name,booking_reference,appointment_at").eq("dealership_id",dealer).eq("status","confirmed").not("pickup_address","is",null).gt("appointment_at",new Date().toISOString()).order("appointment_at",{ascending:true}).limit(500)
 ]);
 if(error||bookError)throw new Error("Unable to load driver assignments.");
 return <DriverDashboard items={(data??[]) as unknown as DriverItem[]} bookings={(bookings??[]) as PickupOption[]} dealer={dealer}/>;
}
