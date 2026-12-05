import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const route=readFileSync("src/app/api/voice/appointments/route.ts","utf8");
test("backend blocks connectivity answers even when they contain affirmative words",()=>{
 assert.match(route,/CONNECTIVITY_REPLY_NOT_BOOKING_CONSENT/);
 assert.match(route,/customer_approved/);
 const match=route.match(/if\((\/\(\?:आवाज.*?\/i)\.test\(actualApproval\)\)/);
 assert.ok(match,"audio reply rejection regex must precede approval check");
 const connectivity=Function("return "+match[1])();
 for(const phrase of ["हाँ जी आ रही है","हाँ आवाज़ आ रही है","Yes I can hear you","haan line par hoon","हां सुनाई दे रही है"]){
  assert.equal(connectivity.test(phrase),true,phrase);
 }
 for(const phrase of ["हाँ, आप booking confirm कर दीजिए","Please book ten AM","जी, यह appointment पक्का कर दीजिए"]){
  assert.equal(connectivity.test(phrase),false,phrase);
 }
 assert.ok(route.indexOf("CONNECTIVITY_REPLY_NOT_BOOKING_CONSENT")<route.indexOf("if(!hasExplicitApproval(actualApproval))"));
});
