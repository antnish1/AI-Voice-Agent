import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const schema=readFileSync("src/lib/sarvam/agent-cohort-schemas.ts","utf8");
const snapshot=readFileSync("src/lib/sarvam/voice-discovery-snapshot.ts","utf8");
test("Kajal latest committed service versions retain all approved CSV fields",()=>{
 assert.match(schema,/\[76,77,78,79,80,81,82,83,84\]/);
 assert.match(schema,/last_service_date_spoken/);
 assert.match(schema,/next_service_due_date_spoken/);
});
test("dedicated V77 successor is discoverable independently of original immutable V77",()=>{
 assert.match(schema,/Kajal---Ded-39fc1dd7-5b53/);
 assert.match(snapshot,/Kajal---Ded-39fc1dd7-5b53/);
 assert.match(snapshot,/Dedicated Service Callback/);
 assert.match(snapshot,/"versions":\[84,83,82,81/);
});
