import {getCustomerContextForTenant} from "@/app/api/voice/customer-context/route";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request){return getCustomerContextForTenant(request,"kia");}
