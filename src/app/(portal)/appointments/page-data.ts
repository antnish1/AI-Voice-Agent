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
 const records:WorkflowRecord[]=[];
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
 let reminderQuery=supabase.from("crm_booking_reminders")
  .select("id,appointment_id,dealership_id,status,due_at,actual_contact_at,delivery_mode,dispatch_status,provider_outcome,sarvam_campaign_id,crm_appointments(id,customer_name,mobile,appointment_at,booking_reference,purpose,status)");
 if(!itUser)reminderQuery=reminderQuery.eq("dealership_id",dealer);
 const {data:reminders,error:remindersError}=await reminderQuery.order("due_at",{ascending:true}).limit(500);
 if(remindersError)throw new Error("Unable to load booking reminders.");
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
 let driversQuery=supabase.from("crm_driver_assignments")
  .select("appointment_id,dealership_id,assignment_status,driver_name,departure_at");
 if(!itUser)driversQuery=driversQuery.eq("dealership_id",dealer);
 const {data:driverAssignments,error:driversError}=await driversQuery.limit(5000);
 if(driversError)throw new Error("Unable to load driver assignment statuses.");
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
 const prospectsByDealer=new Map<string,typeof prospects>();
 for(const prospect of prospects){const list=prospectsByDealer.get(prospect.dealership_id)??[];list.push(prospect);prospectsByDealer.set(prospect.dealership_id,list);}
 const appointmentTable=Object.fromEntries(records.map(a=>{
  const kind=a.purpose?.toLowerCase().includes("pickup")?"pickup":"service";
  return [a.id,{
   ...mergeLinkedAppointmentVehicle(appointmentVehicleData(a,prospectsByDealer.get(a.dealership_id)??[]),verifiedBookingVehicles.get(a.id)),
   reminder_status:reminderLabel(remindersByAppointment.get(a.id)??[]),
   driver_status:driverLabel(kind,driversByAppointment.get(a.id)??[])
  }];
 }));
 const callSummaries:Record<string,import("../campaigns/campaign-call-records").CampaignCallRecord[]>={};
 const appointmentCampaignNumbers:Record<string,string>={};
 // Link calls to bookings by the provider's exact booking reference and dealership.
 // Never infer ownership from phone/name alone.
 const referenceMap=new Map<string,string[]>();
 for(const appointment of records){
  const ref=appointment.booking_reference?.trim();
  if(!ref)continue;
  const key=appointment.dealership_id+"|"+ref;
  referenceMap.set(key,[...(referenceMap.get(key)??[]),appointment.id]);
 }
 const matchedCalls=new Map<string,Array<{id:string;dealership_id:string;sarvam_campaign_id:string|null;dialed_number:string|null;status:string|null;human_status:string|null;started_at:string|null;attempted_at:string|null;ended_at:string|null;last_synced_at:string|null;duration_seconds:number|null;output_variables:unknown;transcript:unknown}>>();
 if(referenceMap.size){
  const dealers=[...new Set(records.filter(a=>a.booking_reference?.trim()).map(a=>a.dealership_id))];
  for(const scopedDealer of dealers){
   for(let offset=0;offset<5000;offset+=500){
    const {data,error}=await supabase.from("voice_call_records")
     .select("id,dealership_id,sarvam_campaign_id,dialed_number,status,human_status,started_at,attempted_at,ended_at,last_synced_at,duration_seconds,output_variables,transcript")
     .eq("dealership_id",scopedDealer).not("output_variables","is",null).order("id").range(offset,offset+499);
    if(error)throw new Error("Unable to load verified appointment call summaries.");
    for(const call of data??[]){
     const vars=call.output_variables&&typeof call.output_variables==="object"&&!Array.isArray(call.output_variables)?call.output_variables as Record<string,unknown>:{};
     const ref=typeof vars.booking_reference==="string"?vars.booking_reference.trim():"";
     const ids=referenceMap.get(scopedDealer+"|"+ref);
     if(!ref||!ids)continue;
     for(const id of ids)matchedCalls.set(id,[...(matchedCalls.get(id)??[]),call]);
    }
    if((data??[]).length<500)break;
   }
  }
 }
 const stringValue=(v:unknown)=>typeof v==="string"?v.trim():"";
 for(const appointment of records){
  const matched=matchedCalls.get(appointment.id)??[];
  if(!matched.length)continue;
  const ids=new Set(matched.map(c=>c.sarvam_campaign_id).filter(Boolean));
  // A campaign identifier is shown only when verified booking-reference calls agree.
  if(ids.size===1)appointmentCampaignNumbers[appointment.id]=[...ids][0] as string;
  const phones=new Set(matched.map(c=>(c.dialed_number??"").replace(/\\D/g,"").slice(-10)).filter(Boolean));
  // Include retries from the same verified provider campaign/phone only.
  const relevant=matched.filter(c=>ids.has(c.sarvam_campaign_id)&&phones.has((c.dialed_number??"").replace(/\\D/g,"").slice(-10)));
  const detail=appointmentTable[appointment.id];
  callSummaries[appointment.id]=relevant.map(call=>{
   const vars=call.output_variables&&typeof call.output_variables==="object"&&!Array.isArray(call.output_variables)?call.output_variables as Record<string,unknown>:{};
   return {id:call.id,phone:call.dialed_number??appointment.mobile,name:appointment.customer_name,registration:detail?.vehicle_number??"—",model:detail?.vehicle_model??"—",service:detail?.service_type??"—",status:call.status??"unknown",humanStatus:call.human_status==="human"?"human":call.human_status==="voicemail"?"voicemail":"unknown",category:stringValue(vars.call_disposition),reportingDate:call.started_at??call.attempted_at??call.ended_at??call.last_synced_at,reportingSource:call.started_at?"started":call.attempted_at?"attempted":call.ended_at?"ended":"synced",duration:call.duration_seconds,summary:stringValue(vars.call_summary),nextAction:stringValue(vars.next_sales_followup_action),transcript:call.transcript,appointment:true};
  });
 }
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
 return {dealer,dealershipName:membership.dealerships?.name??"Your dealership",dealershipNames,itUser,manage,records,appointmentTable,callSummaries,appointmentCampaignNumbers,vehicleOptions,reminders:(reminders??[]) as unknown as ReminderItem[],canPrepare:canPrepare(membership.role),appointmentDrivers};
}
