import {GET as getBookingStatus} from "@/app/api/voice/appointment-cancellation/route";
import {statusToolResult} from "@/lib/sarvam-cancel-response";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(req:Request){
 let body:Record<string,unknown>;
 try{body=await req.json() as Record<string,unknown>;}catch{
  return Response.json({crm_success:false,booking_found:false,error_code:"INVALID_JSON",
   message_to_agent:"Unable to check cancellation status. Never claim cancelled."},{status:200});
 }
 const text=(v:unknown)=>typeof v==="string"?v.trim():"";
 const url=new URL("/api/voice/appointment-cancellation",req.url);
 url.searchParams.set("mobile",text(body.mobile));
 url.searchParams.set("vehicle_registration_number",text(body.vehicle_registration_number));
 url.searchParams.set("booking_reference",text(body.booking_reference));
 const backend=await getBookingStatus(new Request(url,{method:"GET",headers:req.headers}));
 return statusToolResult(backend);
}
