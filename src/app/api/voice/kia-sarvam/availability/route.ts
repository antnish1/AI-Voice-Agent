import {getAvailabilityForTenant} from "@/app/api/voice/appointments/route";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request){return getAvailabilityForTenant(request,"kia");}
