import {loadCustomers} from "@/app/(portal)/customers/customer-data";
import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 try{const p=new URL(request.url).searchParams;const data=await loadCustomers({q:p.get("q")??"",page:p.has("summary")?"1":p.get("page")??"",campaign:p.get("campaign")??"",dealer:p.get("dealer")??"",summary:"all"});return NextResponse.json(data??{error:"Access required"},{status:data?200:403,headers:{"Cache-Control":"private, no-store"}});}
 catch{return NextResponse.json({error:"Unable to load customers"},{status:500,headers:{"Cache-Control":"private, no-store"}});}
}
