import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash,timingSafeEqual} from "node:crypto";
import ts from "typescript";

const source=readFileSync("src/app/api/voice/kia-sarvam/book/route.ts","utf8");
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const key="synthetic-consent-test-secret-not-a-real-key";
const desiredDate=(new Date().getUTCFullYear()+2)+"-01-07";
const positive=[
 "हम्म, ठीक है।","ठीक है","हां जी","हाँ जी","जी","जी जी","अच्छा ठीक है","बिल्कुल","हाँ बिल्कुल","चलेगा",
 "पक्का कर दो","कर दीजिए","कर दीजिये","कर दो","बुक कर दो","जी, आप बुक कर दें।","हाँ जी कर दीजिए",
 "हाँ, कन्फर्म कर दो","कर दो ना","ओके","यस","कोई दिक्कत नहीं","ठीक है जी","हाँ, ठीक है, कर दो।",
 "okay","OK","yes","yes please","sure","sure, go ahead","alright","sounds good","that works","no problem",
 "please book it","yes, please confirm","yeah, that's fine","absolutely","go ahead","okay sir",
 "haan ji","theek hai","thik hai","haan, theek hai","haanji","kar dijiye","aap book kar do","confirm kar do",
 "book kar do na","ji, okay","hmm okay","mhm, sure"
];
const ambiguous=[
 "", "हम्म", "umm", "maybe", "not sure", "देखते हैं", "बाद में बताऊंगा", "सोच कर बताऊंगा", "okay maybe",
 "हाँ पर पहले कीमत बताओ", "yes but change it to afternoon", "हाँ 12 बजे", "ठीक है?", "sure?",
 "हां आवाज आ रही है", "हाँ, सुनाई दे रहा है", "yes I can hear you", "yes line par hoon", "unknown speech",
 "book it if I am free", "yes if pickup is available", "ठीक है लेकिन अभी नहीं"
];
const negative=["नहीं","नहीं, कन्फर्म मत करो","हाँ लेकिन बुक मत करना","मत करिए","no","no, don't book it","do not confirm","cancel it","नहीं बुकिंग कर दो","yes, not yet","nahin confirm mat karo"];

function mockRoute({suppressed=false,confirmed=true,duplicate=false}={}){
 const stats={db:0,rpc:0,inputs:[]};
 function from(table){
  const q={select(){return q},eq(){return q},in(){return q},
   maybeSingle:async()=>({error:null,data:table==="dealerships"?{name:"Frontier Kia",is_active:true}:{role:"management"}}),
   limit:async()=>({error:null,data:table==="crm_contact_suppressions"&&suppressed?[{id:"test"}]:[]})};
  return q;
 }
 const stubs={
  "@supabase/supabase-js":{createClient:()=>{stats.db++;return {from,rpc:async(name,args)=>{
   assert.equal(name,"frontvox_confirm_kia_service_booking");stats.rpc++;stats.inputs.push(args);
   return {error:null,data:[{appointment_id:"synthetic-test",booking_reference:confirmed?"12345":"",
    appointment_status:confirmed?"confirmed":"pending",appointment_at:args.p_slot_at,duplicate_request:duplicate}]};
  }}}},
  "node:crypto":{createHash,timingSafeEqual},
  "@/lib/sarvam/recipient-validation":{normalizePhone:v=>/^\+91[6-9]\d{9}$/.test(v)?v:null}
 };
 const mod={exports:{}};
 Function("require","module","exports",js)(name=>{assert.ok(name in stubs,name);return stubs[name]},mod,mod.exports);
 return {stats,send:async(statement,overrides={},secret=key)=>{
  const response=await mod.exports.POST(new Request("https://example.invalid/api/voice/kia-sarvam/book",{
   method:"POST",headers:{"content-type":"application/json","x-agent-booking-key":secret},
   body:JSON.stringify({customer_name:"Synthetic User",mobile:"+918888888888",appointment_date:desiredDate,
    appointment_time:"11:00",kind:"service",customer_approved:true,customer_approval_statement:statement,...overrides})
  }));
  return {status:response.status,...await response.json()};
 }};
}

const env={VOICE_BOOKING_AGENT_KEY:key,VOICE_KIA_FOLLOWUP_DEALERSHIP_ID:"synthetic-dealer",VOICE_KIA_FOLLOWUP_ACTOR_ID:"synthetic-actor",
 NEXT_PUBLIC_SUPABASE_URL:"https://example.invalid",SUPABASE_SERVICE_ROLE_KEY:"synthetic-not-real"};
function withEnv(fn){
 return async()=>{const saved=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
 try{await fn()}finally{for(const [k,v] of Object.entries(saved))if(v===undefined)delete process.env[k];else process.env[k]=v;}};
}
test("natural affirmative responses reach the confirmed booking RPC with exact consent and no registration",withEnv(async()=>{
 const {stats,send}=mockRoute();
 for(const phrase of positive){
  const r=await send(phrase);
  assert.equal(r.booking_confirmed,true,phrase+" "+JSON.stringify(r));
  assert.equal(r.booking_reference,"12345",phrase);
  assert.ok(stats.inputs.at(-1).p_notes.includes("Consent: "+phrase),phrase);
  assert.equal(stats.inputs.at(-1).p_vehicle_registration,null);
 }
 assert.equal(stats.rpc,positive.length);
}));
test("unclear responses never write, and same appointment can be retried after clarification",withEnv(async()=>{
 const {stats,send}=mockRoute();
 for(const phrase of ambiguous){
  const r=await send(phrase);
  assert.equal(r.booked,false,phrase);
  assert.ok(["EXPLICIT_CUSTOMER_CONSENT_REQUIRED","CUSTOMER_BOOKING_DECLINED"].includes(r.error_code),phrase);
  if(r.error_code==="EXPLICIT_CUSTOMER_CONSENT_REQUIRED"){
   assert.match(r.message_to_agent,/retry frontier_book_appointment/);
   assert.match(r.message_to_agent,/NOT a technical booking failure/);
  }
 }
 assert.equal(stats.db,0);
 const clarify=await send("हम्म");
 assert.equal(clarify.error_code,"EXPLICIT_CUSTOMER_CONSENT_REQUIRED");
 const retry=await send("जी, कर दीजिए");
 assert.equal(retry.booked,true);
 assert.equal(stats.rpc,1);
 assert.equal(stats.inputs[0].p_slot_at,desiredDate+"T05:30:00.000Z");
}));
test("refusals override positive keywords and the supplied true flag",withEnv(async()=>{
 const {stats,send}=mockRoute();
 for(const phrase of negative){
  const r=await send(phrase);
  assert.equal(r.error_code,"CUSTOMER_BOOKING_DECLINED",phrase);
  assert.equal(r.booked,false,phrase);
 }
 assert.equal(stats.db,0);
}));
test("affirmative transcript without true approval flag still requires clarification",withEnv(async()=>{
 const {stats,send}=mockRoute();
 for(const flag of [false,"false",undefined,null]){
  const r=await send("yes",{customer_approved:flag});
  assert.equal(r.error_code,"EXPLICIT_CUSTOMER_CONSENT_REQUIRED");
 }
 assert.equal(stats.db,0);
 assert.equal((await send("yes",{customer_approved:"true"})).booked,true);
}));
test("authorization, DNC and authoritative CRM confirmation are not bypassed",withEnv(async()=>{
 const blocked=mockRoute({suppressed:true});
 assert.equal((await blocked.send("yes")).error_code,"CUSTOMER_DO_NOT_CALL");
 assert.equal(blocked.stats.rpc,0);
 const wrong=mockRoute();
 assert.equal((await wrong.send("yes",{},"wrong")).status,401);
 assert.equal(wrong.stats.db,0);
 assert.equal((await wrong.send("yes",{appointment_date:"2000-01-01"})).error_code,"INVALID_REQUEST_DATE_TIME");
 assert.equal(wrong.stats.db,0);
 const pending=mockRoute({confirmed:false});
 assert.equal((await pending.send("yes")).error_code,"BOOKING_NOT_CONFIRMED");
 assert.equal((await mockRoute({duplicate:true}).send("yes")).duplicate_request,true);
}));
