import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../src/lib/sarvam/manual-retry.ts",import.meta.url),"utf8");
test("manual retry defaults to two additional attempts and ten minutes",()=>{
 assert.match(source,/attempts:2,intervalMinutes:10/);
});
test("manual retries block completed outcomes, opt-outs, callbacks and in-flight attempts",()=>{
 for(const token of ["c.optedOut","c.appointment||c.completedFeedback","c.callbackPending","c.activeAttempt||c.pendingRetry","c.humanStatus===\"human\"","c.humanStatus===\"voicemail\""])
  assert.ok(source.includes(token),token);
});
test("only transport failures are retryable, never all incomplete calls",()=>{
 assert.match(source,/\["busy","no_answer","not_answered","failed"\]/);
 assert.doesNotMatch(source,/\["busy","no_answer","not_answered","failed","answered"\]/);
});
test("retry windows are evaluated in IST and must respect permitted weekdays",()=>{
 assert.match(source,/330\*60000/);
 assert.match(source,/schedule.days.includes/);
 assert.match(source,/candidate<utc\(end\)/);
});
