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
 assert.match(wrapper,/frontvox_confirm_kia_service_booking/);
 assert.match(wrapper,/booking_confirmed:true/);
 assert.doesNotMatch(wrapper,/bookAppointmentForTenant\(/);
 assert.match(context,/getCustomerContextForTenant\(request,"mg"\)/);
 assert.match(kiaContext,/getCustomerContextForTenant\(request,"kia"\)/);
 assert.match(availability,/getAvailabilityForTenant\(request,"kia"\)/);
 assert.doesNotMatch(wrapper,/VOICE_BOOKING_DEALERSHIP_ID/);
});

test("KIA appointment intake rejects missing mobile before opening CRM or creating any request",async()=>{
 const prior=process.env.VOICE_BOOKING_AGENT_KEY;
 process.env.VOICE_BOOKING_AGENT_KEY="synthetic-test-key-for-no-network-calls";
 try{
  let dbUsed=0;
  const rt=loadRoute(wrapper,{
   "node:crypto":{createHash:()=>{throw Error("Not needed")},timingSafeEqual},
   "@/lib/sarvam/recipient-validation":{normalizePhone:()=>null},
   "@/lib/voice-booking-intent":{checkCustomerBookingDate:()=>({valid:true})},
   "@/lib/voice-pickup-address":{assemblePickupAddress:()=>null},
   "@supabase/supabase-js":{createClient:()=>{dbUsed++;throw new Error("Must not open DB")}}
  });
  const r=await rt.POST(new Request("https://localhost/api/voice/kia-sarvam/book",{method:"POST",
   headers:{"content-type":"application/json","x-agent-booking-key":process.env.VOICE_BOOKING_AGENT_KEY},
   body:JSON.stringify({mobile:"",customer_name:"Sample User",appointment_date:"2026-12-16",customer_date_phrase:"tomorrow"})}));
  const data=await r.json();
  assert.equal(r.status,200);
  assert.equal(data.crm_success,false);
  assert.equal(data.request_recorded,false);
  assert.equal(data.error_code,"VERIFIED_CUSTOMER_REQUIRED");
  assert.equal(dbUsed,0);
 }finally{
  if(prior===undefined)delete process.env.VOICE_BOOKING_AGENT_KEY;
  else process.env.VOICE_BOOKING_AGENT_KEY=prior;
 }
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
   "node:crypto":{timingSafeEqual}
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


test("KIA callback accepts an existing confirmed booking after campaign customer rows were removed",async()=>{
 const keys=["VOICE_BOOKING_AGENT_KEY","VOICE_KIA_FOLLOWUP_DEALERSHIP_ID","VOICE_KIA_FOLLOWUP_ACTOR_ID","NEXT_PUBLIC_SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY"];
 const saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  Object.assign(process.env,{
   VOICE_BOOKING_AGENT_KEY:"synthetic-credential-for-kia-callback-qa-only",
   VOICE_KIA_FOLLOWUP_DEALERSHIP_ID:"11111111-1111-4111-8111-111111111111",
   VOICE_KIA_FOLLOWUP_ACTOR_ID:"22222222-2222-4222-8222-222222222222",
   NEXT_PUBLIC_SUPABASE_URL:"https://example.invalid",
   SUPABASE_SERVICE_ROLE_KEY:"synthetic-not-real"
  });
  const createMock=(bookingName,suppressed=false)=>{
   const stats={insertCount:0};
   const from=(table)=>{
    let insertData;
    const q={
     select(){return q},eq(){return q},in(){return q},gte(){return q},order(){return q},
     maybeSingle:async()=>({data:table==="dealerships"?{name:"Frontier Kia",is_active:true}:{user_id:process.env.VOICE_KIA_FOLLOWUP_ACTOR_ID},error:null}),
     limit:async()=>{
      if(table==="customers")return{data:[],error:null};
      if(table==="crm_contact_suppressions")return{data:suppressed?[{id:"s1"}]:[],error:null};
      if(table==="crm_appointments")return{data:[{id:"booking-id",customer_name:bookingName,mobile:"+918888888888",status:"confirmed"}],error:null};
      if(table==="crm_callbacks")return{data:[],error:null};
      throw Error("unexpected table "+table);
     },
     insert(x){insertData=x;stats.insertCount++;return q},
     single:async()=>({data:insertData?{id:"callback-id"}:null,error:null})
    };
    return q;
   };
   return{stats,from};
  };
  const send=async mock=>{
   const rt=loadRoute(callback,{
    "next/server":{NextResponse:{json:(body,{status})=>Response.json(body,{status})}},
    "@supabase/supabase-js":{createClient:()=>({from:mock.from})},
    "node:crypto":{timingSafeEqual}
   });
   return(await rt.POST(new Request("https://example.invalid/api/voice/kia-sarvam/advisor-callback",{
    method:"POST",headers:{"content-type":"application/json","x-agent-booking-key":process.env.VOICE_BOOKING_AGENT_KEY},
    body:JSON.stringify({customer_name:"Synthetic User",mobile:"+918888888888",reason:"Call me tomorrow morning about my confirmed KIA service booking",department:"service_advisor"})
   }))).json();
  };
  const good=createMock("Synthetic User");
  const success=await send(good);
  assert.equal(success.crm_success,true);
  assert.equal(success.callback_recorded,true);
  assert.equal(success.callback_id,"callback-id");
  assert.equal(good.stats.insertCount,1);
  const wrongName=createMock("Different Customer");
  const blockedName=await send(wrongName);
  assert.equal(blockedName.error_code,"KIA_CUSTOMER_NOT_VERIFIED");
  assert.equal(wrongName.stats.insertCount,0);
  const suppressed=createMock("Synthetic User",true);
  const blockedDnc=await send(suppressed);
  assert.equal(blockedDnc.error_code,"CUSTOMER_DO_NOT_CALL");
  assert.equal(suppressed.stats.insertCount,0);
 }finally{for(const [k,v]of Object.entries(saved))if(v===undefined)delete process.env[k];else process.env[k]=v;}
});
