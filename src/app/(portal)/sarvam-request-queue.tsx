"use client";
import type {loadSarvamRequests} from "./sarvam-request-data";
export function SarvamRequestQueue({requests}:{requests:Awaited<ReturnType<typeof loadSarvamRequests>>}){
 if(!requests)return <p role="alert">AI request records could not be loaded.</p>;
 return <section className="crm-panel" style={{marginTop:16}}><div className="panel-title"><h2>AI-captured requests ({requests.length})</h2></div><p className="muted">Historical call requests; verify with the customer before scheduling. These are not confirmed bookings.</p><div className="tablewrap"><table className="crm-table"><thead><tr><th>Customer</th><th>Mobile</th><th>Call date</th><th>Preferred date / time</th><th>Details</th><th>Status</th></tr></thead><tbody>{requests.map(r=><tr key={r.id}><td>{r.name||"—"}</td><td>{r.dialed_number||"—"}</td><td>{r.started_at?new Date(r.started_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}):"—"}</td><td>{r.preferred||"Not specified"}</td><td style={{whiteSpace:"normal",maxWidth:380}}>{r.details||"—"}</td><td>Requested</td></tr>)}{!requests.length&&<tr><td colSpan={6}>No AI-captured requests.</td></tr>}</tbody></table></div></section>;
}
