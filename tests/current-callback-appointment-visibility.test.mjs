import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const callback=readFileSync(new URL("../src/app/(portal)/callbacks/page.tsx",import.meta.url),"utf8");
const appointments=readFileSync(new URL("../src/app/(portal)/appointments/page.tsx",import.meta.url),"utf8");
const cutoff=readFileSync(new URL("../src/lib/crm-live-records.ts",import.meta.url),"utf8");
test("legacy callbacks and historical AI request list are hidden, not deleted",()=>{
 assert.match(callback,/crm_callbacks"\)\.select\("\*"\).*\.gte\("created_at",CRM_LIVE_RECORDS_SINCE\)/);
 assert.match(callback,/crm_voice_actions/);
 assert.match(callback,/\.gte\("created_at",CRM_LIVE_RECORDS_SINCE\)/);
 assert.doesNotMatch(callback,/SarvamRequestQueue/);
 assert.doesNotMatch(callback,/\.delete\(/);
});
test("legacy appointments hidden in both booking console and manual tracker",()=>{
 assert.match(appointments,/crm_appointments"\)\.select\("\*"\).*\.gte\("created_at",CRM_LIVE_RECORDS_SINCE\)/);
 assert.match(appointments,/records=\{\(appointments\.data\?\?\[\]\) as WorkflowRecord\[\]\}/);
 assert.doesNotMatch(appointments,/SarvamRequestQueue/);
});
test("slot capacity still counts existing confirmed appointments",()=>{
 assert.match(appointments,/\.eq\("status","confirmed"\)\.in\("booking_slot_id",ids\)/);
 assert.match(cutoff,/2026-12-04T17:30:00\.000Z/);
});
