import {NextResponse} from "next/server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
/** Recording playback is disabled site-wide; recordings and transcripts are retained. */
export async function GET(){return NextResponse.json({error:"Call recording playback is disabled"},{status:403,headers:{"Cache-Control":"private, no-store"}});}
