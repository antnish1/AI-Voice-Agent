import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash,timingSafeEqual} from "node:crypto";
import ts from "typescript";

const source=readFileSync("src/app/api/voice/kia-sarvam/book/route.ts","utf8");
const migration=readFileSync("supabase/migrations/20261215093000_kia_confirmed_service_bookings.sql","utf8");
const settings=["VOICE_BOOKING_AGENT_KEY","VOICE_KIA_FOLLOWUP_DEALERSHIP_ID","VOICE_KIA_FOLLOWUP_ACTOR_ID","NEXT_PUBLIC_SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY"];
function load(stubs){
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 Function("require","module","exports",js)((name)=>{if(!(name in stubs))throw Error("Unexpected "+name);return stubs[name]},mod,mod.exports);
 return mod.exports;
}
async function withEnv(run){
 const old=Object.fromEntries(settings.map(k=>[k,process.env[k]]));
 Object.assign(process.env,{
  VOICE_BOOKING_AGENT_KEY:"synthetic-key-with-adequate-length-to-authenticate-tests",
  VOICE_KIA_FOLLOWUP_DEALERSHIP_ID:"11111111-1111-4111-8111-111111111111",
  VOICE_KIA_FOLLOWUP_ACTOR_ID:"22222222-2222-4222-8222-222222222222",
  NEXT_PUBLIC_SUPABASE_URL:"https://example.invalid",
  SUPABASE_SERVICE_ROLE_KEY:"synthetic-test-key"
 });
 try{return await run();}finally{for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;}
}
function mockDb({suppressed=false,registered=false,bookingFails=false,duplicate=false}={}){
 const stats={calls:0,params:null};
 function from(table){
  const self={
   select(){return self},eq(){return self},in(){return self},
   maybeSingle:async()=>({data:table==="dealerships"?{name:"Frontier Kia",is_active:true}:{role:"management"},error:null}),
   limit:async()=>({data:table==="customers"?(registered?[{id:"customer",name:"Synthetic User",consent_status:"consented",do_not_call:false}]:[]):table==="crm_contact_suppressions"?(suppressed?[{id:"suppressed"}]:[]):[],error:null})
  };
  return self;
 }
 const rpc=async(name,p)=>{stats.calls++;stats.params=p;
  if(name!=="frontvox_confirm_kia_service_booking")throw Error("Wrong booking function");
  if(bookingFails)return{data:null,error:{message:"VALIDATION_ERROR"}};
  return{data:[{appointment_id:"12345678-aaaa-4444-8888-000000000001",booking_reference:"12345",appointment_status:"confirmed",appointment_at:p.p_slot_at,duplicate_request:duplicate}],error:null};
 };
 return{stats,client:{from,rpc}};
}
function api(db){
 const normalizePhone=(v)=>/^[6-9]\d{9}$/.test(v)?"+91"+v:/^91[6-9]\d{9}$/.test(v)?"+"+v:/^\+91[6-9]\d{9}$/.test(v)?v:null;
 return load({
  "@supabase/supabase-js":{createClient:()=>db.client},
  "node:crypto":{createHash,timingSafeEqual},
  "@/lib/sarvam/recipient-validation":{normalizePhone},
  "@/lib/voice-pickup-address":{assemblePickupAddress:(premise,locality,city)=>premise&&locality&&city?[premise,locality,city].join(", "):null}
 });
}
const input={
 customer_name:"Synthetic User",mobile:"8888888888",vehicle_registration_number:"MP20BB5656",
 appointment_date:"2030-12-17",appointment_time:"02:30",kind:"pickup",
 customer_approved:true,customer_approval_statement:"हाँ, बुक कर दो",
 pickup_premise:"House 502",pickup_locality:"Sector 7",pickup_city:"Gurugram",drop_same_as_pickup_confirmed:true
};
function req(v){return new Request("https://example.invalid/api/voice/kia-sarvam/book",
 {method:"POST",headers:{"content-type":"application/json","x-agent-booking-key":process.env.VOICE_BOOKING_AGENT_KEY},body:JSON.stringify(v)});}

test("KIA confirms booking for a consenting new customer without existing CRM record or slot inventory",()=>withEnv(async()=>{
 const db=mockDb(),rt=api(db),out=await (await rt.POST(req(input))).json();
 assert.equal(out.crm_success,true);assert.equal(out.booking_confirmed,true);assert.equal(out.booked,true);
 assert.equal(out.appointment_status,"confirmed");assert.equal(out.booking_reference,"12345");
 assert.equal(out.driver_assigned,false);assert.equal(db.stats.calls,1);
 assert.equal(db.stats.params.p_mobile,"+918888888888");
 assert.equal(db.stats.params.p_vehicle_registration,"MP20BB5656");
 assert.equal(db.stats.params.p_kind,"pickup");
 assert.equal(db.stats.params.p_slot_at,"2030-12-16T21:00:00.000Z");
 assert.match(db.stats.params.p_pickup_address,/Sector 7/);
 assert.match(out.message_to_agent,/बुकिंग कन्फर्म/);
}));
test("KIA confirmed booking retry returns original reference without duplicate promise",()=>withEnv(async()=>{
 const db=mockDb({duplicate:true}),rt=api(db),out=await (await rt.POST(req(input))).json();
 assert.equal(out.booked,true);assert.equal(out.duplicate_request,true);
 assert.match(out.message_to_agent,/ORIGINAL appointment time/);
}));
test("suppressed customers cannot be booked despite unlimited capacity policy",()=>withEnv(async()=>{
 const db=mockDb({suppressed:true}),rt=api(db),out=await (await rt.POST(req(input))).json();
 assert.equal(out.booked,false);assert.equal(out.error_code,"CUSTOMER_DO_NOT_CALL");
 assert.equal(db.stats.calls,0);
}));
test("customer consent and real CRM reference cannot be bypassed",()=>withEnv(async()=>{
 const db=mockDb(),rt=api(db),out=await (await rt.POST(req({...input,customer_approved:false,customer_approval_statement:"हाँ, आवाज आ रही है"}))).json();
 assert.equal(out.booked,false);assert.equal(db.stats.calls,0);
 const fail=mockDb({bookingFails:true});
 const rejected=await (await api(fail).POST(req(input))).json();
 assert.equal(rejected.booked,false);assert.equal(rejected.booking_confirmed,false);
 assert.equal(rejected.crm_success,false);
}));
test("KIA database confirmation is service-role scoped, atomically deduplicated and does not assign a driver",()=>{
 assert.match(migration,/grant execute on function public\.frontvox_confirm_kia_service_booking/);
 assert.match(migration,/from public,anon,authenticated/);
 assert.match(migration,/pg_advisory_xact_lock/);
 assert.match(migration,/crm_booking_reference_five_digit_seq/);
 assert.match(migration,/status='confirmed'|['"]confirmed['"]/);
 assert.match(migration,/status,workshop_confirmed,notes/);
 assert.match(migration,/driver allocation pending/i);
 assert.doesNotMatch(migration,/disable trigger|drop policy|truncate/i);
});
