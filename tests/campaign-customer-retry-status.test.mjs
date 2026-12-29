import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/campaigns/campaign-call-records.tsx","utf8");
const api=readFileSync("src/app/api/sarvam/manual-retry/route.ts","utf8");
test("customer outcome badge uses the shared classifier and exposes its reason",()=>{
 assert.match(ui,/customerOutcome\(ordered\)/);
 assert.match(ui,/title=\{group\.outcome\.reason\}/);\n assert.doesNotMatch(ui,/>\{group\.outcome\.reason\}<\/small>/);
 assert.match(ui,/Latest: \{visibleCallStatus\(classifyCall\(latest\)\)\}/);
});
test("checkbox supports unchecking without opening row",()=>{
 assert.match(ui,/onClick=\{e=>e\.stopPropagation\(\)\}/);
 assert.match(ui,/old\.filter\(phone=>phone!==group\.phone\)/);
});
test("retry eligibility considers all original and linked retry calls",()=>{
 assert.match(api,/\.in\("sarvam_campaign_id",providerIds\)/);
 assert.match(api,/const hasConversation=history\.some/);
 assert.match(api,/if\(hasConversation\)/);
});
