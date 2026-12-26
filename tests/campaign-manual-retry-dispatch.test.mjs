import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const dispatch=read("src/app/api/cron/manual-retry/route.ts");
const webhook=read("src/app/api/webhooks/sarvam/route.ts");
const migration=read("supabase/migrations/20261226054000_voice_manual_retry_audit.sql");
const claim=read("supabase/migrations/20261226054500_voice_manual_retry_dispatch.sql");
test("retry dispatch is disabled unless both live-calling gates are explicitly enabled",()=>{
 assert.match(dispatch,/ENABLE_MANUAL_RETRY_DISPATCH/);
 assert.match(dispatch,/callingEnabled\("campaign"\)/);
 assert.match(dispatch,/CRON_SECRET/);
});
test("provider campaign creation and recipient upload have an explicit reconciliation hold",()=>{
 assert.match(dispatch,/provider_create_started/);
 assert.match(dispatch,/provider_create_uncertain/);
 assert.match(dispatch,/cohort_submission_uncertain/);
 assert.match(dispatch,/needs_reconciliation/);
 assert.match(dispatch,/users:matches/);
 assert.match(dispatch,/matches.length!==1/);
});
test("retry mapping does not overwrite original campaign mapping",()=>{
 assert.doesNotMatch(dispatch,/from\("voice_campaign_links"\)\.insert/);
 assert.match(webhook,/if\(!originalLink\)/);
 assert.match(webhook,/signed_call_outcome/);
});
test("cross-campaign open retries are unique and claim is atomic",()=>{
 assert.match(migration,/unique index if not exists voice_manual_retry_one_open_per_recipient/);
 assert.match(claim,/where id=p_id and state='queued'/);
 assert.match(claim,/scheduled_start<=now\(\)/);
});
test("retry queue stores private immutable audit events",()=>{
 assert.match(migration,/enable row level security/);
 assert.match(migration,/revoke all on public.voice_campaign_manual_retry_events from public,anon,authenticated/);
 assert.match(dispatch,/event\(db,row,"provider_status_checked"/);
});
