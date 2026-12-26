import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const read=p=>readFileSync(p,"utf8");
test("Campaign editor looks up latest Sarvam version without allowing automatic launch",()=>{
 const page=read("src/app/(portal)/campaigns/campaign-review.tsx");
 assert.match(page,/Use latest Sarvam version/);
 assert.match(page,/api\/sarvam\/agent-versions/);
 assert.match(page,/saveCampaignVoice/);
 const route=read("src/app/api/sarvam/agent-versions/route.ts");
 assert.match(route,/requireItSuperUser/);
 assert.match(route,/if\(!result.live\)/);
});
test("Version change is verified with provider and cannot change agent workflow",()=>{
 const actions=read("src/app/(portal)/campaigns/actions.ts");
 assert.match(actions,/Sarvam could not confirm this exact committed agent version/);
 assert.match(actions,/PSF campaigns must use the configured Anjali agent/);
 const migration=read("db/20261223_campaign_version_self_service.sql");
 assert.doesNotMatch(migration,/update public\.campaign_voice_type_profiles set app_version/);
 assert.match(migration,/insert into private_global_voice\.campaign_voice_overrides/);
 assert.match(migration,/private_review_schedule.save_campaign_voice/);
 const launch=read("src/app/api/sarvam/launch/route.ts");
 assert.doesNotMatch(launch,/intro_personalization_verified/);
});


const source=read("src/app/(portal)/campaigns/actions.ts");
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const agentId="Conversatio-95f7d6e8-61a2",connectionId="synthetic-connection",callerNumber="+919000000000";
const expected={agentId,version:"116",connectionId,callerNumber};
function setup({authorized=true,writeError=null}={}){
 const writes=[],refreshes=[],reads={provider:0};
 const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:{configuration:{campaign_type:"SMR",agent_label:agentId,agent_version_label:"116",telephony_label:connectionId,outgoing_number_label:callerNumber}},error:null})};
 const supabase={from(table){assert.equal(table,"campaign_draft_configs");return q},rpc:async(name,args)=>{writes.push({name,args});return {error:writeError}}};
 const stubs={"next/cache":{revalidatePath:p=>refreshes.push(p)},"@/lib/auth":{},"@/lib/it-access":{requireItSuperUser:async()=>{if(!authorized)throw Error("Unauthorized");return {supabase}}},"@/lib/sarvam/outbound-provider":{requireProviderConfig:()=>{reads.provider++;throw Error("Authoring access unavailable")}}};
 const mod={exports:{}};Function("require","module","exports",js)(name=>{assert.ok(name in stubs,name);return stubs[name]},mod,mod.exports);
 const save=(version,overrides={},expectedOverride=expected)=>mod.exports.saveCampaignVoice("11111111-1111-4111-8111-111111111111","22222222-2222-4222-8222-222222222222",{...expected,version,...overrides},expectedOverride);
 return {save,writes,refreshes,reads};
}
test("newly committed modern Kajal versions save and pin per campaign without authoring lookup",async()=>{
 for(const version of ["117","118","119","250"]){
  const {save,writes,refreshes,reads}=setup();
  const r=await save(version);assert.equal(r.voice?.version,version,r.error);
  assert.equal(reads.provider,0);
  assert.equal(writes.length,1);
  assert.equal(writes[0].name,"frontvox_save_campaign_voice");
  assert.equal(writes[0].args.p_version,Number(version));
  assert.equal(writes[0].args.p_agent,agentId);
  assert.deepEqual(writes[0].args.p_expected,expected);
  assert.ok(refreshes.some(p=>p.endsWith("/outbound")));
 }
 assert.doesNotMatch(source,/establishedKajalVersion|\[109,112,114,115,116\]/);
});
test("invalid, callback-only or wrong-agent versions and unauthorized users do not write",async()=>{
 for(const v of ["0","77","118.5","2147483648"]){const {save,writes}=setup();assert.ok((await save(v)).error);assert.equal(writes.length,0)}
 const wrong=setup();assert.ok((await wrong.save("118",{agentId:"wrong-agent"})).error);assert.equal(wrong.writes.length,0);
 const denied=setup({authorized:false});assert.ok((await denied.save("118")).error);assert.equal(denied.writes.length,0);
});
test("altered telephony settings cannot use the version-only exception, even with forged expected fields",async()=>{
 const {save,writes,reads}=setup();
 assert.ok((await save("118",{connectionId:"other-connection"},{...expected,connectionId:"other-connection"})).error);
 assert.equal(reads.provider,1);assert.equal(writes.length,0);
});
test("locked, stale or rejected DB save does not claim success",async()=>{
 const {save,writes,refreshes}=setup({writeError:{message:"locked"}});
 const r=await save("118");assert.ok(r.error);assert.equal(r.voice,undefined);assert.equal(writes.length,1);assert.equal(refreshes.length,0);
});
