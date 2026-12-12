import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const src=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const moduleFrom=async file=>{
 const code=ts.transpileModule(src(file),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 return import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
};
const {explicitCancellation}=await moduleFrom("../src/lib/voice-cancel-consent.ts");
const {cancelToolResult,statusToolResult}=await moduleFrom("../src/lib/sarvam-cancel-response.ts");
test("customer's explicit booking cancellation authorizes operation only when imperative",()=>{
 for(const phrase of ["कैंसल कर दो इसको यार मैडम","कैंसल ही कर दो","कैंसिल कर दीजिए","बुकिंग रद्द कर दो","cancel this booking","cancel kar do"])
  assert.equal(explicitCancellation(phrase),true,phrase);
 for(const phrase of ["मैंने अभी तो कैंसल करा दिया था","already cancelled","don't cancel","कैंसल मत करना","कैंसिल कर दिया","cancelled already","नहीं धन्यवाद","हाँ","रद्द मत करना"])
  assert.equal(explicitCancellation(phrase),false,phrase);
});
test("only database confirmed status can produce a successful spoken cancellation",async()=>{
 const ok=await cancelToolResult(Response.json({ok:true,cancelled:true,already_cancelled:false,booking_status:"cancelled",booking_reference:"10019"}));
 assert.deepEqual(await ok.json(),{
  crm_success:true,action_confirmed:true,cancelled:true,already_cancelled:false,
  booking_status:"cancelled",booking_reference:"10019",error_code:null,
  message_to_agent:"VERIFIED CRM CANCELLED: the exact customer phone, vehicle and booking reference was changed to cancelled. Now and only now say the booking is cancelled."
 });
 const conflict=await cancelToolResult(Response.json({ok:false,cancelled:false,error:"CANCELLATION_NOT_ALLOWED"},{status:409}));
 const failed=await conflict.json();
 assert.equal(failed.cancelled,false);
 assert.equal(failed.crm_success,false);
 assert.equal(failed.booking_reference,null);
 const missingProof=await cancelToolResult(Response.json({ok:true,cancelled:true,booking_reference:"10019",booking_status:"confirmed"}));
 assert.equal((await missingProof.json()).crm_success,false);
 const fakeRef=await cancelToolResult(Response.json({ok:true,cancelled:true,booking_reference:"10018",booking_status:"confirmed"}));
 assert.equal((await fakeRef.json()).action_confirmed,false);
});
test("already cancelled is not misreported as a new cancellation",async()=>{
 const r=await cancelToolResult(Response.json({ok:true,cancelled:false,already_cancelled:true,booking_status:"cancelled",booking_reference:"10019"}));
 const a=await r.json();
 assert.equal(a.crm_success,true);
 assert.equal(a.action_confirmed,false);
 assert.equal(a.cancelled,false);
 assert.equal(a.already_cancelled,true);
});
test("fresh booking status distinguishes confirmed from cancelled and status failure",async()=>{
 for(const s of ["confirmed","cancelled"]){
  const a=await statusToolResult(Response.json({ok:true,booking_found:true,booking_reference:"10019",booking_status:s}));
  const b=await a.json();
  assert.equal(b.crm_success,true);
  assert.equal(b.booking_status,s);
  assert.equal(b.active,s==="confirmed");
 }
 const failure=await statusToolResult(Response.json({ok:false,error:"CRM_UNAVAILABLE"},{status:503}));
 assert.equal((await failure.json()).crm_success,false);
 const notFound=await statusToolResult(Response.json({ok:true,booking_found:false}));
 assert.equal((await notFound.json()).booking_found,false);
});
test("cancel API uses authorized exact-scope matching, atomic compare-and-set and no synthetic writes",()=>{
 const route=src("../src/app/api/voice/appointment-cancellation/route.ts");
 assert.match(route,/timingSafeEqual/);
 assert.match(route,/customer_cancellation_statement/);
 assert.match(route,/EXPLICIT_CANCELLATION_CONSENT_REQUIRED/);
 assert.match(route,/\.eq\("booking_reference",s\.reference\)/);
 assert.match(route,/\.eq\("mobile",s\.mobile\)/);
 assert.match(route,/\.eq\("vehicle_registration_number",s\.vehicle\)/);
 assert.match(route,/\.eq\("status",existing\.status\)/);
 assert.match(route,/\.update\(\{status:"cancelled"\}\)/);
 assert.match(route,/saved\.status!=="cancelled"/);
 assert.match(route,/existing\.status==="cancelled"/);
 assert.match(route,/export async function GET/);
 assert.match(route,/export async function POST/);
 assert.doesNotMatch(route,/booking_reference\s*:\s*"10019"/);
 const cancel=src("../src/app/api/voice/sarvam/cancel/route.ts");
 const status=src("../src/app/api/voice/sarvam/appointment-status/route.ts");
 assert.match(cancel,/cancelToolResult/);
 assert.match(status,/statusToolResult/);
 assert.match(status,/GET as getBookingStatus/);
});
test("next-call existing booking routing ignores cancelled appointments",()=>{
 const customer=src("../src/app/api/voice/customer-context/route.ts");
 assert.match(customer,/\.in\("status",\["confirmed","pending","cancelled"\]\)/);
 assert.match(customer,/a.status!=="cancelled"/);
 assert.match(customer,/norm\(a\.vehicle_registration_number\?\?""\)===registration/);
});
