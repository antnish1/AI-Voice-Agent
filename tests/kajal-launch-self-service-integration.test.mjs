import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import ts from "typescript";

const root="src/lib/sarvam/";
const compile=(path,modules={})=>{
 const js=ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 Function("require","module","exports",js)(name=>{assert.ok(name in modules,"Unexpected dependency "+name);return modules[name]},mod,mod.exports);
 return mod.exports;
};
const recipients=compile(root+"recipient-validation.ts");
const schemas=compile(root+"agent-cohort-schemas.ts");
const scheduleLib=compile(root+"campaign-start.ts");
const integrity=compile(root+"cohort-integrity.ts");
const spoken=compile(root+"verified-spoken-dates.ts");
const retry=compile(root+"campaign-retry-policy.ts");
const service=compile(root+"service-recipients.ts",{"./recipient-validation":recipients,"./recipient-template":compile(root+"recipient-template.ts")});
const agent="Conversatio-95f7d6e8-61a2",id="11111111-1111-4111-8111-111111111111",dealer="22222222-2222-4222-8222-222222222222";
const mobile="+919000000000",caller="+918000000000",connection="synthetic-connection",name="Synthetic SMR";
const hash=s=>createHash("sha256").update(s).digest("hex");
const isoAfter=days=>new Date(Date.now()+days*86400000+19800000).toISOString().slice(0,10);
function fixture({version=118,check="unavailable",suppressed=false,override=true,unsupportedField=false,denyProvider=false,duplicateLaunch=false,staleVersion=false,consent=true,screened=true,invalidVehicle=false}={}){
 const start=isoAfter(2),end=isoAfter(3);
 const setup={campaign_type:"SMR",voice_override:override,agent_label:agent,agent_version_label:String(version),telephony_label:connection,outgoing_number_label:caller,
 schedule:{start_mode:"custom",start,end,days:["Mon","Tue","Wed","Thu","Fri","Sat","Sun"],from:"10:00",to:"18:00",max_retries:0,retry_interval_minutes:60}};
 const vars={customer_name:"Synthetic User",customer_phone:mobile,vehicle_model:invalidVehicle?"":"Seltos",service_type:"Periodic Service",
  dealership_brand:"Frontier",dealership_location:"Synthetic location",vehicle_manufacturer:"KIA",dealership_official_phone:"918111111111",
  authorized_contact_for_crm:"TRUE",warranty_active:"FALSE",warranty_terms_verified:"FALSE",free_service_eligible:"FALSE",free_service_terms_verified:"FALSE",
  complimentary_pickup_drop_available:"FALSE",callback_is_followup:"FALSE",service_schedule_verified:"TRUE",
  last_service_date:"2026-01-07",next_service_due_date:"2027-01-07",call_plus_3_date:"",call_plus_7_date:"",
  vehicle_registration_number:"",customer_followup_target_date:""};
 if(unsupportedField)vars.unrecognized_populated_field="synthetic value";
 const headers=["phone_number","consent","do_not_call",...Object.keys(vars)],values=[mobile,screened?"TRUE":"FALSE","FALSE",...Object.values(vars)];
 // All source values are synthetic; CSV parser, locked cohort digest and Kajal input validation are real.
 const csv=headers.join(",")+"\r\n"+values.join(",")+"\r\n";
 const batch={object_path:"synthetic-cohort.csv",csv_sha256:hash(csv),eligible_records:1,phone_column:"phone_number",consent_column:"consent",dnc_column:"do_not_call",
  variable_mapping:Object.fromEntries(Object.keys(vars).map(v=>[v,v])),cohort_name:"Synthetic Cohort"};
 const snapshots=[],posts=[],reservations=[],writes=[],checks=[];
 const tables={campaigns:{id,name,dealership_id:dealer,status:"PENDING",historical_read_only:false},campaign_recipient_batches:batch,
  campaign_draft_configs:{configuration:setup},global_voice_defaults:{active:true,agent_id:agent,app_version:110,connection_id:connection,caller_number:caller},
  crm_contact_suppressions:suppressed?[{mobile}]:[],customers:[],crm_vehicle_outreach_suppressions:[]};
 function query(table){
  let write;
  const q={select(){return q},eq(){return q},in(){return q},
   update(row){write=row;writes.push({table,row});return q},
   insert(row){writes.push({table,row});return q},
   async maybeSingle(){return {data:write?{campaign_id:id}:tables[table],error:null}},
   then(resolve){return Promise.resolve({data:write?null:tables[table],error:null}).then(resolve)}};
  return q;
 }
 const db={from:query,storage:{from(){return {download:async()=>({data:{text:async()=>csv},error:null})}}},
  rpc:async(n,args)=>{reservations.push({n,args});return {data:duplicateLaunch?null:id,error:duplicateLaunch?{message:"already reserved"}:null}}};
 class SarvamRequestError extends Error{}
 const provider={callingEnabled:()=>true,sha256:hash,sarvamPath:(_kind,suffix="")=>"/mock/campaigns"+suffix,
  SarvamRequestError,friendlySarvamFailure:()=>"Synthetic provider failure",
  sarvamPost:async(path,body)=>{posts.push({path,body});if(denyProvider)throw new SarvamRequestError("version rejected");return path.endsWith("/stream")?{cohort_id:"synthetic-cohort",status:"processing"}:{campaign_id:"synthetic-provider-campaign"}}};
 const route=compile("src/app/api/sarvam/launch/route.ts",{
  "next/server":{NextResponse:{json:(data,init)=>Response.json(data,init)}},
  "@supabase/supabase-js":{createClient:()=>({from:()=>({insert:async(row)=>{snapshots.push(row);return {error:null}}})})},
  "@/lib/it-access":{requireItSuperUser:async()=>({supabase:db})},
  "@/lib/sarvam/outbound-provider":provider,"@/lib/sarvam/agent-cohort-schemas":schemas,
  "@/lib/sarvam/kajal-version-contract":{checkKajalContract:async(...args)=>{checks.push(args);return check}},
  "@/lib/sarvam/service-recipients":service,"@/lib/sarvam/campaign-start":scheduleLib,
  "@/lib/sarvam/recipient-validation":recipients,"@/lib/sarvam/cohort-integrity":integrity,
  "@/lib/sarvam/verified-spoken-dates":spoken,"@/lib/sarvam/campaign-retry-policy":retry
 });
 const run=async()=>{
  const env={SARVAM_STORED_WEBHOOK_ID:"synthetic-webhook",NEXT_PUBLIC_SUPABASE_URL:"https://example.invalid",SUPABASE_SERVICE_ROLE_KEY:"synthetic-not-real",VOICE_KIA_FOLLOWUP_DEALERSHIP_ID:dealer};
  const saved=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
  try{
   const r=await route.POST(new Request("https://example.invalid/api/sarvam/launch",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({campaignId:id,agentId:agent,appVersion:staleVersion?110:version,connectionId:connection,callerNumber:caller,confirm:"LAUNCH "+name,confirmedLaunch:consent})}));
   return {status:r.status,...await r.json()};
  }finally{for(const [k,v] of Object.entries(saved))if(v===undefined)delete process.env[k];else process.env[k]=v;}
 };
 return {run,snapshots,posts,reservations,writes,checks,setup,vars};
}
test("actual launch handler accepts screenshot v112, committed v118 and future compatible versions without a pinned release schema",async()=>{
 for(const version of [112,118,119,250]){
  const f=fixture({version}),r=await f.run();
  assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.ok,true);
  assert.equal(f.reservations.length,1);
  assert.deepEqual(f.reservations[0].args.p_expected_config,f.setup);
  assert.equal(f.snapshots.length,1);assert.equal(f.snapshots[0].agent_version,version);
  assert.equal(f.posts.length,2);assert.equal(f.posts[0].body.app_config.app_version,version);
  const user=f.posts[1].body.users[0],v=user.app_variables;
  assert.equal(v.vehicle_registration_number,"");assert.equal(v.dealership_official_phone,"+918111111111");
  assert.equal(v.customer_name,f.vars.customer_name);assert.equal(v.customer_phone,mobile);
  assert.equal(v.dealership_location,f.vars.dealership_location);
  assert.equal(v.call_plus_3_date,service.followUpDate(f.setup.schedule.start,3));
  assert.equal(v.call_plus_7_date,service.followUpDate(f.setup.schedule.start,7));
  assert.ok(v.last_service_date_spoken);assert.equal(f.checks.length,version>=119?1:0);
 }
});
test("a future version with an accessible compatible schema uses the exact saved release",async()=>{
 const f=fixture({version:119,check:"compatible"});assert.equal((await f.run()).ok,true);
 assert.equal(f.checks.length,1);assert.equal(f.posts[0].body.app_config.app_version,119);
});
test("changed variable contract, stale version, old version, unapproved default, unknown populated fields and suppression fail before remote calls",async()=>{
 for(const opts of [{version:119,check:"changed"},{version:119,staleVersion:true},{version:108},{version:77},{version:119,override:false},{version:119,unsupportedField:true},{version:119,suppressed:true},{version:119,invalidVehicle:true},{version:119,consent:false},{version:119,screened:false}]){
  const f=fixture(opts);const r=await f.run();
  assert.notEqual(r.ok,true,JSON.stringify(opts));assert.ok(r.status>=400,JSON.stringify(opts));
  assert.equal(f.reservations.length,0,JSON.stringify(opts));assert.equal(f.posts.length,0,JSON.stringify(opts));
  assert.equal(f.snapshots.length,0,JSON.stringify(opts));
 }
});
test("duplicate reservation prevents provider calls, and provider rejection does not upload recipients or silently change versions",async()=>{
 const duplicate=fixture({version:119,duplicateLaunch:true});assert.equal((await duplicate.run()).status,409);assert.equal(duplicate.posts.length,0);
 const rejected=fixture({version:119,denyProvider:true}),r=await rejected.run();
 assert.equal(r.status,502);assert.equal(r.reconciliationRequired,true);
 assert.equal(rejected.posts.length,1);assert.equal(rejected.posts[0].body.app_config.app_version,119);
 assert.ok(rejected.writes.some(x=>x.table==="voice_campaign_launches"&&x.row.state==="needs_reconciliation"));
});
