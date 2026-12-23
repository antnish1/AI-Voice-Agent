import {NextResponse} from "next/server";
import {loadPageData as load0} from "@/app/(portal)/dashboard/page-data";
import {loadPageData as load1} from "@/app/(portal)/campaigns/page-data";
import {loadPageData as load2} from "@/app/(portal)/call-logs/page-data";
import {loadPageData as load3} from "@/app/(portal)/agents/page-data";
import {loadPageData as load4} from "@/app/(portal)/appointments/page-data";
import {loadPageData as load5} from "@/app/(portal)/callbacks/page-data";
import {loadPageData as load6} from "@/app/(portal)/driver-assignments/page-data";
import {loadPageData as load7} from "@/app/(portal)/pickup-drop/page-data";
import {loadPageData as load8} from "@/app/(portal)/settings/page-data";
import {loadPageData as load9} from "@/app/(portal)/settings/voice-profiles/page-data";
import {loadPageData as load10} from "@/app/(portal)/documents/page-data";
import {loadPageData as load11} from "@/app/(portal)/campaigns/[id]/outbound/page-data";
import {loadPageData as load12} from "@/app/(portal)/campaigns/[id]/progress/page-data";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request,{params}:{params:Promise<{module:string}>}){
 const {module}=await params;
 const started=performance.now();
 const query=new URL(request.url).searchParams;
 const searchParams=Promise.resolve(Object.fromEntries(query.entries()));
 const id=query.get("id")??"";
 let data:unknown;
 switch(module){
 case "dashboard": data=await load0({searchParams});break;
 case "campaigns": data=await load1({searchParams});break;
 case "call-logs": data=await load2({searchParams});break;
 case "agents": data=await load3({searchParams});break;
 case "appointments": data=await load4();break;
 case "callbacks": data=await load5();break;
 case "driver-assignments": data=await load6();break;
 case "pickup-drop": data=await load7();break;
 case "settings": data=await load8();break;
 case "voice-profiles": data=await load9();break;
 case "documents": data=await load10();break;
 case "campaign-outbound": data=await load11({params:Promise.resolve({id}),apiMode:true});break;
 case "campaign-progress": data=await load12({params:Promise.resolve({id})});break;
 default:return NextResponse.json({error:"Unknown module"},{status:404,headers});
 }
 const durationMs=Math.round(performance.now()-started);
 // Module and elapsed time only: never log query strings, customer data, or session tokens.
 console.info("[performance] portal page-data",JSON.stringify({module,durationMs}));
 return NextResponse.json(data??{error:"Not authorized"},{status:data?200:403,headers:{...headers,"Server-Timing":`portal;dur=${durationMs}`}});
}
