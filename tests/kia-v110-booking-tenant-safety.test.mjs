import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import {timingSafeEqual} from "node:crypto";

const read=(path)=>readFileSync(path,"utf8");
const booking=read("src/app/api/voice/appointments/route.ts");
const wrapper=read("src/app/api/voice/kia-sarvam/book/route.ts");
const callback=read("src/app/api/voice/kia-sarvam/advisor-callback/route.ts");
const context=read("src/app/api/voice/customer-context/route.ts");
const kiaContext=read("src/app/api/voice/kia-sarvam/customer-context/route.ts");
const availability=read("src/app/api/voice/kia-sarvam/availability/route.ts");
const migration=read("supabase/migrations/20261215080000_kia_voice_booking_actor_scope.sql");

function loadRoute(source,stubs){
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 Function("require","module","exports",js)((name)=>{if(!(name in stubs))throw new Error("Unexpected dependency "+name);return stubs[name]},mod,mod.exports);
 return mod.exports;
}

test("the original MG booking routes remain MG-bound and the new KIA endpoints select KIA server-side",()=>{
 assert.match(booking,/bookAppointmentForTenant\(request,"mg"\)/);
 assert.match(booking,/getAvailabilityForTenant\(request,"mg"\)/);
 assert.match(booking,/tenant==="kia"\?process\.env\.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID/);
 assert.match(booking,/tenant==="kia"\?process\.env\.VOICE_KIA_FOLLOWUP_ACTOR_ID/);
 assert.match(wrapper,/bookAppointmentForTenant\(forwarded,"kia"\)/);
 assert.match(context,/getCustomerContextForTenant\(request,"mg"\)/);
 assert.match(kiaContext,/getCustomerContextForTenant\(request,"kia"\)/);
 assert.match(availability,/getAvailabilityForTenant\(request,"kia"\)/);
 assert.doesNotMatch(wrapper,/VOICE_BOOKING_DEALERSHIP_ID/);
});

test("KIA booking refuses missing test customer phone before any DB write",async()=>{
 let booked=0,dbUsed=0;
 const rt=loadRoute(wrapper,{
  "@/app/api/voice/appointments/route":{bookAppointmentForTenant:async()=>{booked++;throw new Error("Must not book")}},
  "@/lib/sarvam-crm-response":{sarvamCrmResult:async r=>r},
  "@/lib/voice-booking-intent":{checkCustomerBookingDate:()=>({valid:true,weekday:"Tuesday"})},
  "@supabase/supabase-js":{createClient:()=>{dbUsed++;throw new Error("Must not open DB")}},
  "@/lib/sarvam/recipient-validation":{normalizePhone:(v)=>/^[6-9]\\d{9}$/.test(v)?"+91"+v:/^\\+91[6-9]\\d{9}$/.test(v)?v:null}
 });
 const r=await rt.POST(new Request("https://localhost/api/voice/kia-sarvam/book",{method:"POST",
  headers:{"content-type":"application/json"},body:JSON.stringify({mobile:"",customer_name:"Sample User",appointment_date:"2026-12-16",customer_date_phrase:"tomorrow"})}));
 const data=await r.json();
 assert.equal(r.status,200);
 assert.equal(data.crm_success,false);
 assert.equal(data.booked,false);
 assert.equal(data.error_code,"VERIFIED_CUSTOMER_PHONE_REQUIRED");
 assert.equal(booked,0);
 assert.equal(dbUsed,0);
});

test("KIA staff-callback rejects missing phone with no false CRM confirmation",async()=>{
 const previous=Object.fromEntries(["VOICE_BOOKING_AGENT_KEY","VOICE_KIA_FOLLOWUP_DEALERSHIP_ID","VOICE_KIA_FOLLOWUP_ACTOR_ID","NEXT_PUBLIC_SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY"].map(k=>[k,process.env[k]]));
 try{
  process.env.VOICE_BOOKING_AGENT_KEY="synthetic-test-key-for-no-network-calls";
  process.env.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID="11111111-1111-4111-8111-111111111111";
  process.env.VOICE_KIA_FOLLOWUP_ACTOR_ID="22222222-2222-4222-8222-222222222222";
  process.env.NEXT_PUBLIC_SUPABASE_URL="https://example.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY="synthetic-test-not-real";
  let dbUsed=0;
  const rt=loadRoute(callback,{
   "next/server":{NextResponse:{json:(body,{status})=>Response.json(body,{status})}},
   "@supabase/supabase-js":{createClient:()=>{dbUsed++;throw new Error("No DB should be accessed")}},
   "node:crypto":{timingSafeEqual},
   "@/lib/sarvam/recipient-validation":{normalizePhone:(v)=>/^[6-9]\\d{9}$/.test(v)?"+91"+v:/^\\+91[6-9]\\d{9}$/.test(v)?v:null}
  });
  const r=await rt.POST(new Request("https://localhost/api/voice/kia-sarvam/advisor-callback",{method:"POST",
   headers:{"content-type":"application/json","x-agent-booking-key":process.env.VOICE_BOOKING_AGENT_KEY},
   body:JSON.stringify({customer_name:"Sample User",mobile:"",reason:"Please arrange a service-advisor callback",department:"service_advisor"})}));
  const data=await r.json();
  assert.equal(data.crm_success,false);
  assert.equal(data.callback_recorded,false);
  assert.equal(data.error_code,"VERIFIED_CUSTOMER_PHONE_REQUIRED");
  assert.equal(dbUsed,0);
 }finally{
  for(const [k,v] of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v;
 }
});

test("KIA callback cannot promise a booking and uses a KIA-only staff task",()=>{
 assert.match(callback,/VOICE_KIA_FOLLOWUP_DEALERSHIP_ID/);
 assert.match(callback,/VOICE_KIA_FOLLOWUP_ACTOR_ID/);
 assert.match(callback,/callback_mode:"human"/);
 assert.match(callback,/ai_dispatch_status:"none"/);
 assert.match(callback,/KIA_CUSTOMER_NOT_VERIFIED/);
 assert.match(callback,/CUSTOMER_DO_NOT_CALL/);
 assert.match(callback,/callback_recorded:true,callback_id:/);
 assert.doesNotMatch(callback,/VOICE_BOOKING_DEALERSHIP_ID/);
});

test("only the active KIA tenant gets a service-role-gated management booking permission",()=>{
 assert.equal(migration.match(/current_setting\('request\.jwt\.claim\.role',true\)='service_role'/g)?.length,2);
 assert.equal(migration.match(/m\.role='management'/g)?.length,2);
 assert.equal(migration.match(/name='Frontier Kia' and is_active=true/g)?.length,2);
 assert.match(migration,/POSSIBLE_LEGACY_BOOKING/);
 assert.match(migration,/VEHICLE_ACTIVE_BOOKING_EXISTS/);
 assert.match(migration,/UNAUTHORIZED_BOOKING_ACTOR/);
 assert.doesNotMatch(migration,/cc0ea652|a5e3b4ad/i);
});


test("KIA booking normalizes valid ten-digit Playground mobile before CRM verification and forwarded booking",async()=>{
 const previous=Object.fromEntries(["VOICE_KIA_FOLLOWUP_DEALERSHIP_ID","VOICE_KIA_FOLLOWUP_ACTOR_ID","NEXT_PUBLIC_SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY"].map(k=>[k,process.env[k]]));
 try{
  process.env.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID="11111111-1111-4111-8111-111111111111";
  process.env.VOICE_KIA_FOLLOWUP_ACTOR_ID="22222222-2222-4222-8222-222222222222";
  process.env.NEXT_PUBLIC_SUPABASE_URL="https://example.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY="synthetic-test-not-real";
  let forwarded=null,queried=null;
  const mk=(table)=>({
   select(){return this},eq(){return this},
   maybeSingle:async()=>({data:table==="dealerships"?{name:"Frontier Kia",is_active:true}:{user_id:process.env.VOICE_KIA_FOLLOWUP_ACTOR_ID,role:"management"}}),
   in(field,values){if(table==="customers")queried=values;return this},
   limit:async()=>({data:table==="customers"?[{id:"synthetic",do_not_call:false,consent_status:"consented"}]:[]})
  });
  const norm=(s)=>/^[6-9]\d{9}$/.test(s)?"+91"+s:/^\+91[6-9]\d{9}$/.test(s)?s:null;
  const rt=loadRoute(wrapper,{
   "@/app/api/voice/appointments/route":{bookAppointmentForTenant:async(req,tenant)=>{forwarded={tenant,body:await req.json()};return Response.json({ok:true,booked:true,booking_reference:"12345"})}},
   "@/lib/sarvam-crm-response":{sarvamCrmResult:async r=>r},
   "@/lib/voice-booking-intent":{checkCustomerBookingDate:()=>({valid:true,weekday:"Tuesday"})},
   "@supabase/supabase-js":{createClient:()=>({from:mk})},
   "@/lib/sarvam/recipient-validation":{normalizePhone:norm}
  });
  const resp=await rt.POST(new Request("https://example.invalid/api/voice/kia-sarvam/book",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({
   mobile:"9873288509",customer_name:"Synthetic User",vehicle_registration_number:"AB12CD3456",
   appointment_date:"2026-12-16",appointment_time:"12:00",customer_date_phrase:"16 December"
  })}));
  assert.equal(resp.status,200);
  assert.equal((await resp.json()).booked,true);
  assert.equal(forwarded.tenant,"kia");
  assert.equal(forwarded.body.mobile,"+919873288509");
  assert.deepEqual(queried,["+919873288509","919873288509","9873288509"]);
 }finally{
  for(const [k,v] of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v;
 }
});

test("KIA callback safely normalizes a ten-digit Indian mobile but never invents a missing one",()=>{
 assert.match(callback,/normalizePhone\(asText\(b\.mobile\)\)/);
 assert.match(callback,/!mobile\|\|!/);
 assert.match(callback,/KIA_CUSTOMER_NOT_VERIFIED/);
 assert.match(callback,/CUSTOMER_DO_NOT_CALL/);
});
