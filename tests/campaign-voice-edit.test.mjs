import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/campaigns/campaign-review.tsx","utf8");
const sql=readFileSync("db/20261130_campaign_voice_overrides.sql","utf8");
const launch=readFileSync("src/app/api/sarvam/launch/route.ts","utf8");
test("voice dialog has four fields and locks launched campaigns",()=>{for(const name of ["Sarvam Agent ID","Committed Agent Version","Telephony Connection ID / Name","Connected Caller Number","Save Changes","Cancel"])assert.ok(ui.includes(name));assert.match(ui,/const editable=unlaunched&&!!config/);assert.match(ui,/voiceAwaitingRefresh/);});
test("server-owned overrides retain global enablement and approval safeguards",()=>{assert.match(sql,/revoke all on private_global_voice.campaign_voice_overrides from public,anon,authenticated/);assert.match(sql,/configuration-'voice_override'/);assert.match(sql,/p.singleton and p.active/);assert.match(sql,/actual is distinct from p_expected/);assert.match(sql,/status='PAUSED',approved_by=null,approved_at=null/);assert.match(launch,/frontvox_reserve_direct_launch/);assert.match(launch,/!global\?\.active/);});
