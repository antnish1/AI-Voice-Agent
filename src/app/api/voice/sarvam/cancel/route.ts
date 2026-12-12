import {POST as cancelAppointment} from "@/app/api/voice/appointment-cancellation/route";
import {cancelToolResult} from "@/lib/sarvam-cancel-response";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(req:Request){
 const backend=await cancelAppointment(req);
 return cancelToolResult(backend);
}
