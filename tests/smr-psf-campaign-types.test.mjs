import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const wizard=read("src/app/(portal)/campaigns/wizard.tsx");
const recipients=read("src/app/api/sarvam/recipients/route.ts");
const launch=read("src/app/api/sarvam/launch/route.ts");
const create=read("src/lib/sarvam/create-validated-campaign.ts");
const mapping=read("src/lib/sarvam/psf-recipients.ts");
const migration=read("db/20261222_smr_psf_campaign_types.sql");
const progress=read("src/app/(portal)/campaigns/campaign-progress.tsx");

test("new campaign explicitly chooses SMR or PSF while Kajal remains default",()=>{
 assert.match(wizard,/useState<CampaignType>\("SMR"\)/);
 assert.match(wizard,/name="campaignType"/);
 assert.match(wizard,/SMR Calling/);
 assert.match(wizard,/PSF Calling/);
 assert.match(wizard,/form\.set\("campaignType",campaignType\)/);
 assert.match(wizard,/psfTemplateCsv\(\)/);
});
test("PSF import uses its own data and consent mapping, never SMR enrichment",()=>{
 assert.match(recipients,/enrichPsfRecipients\(rows,dealer.name,blocked\)/);
 assert.match(mapping,/vehicle_registration_last4/);
 assert.match(mapping,/service_advisor/);
 assert.match(mapping,/consent:allow\?"TRUE":"FALSE"/);
 assert.match(recipients,/crm_contact_suppressions/);
 assert.match(recipients,/campaignType.*SMR/);
});
test("PSF routing is server-approved, dealership-scoped, and isolated from SMR",()=>{
 assert.match(create,/campaign_voice_type_profiles/);
 assert.match(create,/campaign_type:c.campaign_type/);
 assert.match(launch,/workflow==="PSF"/);
 assert.match(launch,/profile\.agent_id!==agent/);
 assert.match(launch,/profile\.app_version!==version/);
 assert.match(launch,/Anjali PSF agent cannot run an SMR campaign/);
 assert.match(migration,/alter table public.campaign_voice_type_profiles enable row level security/);
 assert.match(migration,/create or replace function private_global_voice.guard_launch/);
 assert.match(migration,/cfg.configuration->>'campaign_type'='PSF'/);
});
test("PSF analytics display confirmed scores without SMR appointment cards",()=>{
 assert.match(progress,/p.campaignType==="PSF"/);
 assert.match(progress,/Post-Service Feedback/);
 assert.match(progress,/Confirmed ratings only/);
 assert.match(read("src/lib/psf-report.ts"),/typeof n!=="number"/);
 assert.match(read("src/app/(portal)/campaigns/campaign-list.tsx"),/Filter by campaign type/);
});
