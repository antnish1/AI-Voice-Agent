import {NextResponse} from "next/server";
import {POST as bookAppointment} from "../../appointments/route";
import {POST as rescheduleAppointment} from "../../reschedule/route";
import {GET as lookupComplaint} from "../../service-complaint/route";

export const runtime="nodejs";
export const dynamic="force-dynamic";

/**
 * Sarvam does not expose the JSON body of a non-2xx tool response to the LLM:
 * it receives only "http status 422". Convert authorized business validation
 * failures into structured, explicit FAILURE results with HTTP 200.
 *
 * The underlying CRM routes keep their existing status codes, validation,
 * transactional behavior and authorization checks. No writes occur here.
 */
type Action="book"|"reschedule"|"complaint-lookup";
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const normalized=(v:unknown)=>str(v).toUpperCase().replace(/[^A-Z0-9]/g,"");
const reference=(v:unknown)=>/^\d{4,30}$/.test(str(v));
const errorCode=(v:unknown)=>/^[A-Z0-9_]{3,80}$/.test(str(v))?str(v):"CRM_ACTION_FAILED";
const fields=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};

function failure(action:Action,status:number,error:unknown){
 const code=errorCode(error);
 const description=action==="book"
  ?"NEW BOOKING WAS NOT SAVED. Do not claim a booking, issue any reference or reuse another vehicle's booking. Ask for corrections and explicit permission only if the customer still wants to book."
  :action==="reschedule"
  ?"EXISTING BOOKING WAS NOT CHANGED. Original appointment remains as last VERIFIED. Never tell caller the date, time, pickup or return was updated. Offer verification and retry only if explicitly requested."
  :"COMPLAINT LOOKUP FAILED. Do not say no case exists, do not invent a reference, and do not claim a complaint was recorded or forwarded.";
 return json({ok:false,crm_success:false,action_confirmed:false,booked:false,rescheduled:false,case_found:false,
  booking_reference:null,complaint_reference:null,error_code:code,original_http_status:status,
  message_to_agent:"CRM FAILURE "+code+". "+description});
}
export async function POST(req:Request,{params}:{params:Promise<{action:string}>}){
 const action=(await params).action;
 if(!["book","reschedule","complaint-lookup"].includes(action))return json({ok:false,error:"NOT_FOUND"},404);
 const op=action as Action;
 let body:Record<string,unknown>;
 try{body=fields(await req.clone().json());}
 catch{return failure(op,400,"INVALID_JSON");}
 try{
  let result:Response;
  if(op==="book")result=await bookAppointment(req);
  else if(op==="reschedule")result=await rescheduleAppointment(req);
  else{
   const url=new URL("/api/voice/service-complaint",req.url);
   url.searchParams.set("mobile",str(body.mobile));
   url.searchParams.set("vehicle_registration_number",str(body.vehicle_registration_number));
   if(str(body.complaint_reference))url.searchParams.set("complaint_reference",str(body.complaint_reference));
   result=await lookupComplaint(new Request(url.toString(),{method:"GET",headers:req.headers}));
  }
  // Invalid credentials must remain a real HTTP authentication failure.
  if(result.status===401||result.status===403)return json({ok:false,error:"Unauthorized"},result.status);
  let raw:Record<string,unknown>;
  try{raw=fields(await result.json());}catch{return failure(op,result.status,"CRM_INVALID_RESPONSE");}
  if(!result.ok||raw.ok!==true)return failure(op,result.status,raw.error);
  if(op==="book"){
   const verified=raw.booked===true&&reference(raw.booking_reference)&&
    normalized(raw.vehicle_registration_number)===normalized(body.vehicle_registration_number)&&
    !!normalized(body.vehicle_registration_number)&&str(raw.appointment_at);
   if(!verified)return failure(op,502,"BOOKING_NOT_CONFIRMED");
   return json({ok:true,crm_success:true,action_confirmed:true,booked:true,rescheduled:false,
    booking_reference:str(raw.booking_reference),appointment_at:str(raw.appointment_at),
    appointment_spoken_hindi:str(raw.appointment_spoken_hindi),
    vehicle_registration_number:str(raw.vehicle_registration_number),
    message_to_agent:"CRM SUCCESS: exact vehicle booking was SAVED; announce this exact reference and appointment once."});
  }
  if(op==="reschedule"){
   if(raw.rescheduled!==true||!reference(raw.booking_reference)||
      str(raw.booking_reference)!==str(body.booking_reference)||!str(raw.appointment_at))
    return failure(op,502,"RESCHEDULE_NOT_CONFIRMED");
   return json({ok:true,crm_success:true,action_confirmed:true,booked:false,rescheduled:true,
    booking_reference:str(raw.booking_reference),appointment_at:str(raw.appointment_at),
    appointment_spoken_hindi:str(raw.appointment_spoken_hindi),
    unchanged:raw.unchanged===true,
    message_to_agent:"CRM SUCCESS: original matched booking was rescheduled. Read this exact date/time and reference once."});
  }
  if(raw.case_found===true&&/^(?:C[0-9]{5}|CMP-[A-Z0-9]{6,30})$/.test(str(raw.complaint_reference))){
   return json({ok:true,crm_success:true,case_found:true,action_confirmed:false,
    complaint_reference:str(raw.complaint_reference),case_status:str(raw.case_status),
    complaint_category:str(raw.complaint_category),priority:str(raw.priority),
    human_followup_pending:raw.human_followup_pending===true,
    customer_statements:Array.isArray(raw.customer_statements)?raw.customer_statements:[],
    message_to_agent:"VERIFIED CRM OPEN CASE FOUND for exact phone+vehicle. Say the exact complaint reference; do not create another case."});
  }
  if(raw.case_found===false)return json({ok:true,crm_success:true,case_found:false,action_confirmed:false,
   complaint_reference:null,message_to_agent:"LOOKUP COMPLETED: no matching OPEN case for exact phone+vehicle. This does not prove no historical/closed complaint exists. Do not claim any record was saved."});
  return failure(op,502,"CASE_LOOKUP_NOT_CONFIRMED");
 }catch{return failure(op,503,"CRM_OPERATION_UNAVAILABLE");}
}
