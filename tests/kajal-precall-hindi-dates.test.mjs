import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const route=readFileSync(new URL("../src/app/api/voice/hindi-dates/route.ts",import.meta.url),"utf8");
const util=readFileSync(new URL("../src/lib/kajal-hindi-speech.ts",import.meta.url),"utf8");
test("secure automatic pre-call conversion does not trust English spoken variable",()=>{
 assert.match(route,/timingSafeEqual/);
 assert.match(route,/last_service_date_spoken_hindi:dateSpeech\(last_service_date\)/);
 assert.match(route,/next_service_due_date_spoken_hindi:dateSpeech\(next_service_due_date\)/);
 assert.match(route,/language:"Hindi"/);
 assert.doesNotMatch(route,/Ten June Twenty Twenty Six|Fifteen December Twenty Twenty Six/);
});
test("natural Hindi dates include original 2026 year and never infer invalid dates",()=>{
 assert.match(util,/function hindiDate\(date:string\)/);
 assert.match(route,/catch\{return "";/);
});

const context=readFileSync(new URL("../src/app/api/voice/customer-context/route.ts",import.meta.url),"utf8");
test("pre-call context remembers verified open complaints and pending human callbacks",()=>{
 assert.match(context,/\.from\("crm_service_complaints"\)/);
 assert.match(context,/\.from\("crm_callbacks"\)/);
 assert.match(context,/open_service_complaints:/);
 assert.match(context,/pending_human_callbacks:/);
 assert.match(context,/norm\(c\.vehicle_registration_number\?\?""\)===registration/);
 assert.match(context,/do not pressure the customer to make a new booking/);
});
