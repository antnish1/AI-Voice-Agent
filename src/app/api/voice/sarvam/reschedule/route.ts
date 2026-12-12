import {POST as rescheduleAppointment} from "@/app/api/voice/reschedule/route";
import {sarvamCrmResult} from "@/lib/sarvam-crm-response";
import {checkCustomerBookingDate} from "@/lib/voice-booking-intent";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(req:Request){
 let body:Record<string,unknown>;
 try{body=await req.json() as Record<string,unknown>;}
 catch{return Response.json({crm_success:false,action_confirmed:false,rescheduled:false,error_code:"INVALID_JSON",message_to_agent:"CRM booking not completed; ask for exact date."},{status:200});}
 const date=typeof body.appointment_date==="string"?body.appointment_date:"";
 const phrase=typeof body.customer_date_phrase==="string"?body.customer_date_phrase:"";
 const check=checkCustomerBookingDate(date,phrase);
 if(!check.valid){
  return Response.json({crm_success:false,action_confirmed:false,rescheduled:false,error_code:check.code,
   message_to_agent:"No CRM write. The customer's date request is ambiguous or inconsistent with the India-local calendar. Ask for the customer's exact calendar DATE and confirm it; do not assume this weekend means a particular day."},{status:200});
 }
 // Always transmit the actual validated weekday to the authoritative writer.
 // Agent-supplied weekdays cannot bypass the server-side calendar.
 body.customer_requested_weekday=check.weekday;
 const forwarded=new Request(req.url,{method:"POST",headers:req.headers,body:JSON.stringify(body)});
 const result=await rescheduleAppointment(forwarded);
 return sarvamCrmResult(result,"reschedule");
}
