import {POST as rescheduleAppointment} from "@/app/api/voice/reschedule/route";
import {sarvamCrmResult} from "@/lib/sarvam-crm-response";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(req:Request){
 const result=await rescheduleAppointment(req);
 return sarvamCrmResult(result,"reschedule");
}
