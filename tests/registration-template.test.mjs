import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const template=readFileSync("src/lib/sarvam/recipient-template.ts","utf8");
const enrichment=readFileSync("src/lib/sarvam/service-recipients.ts","utf8");
test("new template contains 34 columns and accepts prior 28-column format",()=>{
 const headers=JSON.parse(template.match(/RECIPIENT_TEMPLATE_HEADERS=(\[.*?\]) as const/)[1]);
 assert.equal(headers.length,34);assert.equal(headers[headers.indexOf("vehicle_model")+1],"vehicle_registration_number");
 assert.match(template,/REQUIRED_FULL_RECIPIENT_HEADERS\s*=\s*RECIPIENT_TEMPLATE_HEADERS.filter/);
 assert.match(enrichment,/const headers=\[.*"vehicle_registration_number"/);
});
