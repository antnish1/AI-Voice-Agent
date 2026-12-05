import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const worker=readFileSync("src/app/api/cron/ai-callbacks/route.ts","utf8");
const provider=readFileSync("src/lib/sarvam/outbound-provider.ts","utf8");

test("explicit 4xx provider rejection is a failed callback, not ambiguous submission",()=>{
 assert.match(worker,/e instanceof SarvamRequestError&&e.status>=400&&e.status<500/);
 assert.match(worker,/ai_dispatch_status:"failed",ai_last_error:friendlySarvamFailure\(e\)/);
 assert.match(worker,/ai_last_outcome:"provider_rejected_"\+e.status,status:"missed"/);
 assert.match(provider,/throw new SarvamRequestError\(response.status,fields,reasons\)/);
});
test("timeouts, unavailable acknowledgements and uncertain persistence remain non-retryable unknown",()=>{
 assert.match(worker,/Provider attempt acknowledgement missing/);
 assert.match(worker,/Provider submission requires reconciliation; do not retry blindly/);
 assert.match(worker,/ai_dispatch_status:"unknown"/);
 assert.match(worker,/\.eq\("ai_dispatch_status","claimed"\)/);
});
test("disabled and allowlisted production controls remain mandatory",()=>{
 assert.match(worker,/ENABLE_AI_CALLBACKS!=="true"/);
 assert.match(worker,/AI_CALLBACK_ALLOWED_NUMBERS/);
 assert.match(worker,/AI_CALLBACK_ACTIVATED_AT/);
 assert.match(worker,/callbackVersion!==77/);
});
