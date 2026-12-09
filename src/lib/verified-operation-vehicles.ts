import "server-only";
import type {SupabaseClient} from "@supabase/supabase-js";
import {callRecipientKey,loadCallRecipientDetails} from "@/lib/sarvam/call-recipient-details";

type RawCall={
 id:string;dealership_id:string;sarvam_campaign_id:string|null;dialed_number:string|null;
 output_variables:unknown;
};
export type VerifiedVehicle={vehicle_number:string;vehicle_model:string;service_type:string};
export const EMPTY_VEHICLE:VerifiedVehicle={vehicle_number:"—",vehicle_model:"—",service_type:"—"};
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const regKey=(v:unknown)=>str(v).toUpperCase().replace(/[^A-Z0-9]/g,"");
const clean=(v:unknown)=>str(v)||"—";
const varsFor=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const validRef=(v:unknown)=>str(v).length>0;

/** Resolve verified campaign-recipient data or explicit call output fields.
 * A phone number or customer name alone never selects a vehicle.
 */
export async function resolveVerifiedCallVehicles(supabase:SupabaseClient, calls:RawCall[]):Promise<Map<string,VerifiedVehicle>>{
 const result=new Map<string,VerifiedVehicle>();
 if(!calls.length)return result;
 const verified=await loadCallRecipientDetails(supabase,calls);
 // A registration from a hashed recipient roster or direct call output is
 // authoritative enough to look up a model within the same dealership.
 const keys=new Map<string,Set<string>>();
 for(const call of calls){
  const recipient=verified.get(callRecipientKey(call));
  const vars=varsFor(call.output_variables);
  const rosterReg=regKey(recipient?.registration_number);
  const callReg=regKey(vars.registration_number||vars.vehicle_registration_number);
  // Contradictory identifiers must not be silently reconciled.
  if(rosterReg&&callReg&&rosterReg!==callReg)continue;
  const registration=rosterReg||callReg;
  if(!registration)continue;
  const set=keys.get(call.dealership_id)??new Set<string>();
  set.add(registration);keys.set(call.dealership_id,set);
 }
 const candidates=new Map<string,Array<{registration_number:string|null;vehicle_model:string|null;service_type:string|null}>>();
 // Dealer filters are essential; matching plates from different dealerships
 // are not cross-tenant evidence. Paginate beyond PostgREST's default cap.
 for(const [dealer,registrations] of keys){
  if(!registrations.size)continue;
  for(let offset=0;offset<5000;offset+=500){
   const {data,error}=await supabase.from("campaign_prospects")
    .select("registration_number,vehicle_model,service_type")
    .eq("dealership_id",dealer).order("id").range(offset,offset+499);
   if(error)throw new Error("Unable to verify linked vehicle models.");
   for(const p of data??[]){
    const key=regKey(p.registration_number);
    if(!registrations.has(key))continue;
    const scoped=dealer+"|"+key;
    const list=candidates.get(scoped)??[];
    list.push(p);candidates.set(scoped,list);
   }
   if((data??[]).length<500)break;
  }
 }
 for(const call of calls){
  const recipient=verified.get(callRecipientKey(call));
  const vars=varsFor(call.output_variables);
  const rosterReg=regKey(recipient?.registration_number);
  const callReg=regKey(vars.registration_number||vars.vehicle_registration_number);
  if(rosterReg&&callReg&&rosterReg!==callReg)continue;
  const registration=rosterReg||callReg;
  if(!registration)continue;
  const records=candidates.get(call.dealership_id+"|"+registration)??[];
  const distinct=(field:"vehicle_model"|"service_type")=>{
   const values=[...new Set(records.map(r=>str(r[field])).filter(Boolean))];
   return values.length===1?values[0]:"";
  };
  const rosterModel=str(recipient?.vehicle_model),modelVar=str(vars.vehicle_model);
  const rosterService=str(recipient?.service_type),serviceVar=str(vars.service_type);
  // When verified metadata conflicts with live call output, show no model.
  const model=rosterModel&&modelVar&&rosterModel.toLowerCase()!==modelVar.toLowerCase()?"":rosterModel||modelVar||distinct("vehicle_model");
  const service=rosterService&&serviceVar&&rosterService.toLowerCase()!==serviceVar.toLowerCase()?"":rosterService||serviceVar||distinct("service_type");
  result.set(call.id,{vehicle_number:clean(recipient?.registration_number||vars.registration_number||vars.vehicle_registration_number),vehicle_model:model||"—",service_type:service||"—"});
 }
 return result;
}
/** Only one unambiguous vehicle across exact call references may be displayed. */
export function uniqueLinkedVehicle(calls:RawCall[],known:Map<string,VerifiedVehicle>):VerifiedVehicle|undefined{
 const resolved=calls.map(c=>known.get(c.id)).filter((v):v is VerifiedVehicle=>!!v&&v.vehicle_number!=="—");
 if(!resolved.length)return undefined;
 const regs=new Set(resolved.map(v=>regKey(v.vehicle_number)));
 if(regs.size!==1)return undefined;
 const field=(key:"vehicle_model"|"service_type")=>{
  const values=[...new Set(resolved.map(v=>v[key]).filter(v=>v!=="—"))];
  return values.length===1?values[0]:"—";
 };
 return {vehicle_number:resolved[0].vehicle_number,vehicle_model:field("vehicle_model"),service_type:field("service_type")};
}
export type {RawCall as VerifiedCallRecord};

/** Match AI-created appointments only by the exact saved booking reference
 * inside the originating call output, within the authenticated dealership.
 * A coincident phone/name match is not evidence of booking ownership.
 */
export async function loadAppointmentCallVehicles(
 supabase:SupabaseClient,
 appointments:Array<{id:string;dealership_id:string;booking_reference?:string|null}>
):Promise<Map<string,VerifiedVehicle>>{
 const result=new Map<string,VerifiedVehicle>();
 const dealers=new Map<string,Set<string>>();
 for(const a of appointments){
  if(!validRef(a.booking_reference))continue;
  const refs=dealers.get(a.dealership_id)??new Set<string>();
  refs.add(str(a.booking_reference));dealers.set(a.dealership_id,refs);
 }
 for(const [dealer,refs] of dealers){
  const matching:RawCall[]=[];
  for(let offset=0;offset<5000;offset+=500){
   const {data,error}=await supabase.from("voice_call_records")
    .select("id,dealership_id,sarvam_campaign_id,dialed_number,output_variables")
    .eq("dealership_id",dealer).not("output_variables","is",null)
    .order("id").range(offset,offset+499);
   if(error)throw new Error("Unable to read linked booking call records.");
   for(const call of data??[]){
    const reference=str(varsFor(call.output_variables).booking_reference);
    if(reference&&refs.has(reference))matching.push(call);
   }
   if((data??[]).length<500)break;
  }
  const verified=await resolveVerifiedCallVehicles(supabase,matching);
  const grouped=new Map<string,RawCall[]>();
  for(const call of matching){
   const ref=str(varsFor(call.output_variables).booking_reference);
   const rows=grouped.get(ref)??[];rows.push(call);grouped.set(ref,rows);
  }
  for(const appointment of appointments){
   if(appointment.dealership_id!==dealer||!appointment.booking_reference)continue;
   const linked=uniqueLinkedVehicle(grouped.get(appointment.booking_reference)??[],verified);
   if(linked)result.set(appointment.id,linked);
  }
 }
 return result;
}
/** Preserve an explicit, staff-verified registration and enrich only a
 * matching call-derived vehicle; never replace it with a contradictory plate.
 */
export function mergeLinkedAppointmentVehicle(
 existing:VerifiedVehicle, linked:VerifiedVehicle|undefined
):VerifiedVehicle{
 if(!linked)return existing;
 const current=regKey(existing.vehicle_number);
 const incoming=regKey(linked.vehicle_number);
 if(current&&incoming&&current!==incoming)return existing;
 return {
  vehicle_number:existing.vehicle_number!=="—"?existing.vehicle_number:linked.vehicle_number,
  vehicle_model:existing.vehicle_model!=="—"?existing.vehicle_model:linked.vehicle_model,
  service_type:existing.service_type!=="—"?existing.service_type:linked.service_type
 };
}
