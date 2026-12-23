import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const schema=readFileSync("src/lib/sarvam/agent-cohort-schemas.ts","utf8");
const launch=readFileSync("src/app/api/sarvam/launch/route.ts","utf8");
test("Anjali v24 supports customer-specific PSF variables",()=>{
 assert.match(schema,/\["PSF-KIA-7061c807-0b27"\]\[24\]/);
 assert.match(schema,/vehicle_registration_last4/);
 assert.match(schema,/service_advisor/);
});
test("PSF launch requires matching configured agent version without a mandatory intro test",()=>{
 assert.doesNotMatch(launch,/intro_personalization_verified/);
 assert.match(launch,/profile\.app_version!==version/);
});
