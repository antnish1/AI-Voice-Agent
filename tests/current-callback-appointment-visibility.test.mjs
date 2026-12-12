import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const pageView=readFileSync("src/app/(portal)/appointments/page.tsx","utf8");
const callback=readFileSync(new URL("../src/app/(portal)/callbacks/page-data.ts",import.meta.url),"utf8");
const appointments=readFileSync(new URL("../src/app/(portal)/appointments/page-data.ts",import.meta.url),"utf8");
const cutoff=readFileSync(new URL("../src/lib/crm-live-records.ts",import.meta.url),"utf8");
test("legacy callbacks and historical AI request list are hidden, not deleted",()=>{
 assert.match(callback,/crm_callbacks"\)\.select\("\*"\)\s*\.gte\("created_at",CRM_LIVE_RECORDS_SINCE\)/);
 assert.match(callback,/crm_voice_actions/);
 assert.equal((callback.match(/\.gte\("created_at",CRM_LIVE_RECORDS_SINCE\)/g)||[]).length,2);
 assert.match(callback,/if\(!itUser\)\{/);
 assert.match(callback,/callbacksQuery=callbacksQuery\.eq\("dealership_id",membership\.dealership_id\)/);
 assert.doesNotMatch(callback,/SarvamRequestQueue/);
 assert.doesNotMatch(callback,/\.delete\(/);
});
test("legacy appointments remain hidden in both calendar and manual tracker",()=>{
 assert.match(appointments,/from\("crm_appointments"\)\.select\("\*"\)/);
 assert.match(appointments,/\.gte\("created_at",CRM_LIVE_RECORDS_SINCE\)/);
 assert.match(pageView,/records=\{records\}/);
 assert.match(pageView,/WorkflowManager kind="appointments" records=\{records\}/);
 assert.doesNotMatch(appointments,/SarvamRequestQueue/);
});
test("appointment ledger does not filter or calculate legacy slot capacity",()=>{
 assert.doesNotMatch(appointments,/booking_slot_id|crm_booking_slots|frontier_generate_booking_slots/);
 assert.match(appointments,/\.range\(offset,offset\+499\)/);
 assert.match(cutoff,/2026-12-04T17:30:00\.000Z/);
});
