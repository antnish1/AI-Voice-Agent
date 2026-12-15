import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("reports and call logs share verified campaign recipient mapping without guessing by phone",()=>{const page=readFileSync("src/app/api/reports/data/route.ts","utf8");const fields=readFileSync("src/lib/report-fields.ts","utf8");assert.match(page,/loadCallRecipientDetails\(supabase,calls\)/);assert.match(page,/verified.get\(callRecipientKey\(c\)\)/);assert.match(page,/const exact=reg\?candidates.filter/);assert.match(page,/operations\(str\(c.customer_id\),str\(c.id\)\),recipient/);assert.match(fields,/verified\?\.registration_number\|\|get\("registration_number"\)\|\|get\("vehicle_registration_number"\)/);});
