import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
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

test("established Kajal v109, v112, v114, v115 and v116 can be saved for SMR campaigns without a campaign-specific UUID",()=>{
 const actions=read("src/app/(portal)/campaigns/actions.ts");
 assert.match(actions,/const establishedKajalVersion=workflow==="SMR"/);
 assert.match(actions,/agentId==="Conversatio-95f7d6e8-61a2"/);
 assert.match(actions,/\[109,112,114,115,116\]\.includes\(version\)/);
 assert.match(actions,/connectionId==="da3c70ca-71-54c815c4-8db7"/);
 assert.ok(actions.includes('callerNumber==="+918064272200"'));
 assert.match(actions,/!establishedKajalVersion/);
 assert.doesNotMatch(actions,/id==="0f4a050b-32a9-4cff-9f70-1821a05e6596"/);
 assert.match(actions,/frontvox_save_campaign_voice/);
});
