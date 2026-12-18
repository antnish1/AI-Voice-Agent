import "server-only";
import {type ReminderItem} from "../booking-operations";
import {CRM_LIVE_RECORDS_SINCE} from "@/lib/crm-live-records";
import {requireMembership,canPrepare} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";
import {type WorkflowRecord} from "../workflow-manager";

import {appointmentVehicleData,normalizedPhone,reminderLabel,driverLabel,type AppointmentVehicleSource} from "@/lib/appointment-table-data";
import {loadAppointmentCallVehicles,mergeLinkedAppointmentVehicle} from "@/lib/verified-operation-vehicles";

export async function loadPageData(){
 const {supabase,membership,user,memberships}=await requireMembership();
 if(!membership)return null;
 const dealer=membership.dealership_id;
 const itUser=isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
 // Appointment records, not generated slot inventory, are the booking source of truth.
 // Pages are explicit so the standard PostgREST 1000-row limit does not hide bookings.
 const recordsPromise=(async()=>{const records:WorkflowRecord[]=[];
 for(let offset=0;offset<5000;offset+=500){
  let query=supabase.from("crm_appointments").select("*").gte("created_at",CRM_LIVE_RECORDS_SINCE);
  if(!itUser)query=query.eq("dealership_id",dealer);
  const {data,error}=await query
   .order("appointment_at",{ascending:false})
   .range(offset,offset+499);
  if(error)throw new Error("Unable to load appointment records.");
  records.push(...(data??[]) as WorkflowRecord[]);
  if((data??[]).length<500)break;
 }
 return records;})();
 let reminderQuery=supabase.from("crm_booking_reminders")
  .select("id,appointment_id,dealership_id,status,due_at,actual_contact_at,delivery_mode,dispatch_status,provider_outcome,sarvam_campaign_id,crm_appointments(id,customer_name,mobile,appointment_at,booking_reference,purpose,status)");
 if(!itUser)reminderQuery=reminderQuery.eq("dealership_id",dealer);
 const remindersPromise=reminderQuery.order("due_at",{ascending:true}).limit(500);
 const driversQuery=supabase.from("crm_driver_assignments")
  .select("appointment_id,dealership_id,assignment_status,driver_name,departure_at");
 const assignmentsPromise=(itUser?driversQuery:driversQuery.eq("dealership_id",dealer)).limit(5000);
 const [records,reminderResult,assignmentResult]=await Promise.all([recordsPromise,remindersPromise,assignmentsPromise]);
 const {data:reminders,error:remindersError}=reminderResult;
 if(remindersError)throw new Error("Unable to load booking reminders.");
 const {data:driverAssignments,error:driversError}=assignmentResult;
 if(driversError)throw new Error("Unable to load driver assignment statuses.");
 // Only resolve metadata within the user's dealership. Phone-only matches are
 // never used to select a vehicle: the helper also requires an exact name and
 // a single distinct registration (or an explicit registration on the booking).
 const mobileVariants=new Set<string>();
 for(const appointment of records){
  const digits=normalizedPhone(appointment.mobile);
  if(!digits)continue;
  mobileVariants.add(appointment.mobile.trim());
  mobileVariants.add(digits);
  mobileVariants.add("91"+digits);
  mobileVariants.add("+91"+digits);
 }
 const prospects:(AppointmentVehicleSource&{dealership_id:string})[]=[];
 const phones=[...mobileVariants];
 for(let i=0;i<phones.length;i+=100){
  let query=supabase.from("campaign_prospects")
   .select("dealership_id,mobile,customer_name,registration_number,vehicle_model,service_type");
  if(!itUser)query=query.eq("dealership_id",dealer);
  const {data,error}=await query.in("mobile",phones.slice(i,i+100)).limit(1000);
  if(error)throw new Error("Unable to load appointment vehicle details.");
  prospects.push(...(data??[]) as (AppointmentVehicleSource&{dealership_id:string})[]);
 }
 const registrations=[...new Set(records.map(r=>r.vehicle_registration_number?.trim()).filter((v):v is string=>Boolean(v)))];
 for(let i=0;i<registrations.length;i+=100){
  let query=supabase.from("campaign_prospects")
   .select("dealership_id,mobile,customer_name,registration_number,vehicle_model,service_type");
  if(!itUser)query=query.eq("dealership_id",dealer);
  const {data,error}=await query.in("registration_number",registrations.slice(i,i+100)).limit(1000);
  if(error)throw new Error("Unable to load appointment registration details.");
  prospects.push(...(data??[]) as (AppointmentVehicleSource&{dealership_id:string})[]);
 }
 // Only dealership-scoped, active assignments can supply a driver name.
 // For multiple assignments, use the latest planned departure; never infer from mobile.
 const appointmentDrivers:Record<string,string>={};
 const activeDriverRows=[...(driverAssignments??[])]
  .filter(a=>a.appointment_id&&a.assignment_status!=="cancelled"&&a.driver_name?.trim())
  .sort((a,b)=>new Date(b.departure_at).getTime()-new Date(a.departure_at).getTime());
 for(const assignment of activeDriverRows){
  if(!appointmentDrivers[assignment.appointment_id])appointmentDrivers[assignment.appointment_id]=assignment.driver_name.trim();
 }
 const remindersByAppointment=new Map<string,{status:string;due_at:string}[]>();
 for(const r of reminders??[]){
  const key=r.appointment_id;
  if(!key)continue;
  remindersByAppointment.set(key,[...(remindersByAppointment.get(key)??[]),{status:r.status,due_at:r.due_at}]);
 }
 const driversByAppointment=new Map<string,{assignment_status:string}[]>();
 for(const d of driverAssignments??[]){
  if(!d.appointment_id)continue;
  driversByAppointment.set(d.appointment_id,[...(driversByAppointment.get(d.appointment_id)??[]),{assignment_status:d.assignment_status}]);
 }
 const verifiedBookingVehicles=await loadAppointmentCallVehicles(supabase,records.map(a=>({id:a.id,dealership_id:a.dealership_id,booking_reference:a.booking_reference})));
 const prospectsByDealer=new Map<string,AppointmentVehicleSource[]>();
 for(const prospect of prospects){const existing=prospectsByDealer.get(prospect.dealership_id)??[];existing.push(prospect);prospectsByDealer.set(prospect.dealership_id,existing);}
 const appointmentTable=Object.fromEntries(records.map(a=>{
  const kind=a.purpose?.toLowerCase().includes("pickup")?"pickup":"service";
  return [a.id,{
   ...mergeLinkedAppointmentVehicle(appointmentVehicleData(a,prospectsByDealer.get(a.dealership_id)??[]),verifiedBookingVehicles.get(a.id)),
   reminder_status:reminderLabel(remindersByAppointment.get(a.id)??[]),
   driver_status:driverLabel(kind,driversByAppointment.get(a.id)??[])
  }];
 }));
 const {data:dealershipVehicles,error:vehicleOptionsError}=await supabase.from("campaign_prospects")
  .select("registration_number,vehicle_model,service_type,customer_name")
  .eq("dealership_id",dealer).not("registration_number","is",null).limit(2000);
 if(vehicleOptionsError)throw new Error("Unable to load dealership vehicle choices.");
 const vehicleOptions=[...new Map((dealershipVehicles??[]).filter(p=>p.registration_number).map(p=>[
  String(p.registration_number).toUpperCase().replace(/[^A-Z0-9]/g,""),
  {registration_number:String(p.registration_number),vehicle_model:p.vehicle_model??"—",service_type:p.service_type??"—",customer_name:p.customer_name??"—"}
 ])).values()].sort((a,b)=>a.registration_number.localeCompare(b.registration_number));
 const manage=["super_admin","dealership_manager"].includes(membership.role);
 let dealershipNames:Record<string,string>={};
 if(itUser){
  const {data:allDealers,error:dealersError}=await supabase.from("dealerships").select("id,name").limit(500);
  if(dealersError)throw new Error("Unable to load dealership names.");
  dealershipNames=Object.fromEntries((allDealers??[]).map(d=>[d.id,d.name]));
 }else dealershipNames[dealer]=membership.dealerships?.name??"Your dealership";
 return {dealer,dealershipName:membership.dealerships?.name??"Your dealership",dealershipNames,itUser,manage,records,appointmentTable,vehicleOptions,reminders:(reminders??[]) as unknown as ReminderItem[],canPrepare:canPrepare(membership.role),appointmentDrivers};
}
