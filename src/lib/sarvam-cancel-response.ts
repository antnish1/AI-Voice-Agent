/** The voice executor can mark HTTP calls as successful even when CRM rejects them.
 * Never expose a false cancellation success; keep failure transport 200 so
 * the model receives explicit backend failure information.
 */
const noCache={"Cache-Control":"private, no-store"};
const refOk=(v:unknown)=>typeof v==="string"&&/^\d{4,30}$/.test(v);
const safe=(v:unknown)=>typeof v==="string"?v.trim():"";
async function payload(response:Response):Promise<Record<string,unknown>>{
 try{const value:unknown=await response.json();
  if(value&&typeof value==="object"&&!Array.isArray(value))return value as Record<string,unknown>;
 }catch{/* fail closed */}
 return {};
}
export async function cancelToolResult(response:Response):Promise<Response>{
 if(response.status===401||response.status===403)
  return Response.json({crm_success:false,action_confirmed:false,cancelled:false,error_code:"UNAUTHORIZED"},{status:401,headers:noCache});
 const body=await payload(response),verified=response.ok&&body.ok===true&&body.booking_status==="cancelled"&&refOk(body.booking_reference);
 const cancelled=verified&&body.cancelled===true&&body.already_cancelled!==true;
 const alreadyCancelled=verified&&body.already_cancelled===true&&body.cancelled===false;
 const success=cancelled||alreadyCancelled;
 const code=success?null:safe(body.error)||"CANCELLATION_UNAVAILABLE";
 return Response.json({
  crm_success:success,action_confirmed:cancelled,cancelled,already_cancelled:alreadyCancelled,
  booking_status:success?"cancelled":null,booking_reference:success?body.booking_reference:null,
  error_code:code,
  message_to_agent:cancelled?"VERIFIED CRM CANCELLED: the exact customer phone, vehicle and booking reference was changed to cancelled. Now and only now say the booking is cancelled.":
    alreadyCancelled?"VERIFIED CRM STATUS: appointment was ALREADY cancelled before this request. Say it was already cancelled, NOT that you just cancelled it.":
    "CRM CANCEL FAILED ("+code+"). Booking status NOT changed. NEVER say 'cancelled' or 'no active booking'; tell customer cancellation could not be confirmed, and offer staff assistance."
 },{status:200,headers:noCache});
}
export async function statusToolResult(response:Response):Promise<Response>{
 if(response.status===401||response.status===403)
  return Response.json({crm_success:false,booking_found:false,error_code:"UNAUTHORIZED"},{status:401,headers:noCache});
 const body=await payload(response);
 const validStatus=["confirmed","pending","requested","completed","cancelled"].includes(safe(body.booking_status));
 const found=response.ok&&body.ok===true&&body.booking_found===true&&validStatus&&refOk(body.booking_reference);
 const notFound=response.ok&&body.ok===true&&body.booking_found===false;
 const success=found||notFound;
 const code=success?null:safe(body.error)||"BOOKING_STATUS_UNAVAILABLE";
 return Response.json({
  crm_success:success,booking_found:found,
  booking_reference:found?body.booking_reference:null,
  booking_status:found?body.booking_status:null,
  active:found&&(body.booking_status==="confirmed"||body.booking_status==="pending"),
  appointment_spoken_hindi:found?safe(body.appointment_spoken_hindi):null,
  error_code:code,
  message_to_agent:found?
   "VERIFIED CRM STATUS: exact vehicle booking "+body.booking_reference+" is "+body.booking_status+". This is the current database state; do not claim it changed. If status confirmed, NEVER say it is cancelled. If cancelled, say it was already cancelled.":
   notFound?"CRM verified: no appointment matched that exact booking reference AND phone AND vehicle. Do not make up a status or expose another customer's reference.":
   "CRM STATUS LOOKUP FAILED ("+code+"). You cannot tell whether this booking is cancelled. Never say 'no booking' or 'cancelled'; offer to check with staff."
 },{status:200,headers:noCache});
}
