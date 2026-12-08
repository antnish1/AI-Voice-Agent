import "../booking-operations.css";
import {requireMembership} from "@/lib/auth";
import {DriverDashboard,type DriverItem,type PickupOption} from "../booking-operations";
export const dynamic="force-dynamic";

// Include today's bookings even when their pickup time has passed: they still
// require an explicit service-team decision rather than silently disappearing.
function istStartOfToday(){
 const day=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 return new Date(day+"T00:00:00+05:30").toISOString();
}
export default async function DriverAssignmentsPage(){
 const {supabase,membership}=await requireMembership();
 if(!membership)return null;
 const dealer=membership.dealership_id;
 const since=istStartOfToday();
 // Explicit pagination avoids PostgREST's default 1000-row ceiling. All
 // confirmed pickup bookings, not just assigned bookings, are the source of truth.
 const bookings:PickupOption[]=[];
 const items:DriverItem[]=[];
 for(let offset=0;;offset+=500){
  const {data,error}=await supabase.from("crm_appointments")
   .select("id,customer_name,mobile,booking_reference,appointment_at,pickup_address")
   .eq("dealership_id",dealer).eq("status","confirmed")
   .not("pickup_address","is",null).gte("appointment_at",since)
   .order("appointment_at",{ascending:true}).range(offset,offset+499);
  if(error)throw new Error("Unable to load confirmed pickup bookings.");
  bookings.push(...(data??[]) as PickupOption[]);
  if((data??[]).length<500)break;
 }
 for(let offset=0;;offset+=500){
  const {data,error}=await supabase.from("crm_driver_assignments")
   .select("id,dealership_id,driver_name,driver_mobile,departure_at,notice_due_at,notice_status,notice_called_at,assignment_status,crm_appointments(id,customer_name,mobile,appointment_at,booking_reference,pickup_address)")
   .eq("dealership_id",dealer).order("departure_at",{ascending:true}).range(offset,offset+499);
  if(error)throw new Error("Unable to load driver assignments.");
  items.push(...(data??[]) as unknown as DriverItem[]);
  if((data??[]).length<500)break;
 }
 return <DriverDashboard items={items} bookings={bookings} dealer={dealer}/>;
}
