import {POST as bookAppointment} from "@/app/api/voice/appointments/route";
import {sarvamCrmResult} from "@/lib/sarvam-crm-response";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(req:Request){
 const result=await bookAppointment(req);
 return sarvamCrmResult(result,"book");
}
