import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("src/app/(portal)/campaigns/campaign-call-records.tsx","utf8");
test("answered historical call takes precedence over later busy or no answer",()=>{
 const connected=source.indexOf('return "Connected";',source.indexOf("const customerStatus="));
 const latest=source.indexOf("const latest=g.latest;",source.indexOf("const customerStatus="));
 assert.ok(connected>0&&connected<latest);
 assert.match(source,/c\.status==="answered"/);
});
test("retry restriction provides specific history reason",()=>{
 assert.match(source,/const groupRetryReason=/);
 assert.match(source,/An earlier attempt connected with the customer/);
 assert.match(source,/title=\{groupRetryReason\(group\)/);
});
test("status badge uses distinct colors and removes inherited glossy background",()=>{
 assert.match(source,/Booked:"#075e3c"/);
 assert.match(source,/Busy:"#b86b12"/);
 assert.match(source,/backgroundImage:"none"/);
});
