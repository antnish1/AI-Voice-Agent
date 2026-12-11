import {GET as lookupComplaint} from "@/app/api/voice/service-complaint/route";
import {sarvamCrmResult} from "@/lib/sarvam-crm-response";
export const runtime="nodejs";export const dynamic="force-dynamic";
const value=(v:unknown)=>typeof v==="string"?v.trim():"";
export async function POST(req:Request){
 let body:Record<string,unknown>={};
 try{body=await req.json() as Record<string,unknown>;}catch{
  return Response.json({crm_success:false,case_found:false,action_confirmed:false,error_code:"INVALID_JSON",
   message_to_agent:"Complaint lookup was not completed; do not say no complaint exists."},{status:200});
 }
 const u=new URL("/api/voice/service-complaint",req.url);
 u.searchParams.set("mobile",value(body.mobile));
 u.searchParams.set("vehicle_registration_number",value(body.vehicle_registration_number));
 if(value(body.complaint_reference))u.searchParams.set("complaint_reference",value(body.complaint_reference));
 const result=await lookupComplaint(new Request(u,{method:"GET",headers:req.headers}));
 return sarvamCrmResult(result,"complaint_lookup");
}
