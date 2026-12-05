import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const spoken = readFileSync(new URL("../src/lib/sarvam/verified-spoken-dates.ts",import.meta.url),"utf8");
const validate = readFileSync(new URL("../src/lib/sarvam/cohort-integrity.ts",import.meta.url),"utf8");

test("valid CRM dates are spoken without separate verification flags",()=>{
  assert.match(spoken,/verifiedSpokenDate\(vars\.last_service_date\?\?""\)/);
  assert.match(spoken,/verifiedSpokenDate\(vars\.next_service_due_date\?\?""\)/);
  assert.doesNotMatch(spoken,/service_schedule_verified|time_due_verified|!verified/);
});
test("dates still get strict calendar validation",()=>{
  assert.match(spoken,/date\.toISOString\(\)\.slice\(0,10\)!==value/);
  assert.match(validate,/new Date\(value\)\.toISOString\(\)\.slice\(0,10\)!==value/);
});
test("campaign launch does not require separate proof-of-date booleans",()=>{
  assert.doesNotMatch(validate,/service_schedule_verified=TRUE needs/);
  assert.doesNotMatch(validate,/time_due_verified=TRUE needs/);
});
