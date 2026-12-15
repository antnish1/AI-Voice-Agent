import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash,timingSafeEqual} from "node:crypto";
import ts from "typescript";

const source=readFileSync("src/app/api/voice/kia-sarvam/book/route.ts","utf8");
const availability=readFileSync("src/app/api/voice/appointments/route.ts","utf8");
const settings=["VOICE_BOOKING_AGENT_KEY","VOICE_KIA_FOLLOWUP_DEALERSHIP_ID","VOICE_KIA_FOLLOWUP_ACTOR_ID","NEXT_PUBLIC_SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY"];
function load(stubs){
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 Function("require","module","exports",code)((name)=>{if(!(name in stubs))throw Error("Unexpected "+name);return stubs[name]},mod,mod.exports);
 return mod.exports;
}
async function withEnv(run){
 const old=Object.fromEntries(settings.map(k=>[k,process.env[k]]));
 Object.assign(process.env,{
  VOICE_BOOKING_AGENT_KEY:"synthetic-key-with-adequate-length-to-authenticate-tests",
  VOICE_KIA_FOLLOWUP_DEALERSHIP_ID:"11111111-1111-4111-8111-111111111111",
  VOICE_KIA_FOLLOWUP_ACTOR_ID:"22222222-2222-4222-8222-222222222222",
  NEXT_PUBLIC_SUPABASE_URL:"https://example.invalid",SUPABASE_SERVICE_ROLE_KEY:"synthetic-test-key"
 });
 try{return await run();}
 finally{for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;}
}
function mockDb({suppressed=false,existing=false}={}){
 const stats={insertCount:0,rpcCount:0,lookupCount:0,inserted:null,lookups:[]};
 const rows=new Map();
 function query(table){
  let condition=[], insertData=null;
  const self={
   select(){return self},
   eq(field,value){condition.push([field,value]);return self},
   in(){return self},
   gte(){return self},
   limit(){return Promise.resolve(result())},
   maybeSingle(){return Promise.resolve(result())},
   single(){return Promise.resolve(result())},
   insert(value){insertData=value;stats.insertCount++;stats.inserted=value;return self}
  };
  function result(){
   if(insertData)return{data:{id:"12345678-aaaa-4444-8888-000000000001",status:"requested",booking_reference:null},error:null};
   if(table==="dealerships")return{data:{name:"Frontier Kia",is_active:true},error:null};
   if(table==="memberships")return{data:{user_id:process.env.VOICE_KIA_FOLLOWUP_ACTOR_ID,role:"management"},error:null};
   if(table==="customers")return{data:[{id:"3de12345-aaaa-4444-8888-000000000001",name:"Synthetic User",do_not_call:false,consent_status:"consented"}],error:null};
   if(table==="crm_contact_suppressions")return{data:suppressed?[{id:"suppression"}]:[],error:null};
   if(table==="crm_appointments"){
    stats.lookupCount++;
    stats.lookups.push(condition);
    if(existing&&condition.some(x=>x[0]==="booking_request_key"))
     return{data:[{id:"12345678-aaaa-4444-8888-000000000001",status:"requested",booking_reference:null}],error:null};
    return{data:[],error:null};
   }
   throw Error("Unexpected table "+table);
  }
  return self;
 }
 return{stats,client:{from:query,rpc:()=>{stats.rpcCount++;throw Error("No booking RPC should run for flexible intake")}}};
}
function route(db){
 const normalizePhone=(v)=>/^[6-9]\d{9}$/.test(v)?"+91"+v:/^91[6-9]\d{9}$/.test(v)?"+"+v:/^\+91[6-9]\d{9}$/.test(v)?v:null;
 return load({
  "@supabase/supabase-js":{createClient:()=>db.client},
  "node:crypto":{createHash,timingSafeEqual},
  "@/lib/sarvam/recipient-validation":{normalizePhone},
  "@/lib/voice-booking-intent":{checkCustomerBookingDate:()=>({valid:true})},
  "@/lib/voice-pickup-address":{assemblePickupAddress:(premise,locality,city)=>premise&&locality&&city?[premise,locality,city].join(", "):null}
 });
}
const input={
 customer_name:"Synthetic User",mobile:"9873288509",vehicle_registration_number:"MP20HJ5656",
 appointment_date:"2030-12-17",appointment_time:"02:30",kind:"pickup",
 customer_date_phrase:"17 December",customer_approved:true,customer_approval_statement:"हाँ, बुक कर दो",
 pickup_premise:"House 502",pickup_locality:"Sector 7",pickup_city:"Gurugram",
 drop_same_as_pickup_confirmed:true
};
function req(value){return new Request("https://example.invalid/api/voice/kia-sarvam/book",
 {method:"POST",headers:{"content-type":"application/json","x-agent-booking-key":process.env.VOICE_BOOKING_AGENT_KEY},body:JSON.stringify(value)});}

test("KIA records requested appointment at any future preferred time without availability or confirmation",()=>withEnv(async()=>{
 const db=mockDb(),api=route(db);
 const result=await (await api.POST(req(input))).json();
 assert.equal(result.crm_success,true);
 assert.equal(result.request_recorded,true);
 assert.equal(result.appointment_status,"requested");
 assert.equal(result.booking_confirmed,false);
 assert.equal(result.booked,false);
 assert.equal(result.booking_reference,null);
 assert.match(result.request_reference,/^KIA-RQ-/);
 assert.equal(db.stats.insertCount,1);
 assert.equal(db.stats.rpcCount,0);
 assert.equal(db.stats.inserted.booking_slot_id,null);
 assert.equal(db.stats.inserted.status,"requested");
 assert.equal(db.stats.inserted.workshop_confirmed,false);
 assert.equal(db.stats.inserted.vehicle_registration_number,"MP20HJ5656");
 assert.equal(db.stats.inserted.mobile,"+919873288509");
 assert.match(db.stats.inserted.pickup_address,/Sector 7/);
 assert.match(db.stats.inserted.notes,/not workshop\/driver-confirmed/);
}));
test("KIA retries reuse the existing request instead of creating duplicates",()=>withEnv(async()=>{
 const db=mockDb({existing:true}),api=route(db);
 const r=await (await api.POST(req(input))).json();
 assert.equal(r.request_recorded,true);
 assert.equal(r.duplicate_request,true);
 assert.equal(db.stats.insertCount,0);
}));
test("KIA do-not-call suppressions prevent new appointment intake",()=>withEnv(async()=>{
 const db=mockDb({suppressed:true}),api=route(db);
 const r=await (await api.POST(req(input))).json();
 assert.equal(r.crm_success,false);
 assert.equal(r.error_code,"CUSTOMER_DO_NOT_CALL");
 assert.equal(db.stats.insertCount,0);
}));
test("consent is mandatory even when capacity checks are removed",()=>withEnv(async()=>{
 const db=mockDb(),api=route(db);
 const r=await (await api.POST(req({...input,customer_approved:false,customer_approval_statement:"हाँ, आवाज आ रही है"}))).json();
 assert.equal(r.error_code,"EXPLICIT_CUSTOMER_CONSENT_REQUIRED");
 assert.equal(db.stats.insertCount,0);
}));
test("KIA availability explains flexible requests rather than falsely declaring slots sold out",()=>{
 assert.match(availability,/request_intake_available:tenant==="kia"/);
 assert.match(availability,/does not consult slot availability/);
 assert.match(availability,/not a confirmed slot|NOT a confirmed slot/);
});
