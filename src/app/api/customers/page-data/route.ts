import {loadCustomers} from "@/app/(portal)/customers/customer-data";
import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const started=performance.now();
 try{const p=new URL(request.url).searchParams;const data=await loadCustomers({q:p.get("q")??"",page:p.has("summary")?"1":p.get("page")??"",campaign:p.get("campaign")??"",dealer:p.get("dealer")??"",summary:"all"});const duration=Math.round(performance.now()-started);
  console.info("[performance] customers page-data",JSON.stringify({durationMs:duration,rows:data?.customers?.length??0}));
  return NextResponse.json(data??{error:"Access required"},{status:data?200:403,headers:{"Cache-Control":"private, no-store","Server-Timing":`customers;dur=${duration}`}});}
 catch{return NextResponse.json({error:"Unable to load customers"},{status:500,headers:{"Cache-Control":"private, no-store"}});}
}
