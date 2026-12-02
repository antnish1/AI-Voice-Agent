// Analytics display timestamps were verified against UTC interaction records as IST.
export function attemptTimestamp(value:unknown):string|null{
 if(typeof value!=="string")return null;
 const s=value.trim();
 if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(s)){
  const t=Date.parse(s);return Number.isFinite(t)?new Date(t).toISOString():null;
 }
 const m=/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}), (\d{4}), (\d{1,2}):(\d{2}):(\d{2}) (AM|PM)$/i.exec(s);
 if(!m)return null;
 const month=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(m[1].toLowerCase())+1;
 const day=Number(m[2]),year=Number(m[3]),hour=Number(m[4]),minute=Number(m[5]),second=Number(m[6]);
 if(day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate()||hour<1||hour>12||minute>59||second>59)return null;
 return new Date(Date.UTC(year,month-1,day,hour%12+(m[7].toUpperCase()==="PM"?12:0),minute,second)-19800000).toISOString();
}
