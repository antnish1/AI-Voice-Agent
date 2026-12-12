import {PATCH as updateComplaint} from "@/app/api/voice/service-complaint/route";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(req:Request){
 const backend=await updateComplaint(new Request(req.url,{method:"PATCH",headers:req.headers,body:await req.text()}));
 if(backend.status===401||backend.status===403)return backend;
 const data=await backend.json() as Record<string,unknown>;
 const ok=backend.ok&&data.ok===true;
 return Response.json({...data,crm_success:ok,action_confirmed:ok,
  message_to_agent:ok?
   "CRM verified: existing complaint "+data.complaint_reference+" retained. "+(data.statement_added?"Statement appended.":"Statement previously present.")+" Do NOT claim a new case or new callback.":
   "Complaint update failed. Do NOT claim a correction was saved."},
  {status:200,headers:{"Cache-Control":"private, no-store"}});
}
