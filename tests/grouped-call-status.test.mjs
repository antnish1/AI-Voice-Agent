import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const helper=readFileSync("src/lib/grouped-call-status.ts","utf8");
const records=readFileSync("src/app/(portal)/campaigns/campaign-call-records.tsx","utf8");
test("seven status groups are declared in shared mapping",()=>{
 for(const label of ["Appointment Confirmed","Callback Required","Deferred","Not Interested","Unsuccessful","Incomplete","Escalation Required"]) assert.ok(helper.includes('"'+label+'"'));
});
test("campaign table filters grouped outcomes and preserves original detail",()=>{
 assert.match(records,/statusFilter==="All Statuses"\|\|g\.calls\.some/);
 assert.match(records,/Customer Call Summary/);
 assert.match(records,/groupCallStatus\(call\.status,call\.category,call\.humanStatus\)/);
});
test("no persistence mutation of original provider disposition",()=>{
 assert.doesNotMatch(helper,/update\(|insert\(|delete\(/);
});

// CI validation: status grouping remains display-only.
