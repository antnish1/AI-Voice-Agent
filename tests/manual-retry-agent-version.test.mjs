import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const helper=read("src/lib/sarvam/retry-agent-version.ts");
const schemaCode=stripTypeScriptTypes(read("src/lib/sarvam/agent-cohort-schemas.ts"));
const schema=await import("data:text/javascript;base64,"+Buffer.from(schemaCode).toString("base64"));
const source=stripTypeScriptTypes(helper.replace('import "server-only";',"").replace(/import \{agentCohortSchemas,modernKajalCrmContract\} from .*?;/,"const {agentCohortSchemas,modernKajalCrmContract}=globalThis.__retrySchemas;").replace(/import \{checkKajalContract\} from .*?;/,"const checkKajalContract=(...args)=>globalThis.__retryCheck(...args);"));
globalThis.__retrySchemas=schema;
globalThis.__retryCheck=async()=>"unavailable";
const {retryVersion,retryAgentSchema}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
const kajal="Conversatio-95f7d6e8-61a2",anjali="PSF-KIA-7061c807-0b27";
test("valid version input and reject malformed or overflowing integers",()=>{
 assert.equal(retryVersion("118"),118);
 for(const v of [undefined,null,"","0",-1,1.2,"118x","1e2",2147483648])assert.throws(()=>retryVersion(v));
});
test("Kajal V114 to V118 and future stable-contract versions work without hardcoded approval list",async()=>{
 assert.equal((await retryAgentSchema(kajal,114,118,"SMR")).length,56);
 assert.equal((await retryAgentSchema(kajal,114,119,"SMR")).length,56);
 assert.equal(await retryAgentSchema(kajal,114,114,"SMR"),undefined);
 await assert.rejects(retryAgentSchema(kajal,114,77,"SMR"));
 await assert.rejects(retryAgentSchema(kajal,114,108,"SMR"));
 globalThis.__retryCheck=async()=>"changed";
 await assert.rejects(retryAgentSchema(kajal,114,119,"SMR"));
 globalThis.__retryCheck=async()=>"unavailable";
});
test("PSF known versions work; future PSF versions need exact compatible metadata",async()=>{
 assert.equal((await retryAgentSchema(anjali,25,27,"PSF")).length,8);
 await assert.rejects(retryAgentSchema(anjali,27,28,"PSF"));
 globalThis.__retryCheck=async()=>"compatible";
 assert.equal((await retryAgentSchema(anjali,27,28,"PSF")).length,8);
 globalThis.__retryCheck=async()=>"unavailable";
});
test("version and batch pin are persisted and dispatcher passes exact selection",()=>{
 const api=read("src/app/api/sarvam/manual-retry/route.ts"),cron=read("src/app/api/cron/manual-retry/route.ts"),sql=read("supabase/migrations/20261226163000_manual_retry_agent_version.sql");
 assert.match(api,/retry_agent_id:agent,retry_agent_version:version,retry_batch_id:batchId/);
 assert.match(cron,/retryVersion\(row.retry_agent_version\)/);
 assert.match(cron,/app_id:agent,app_version:version/);
 assert.match(sql,/Retry agent selection is immutable/);
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/return query update/);
 assert.match(cron,/\.eq\("dialed_number",row.recipient_phone\)/);
});
test("shared retry provider campaign resolves webhook and follow-through per recipient",()=>{
 const hook=read("src/app/api/webhooks/sarvam/route.ts"),actions=read("src/lib/sarvam/call-actions.ts"),progress=read("src/app/(portal)/campaigns/[id]/progress/page-data.ts");
 assert.match(hook,/\.eq\("provider_campaign_id",campaign\)\.eq\("recipient_phone"/);
 assert.match(hook,/agent_version:retryVersion/);
 assert.match(actions,/from\("voice_campaign_manual_retry_requests"\)/);
 assert.match(actions,/\.eq\("recipient_phone",phone\)/);
 assert.match(progress,/retryVersions\.get/);
});
test("both retry buttons use the same popup, and latest lookup does not mutate the original campaign",()=>{
 const ui=read("src/app/(portal)/campaigns/campaign-call-records.tsx");
 assert.match(ui,/openRetry\(retrySelected\)/);
 assert.match(ui,/openRetry\(\[group.phone\]\)/);
 assert.match(ui,/\/api\/sarvam\/agent-versions\?agentId=/);
 assert.match(ui,/agentVersion:Number\(retryVersion\)/);
 assert.match(ui,/retryTime\+":00\+05:30"/);
 assert.match(ui,/Select all eligible filtered customers across all pages/);
});
test("empty transcripts and explicit false fields are not mistaken for conversations",async()=>{
 const outcomeCode=stripTypeScriptTypes(read("src/lib/campaign-call-outcome.ts"));\n const outcomeUrl="data:text/javascript;base64,"+Buffer.from(outcomeCode).toString("base64");\n const code=stripTypeScriptTypes(read("src/lib/sarvam/manual-retry.ts").replace('"../campaign-call-outcome"',JSON.stringify(outcomeUrl)));
 const {retryHasConversation,retryHasTranscript,manualRetryEligibility}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
 assert.equal(retryHasConversation({human_status:"unknown",status:"busy",transcript:[],output_variables:{booking_confirmed:"FALSE",callback_requested:"false"}}),false);
 assert.equal(retryHasConversation({human_status:"human",transcript:[]}),true);
 assert.equal(retryHasConversation({human_status:"unknown",output_variables:{booking_reference:"10001"}}),true);
 assert.equal(retryHasTranscript("[]"),false);
 assert.equal(manualRetryEligibility({phone:"+910000000000",status:"answered",humanStatus:"unknown",noConversationEvidence:true}).eligible,true);
 assert.equal(manualRetryEligibility({phone:"+910000000000",status:"answered",humanStatus:"human",noConversationEvidence:true}).eligible,false);
 assert.equal(manualRetryEligibility({phone:"+910000000000",status:"answered",humanStatus:"unknown",noConversationEvidence:false}).eligible,false);
});
test("queue batching cannot dispatch partially saved or unaudited recipients",()=>{
 const api=read("src/app/api/sarvam/manual-retry/route.ts"),sql=read("supabase/migrations/20261226163000_manual_retry_agent_version.sql"),cron=read("src/app/api/cron/manual-retry/route.ts");
 assert.match(api,/retry_ready_for_dispatch:false/);
 assert.match(api,/retry_ready_for_dispatch:true/);
 assert.match(sql,/r\.retry_ready_for_dispatch/);
 assert.match(cron,/\.eq\("retry_ready_for_dispatch",true\)/);
});
