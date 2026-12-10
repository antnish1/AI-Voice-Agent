import "../booking-operations.css";
import {requireMembership} from "@/lib/auth";
import {appointmentVehicleData,normalizedPhone,type AppointmentVehicleSource} from "@/lib/appointment-table-data";
import {loadAppointmentCallVehicles,mergeLinkedAppointmentVehicle} from "@/lib/verified-operation-vehicles";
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
   .select("id,dealership_id,customer_name,mobile,booking_reference,appointment_at,pickup_address,vehicle_registration_number")
   .eq("dealership_id",dealer).eq("status","confirmed")
   .not("pickup_address","is",null).gte("appointment_at",since)
   .order("appointment_at",{ascending:true}).range(offset,offset+499);
  if(error)throw new Error("Unable to load confirmed pickup bookings.");
  bookings.push(...(data??[]) as PickupOption[]);
  if((data??[]).length<500)break;
 }
 for(let offset=0;;offset+=500){
  const {data,error}=await supabase.from("crm_driver_assignments")
   .select("id,dealership_id,driver_name,driver_mobile,departure_at,notice_due_at,notice_status,notice_called_at,assignment_status,crm_appointments(id,dealership_id,customer_name,mobile,appointment_at,booking_reference,pickup_address,vehicle_registration_number)")
   .eq("dealership_id",dealer).order("departure_at",{ascending:true}).range(offset,offset+499);
  if(error)throw new Error("Unable to load driver assignments.");
  items.push(...(data??[]) as unknown as DriverItem[]);
  if((data??[]).length<500)break;
 }
 // Resolve vehicle metadata using the same conservative dealership-scoped
 // rules as Appointments. Never assume a vehicle from mobile number alone.
 const phones=new Set<string>();
 for(const booking of bookings){
  const number=normalizedPhone(booking.mobile);
  if(!number)continue;
  phones.add(booking.mobile.trim());phones.add(number);phones.add("91"+number);phones.add("+91"+number);
 }
 const prospects:AppointmentVehicleSource[]=[];
 const phoneList=[...phones];
 for(let index=0;index<phoneList.length;index+=100){
  const {data,error}=await supabase.from("campaign_prospects")
   .select("mobile,customer_name,registration_number,vehicle_model,service_type")
   .eq("dealership_id",dealer).in("mobile",phoneList.slice(index,index+100)).limit(1000);
  if(error)throw new Error("Unable to load pickup vehicle details.");
  prospects.push(...(data??[]) as AppointmentVehicleSource[]);
 }
 const registrationNumbers=[...new Set(bookings.map(b=>b.vehicle_registration_number?.trim()).filter((v):v is string=>Boolean(v)))];
 for(let index=0;index<registrationNumbers.length;index+=100){
  const {data,error}=await supabase.from("campaign_prospects")
   .select("mobile,customer_name,registration_number,vehicle_model,service_type")
   .eq("dealership_id",dealer).in("registration_number",registrationNumbers.slice(index,index+100)).limit(1000);
  if(error)throw new Error("Unable to load pickup registration details.");
  prospects.push(...(data??[]) as AppointmentVehicleSource[]);
 }
 // Historical bookings have no registration number and cannot be matched
 // to campaign customers by phone. Offer an explicit, dealership-scoped lookup
 // for authorized staff rather than guessing the customer's vehicle.
 const canLinkVehicle=["super_admin","dealership_manager"].includes(membership.role);
 let vehicleOptions:{registration_number:string;vehicle_model:string;service_type:string;customer_name:string}[]=[];
 if(canLinkVehicle){
  const {data,error}=await supabase.from("campaign_prospects")
   .select("registration_number,vehicle_model,service_type,customer_name")
   .eq("dealership_id",dealer).not("registration_number","is",null)
   .order("registration_number",{ascending:true}).limit(2000);
  if(error)throw new Error("Unable to load dealership vehicle options.");
  const options=new Map<string,(typeof vehicleOptions)[number]>();
  for(const p of data??[]){
   const reg=String(p.registration_number??"").trim();
   if(!reg)continue;
   const normalized=reg.toUpperCase().replace(/[^A-Z0-9]/g,"");
   if(!options.has(normalized))options.set(normalized,{
    registration_number:reg,vehicle_model:p.vehicle_model??"—",
    service_type:p.service_type??"—",customer_name:p.customer_name??"—"
   });
  }
  vehicleOptions=[...options.values()];
 }
 // The pickup queue includes historical assigned appointments, even when they
 // are outside the current/future booking query. Resolve those exact records
 // too; never fall back to the driver/customer's shared phone number.
 const allAppointmentRows=new Map<string,PickupOption>();
 for(const booking of bookings)allAppointmentRows.set(booking.id,booking);
 for(const item of items){
  const linked=item.crm_appointments;
  if(!linked?.id||linked.dealership_id!==dealer)continue;
  if(!allAppointmentRows.has(linked.id))allAppointmentRows.set(linked.id,linked);
 }
 const linkedAppointments=[...allAppointmentRows.values()];
 // Explicit registration lookup must cover ALL linked appointments, not only
 // current unassigned pickup bookings; normalise the registration in JS.
 const additionalRegistrations=[...new Set(linkedAppointments.map(a=>a.vehicle_registration_number?.trim()).filter((x):x is string=>Boolean(x)))];
 const knownRegistrations=new Set(registrationNumbers.map(x=>x.toUpperCase().replace(/[^A-Z0-9]/g,"")));
 const missingRegistrations=additionalRegistrations.filter(x=>!knownRegistrations.has(x.toUpperCase().replace(/[^A-Z0-9]/g,"")));
 for(let i=0;i<missingRegistrations.length;i+=100){
  const {data,error}=await supabase.from("campaign_prospects")
   .select("mobile,customer_name,registration_number,vehicle_model,service_type")
   .eq("dealership_id",dealer).in("registration_number",missingRegistrations.slice(i,i+100)).limit(1000);
  if(error)throw new Error("Unable to load assigned pickup registration details.");
  prospects.push(...(data??[]) as AppointmentVehicleSource[]);
 }
 const verifiedBookingVehicles=await loadAppointmentCallVehicles(supabase,linkedAppointments.map(a=>({id:a.id,dealership_id:dealer,booking_reference:a.booking_reference})));
 const vehicleByAppointment=Object.fromEntries(linkedAppointments.map(booking=>[
  booking.id,mergeLinkedAppointmentVehicle(appointmentVehicleData(booking,prospects),verifiedBookingVehicles.get(booking.id))
 ]));
 return <DriverDashboard items={items} bookings={bookings} dealer={dealer} vehicleByAppointment={vehicleByAppointment} canLinkVehicle={canLinkVehicle} vehicleOptions={vehicleOptions}/>;
}
