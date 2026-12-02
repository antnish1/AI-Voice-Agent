type CallFields={status?:unknown;started_at?:unknown;attempted_at?:unknown;ended_at?:unknown;last_synced_at?:unknown};
const valid=(value:unknown):string|null=>typeof value==="string"&&Number.isFinite(Date.parse(value))?new Date(value).toISOString():null;
export function hasTerminalCallOutcome(call:CallFields):boolean{
 const status=String(call.status??"").trim().toLowerCase().replace(/[\s-]+/g,"_");
 return !!valid(call.ended_at)||["answered","busy","no_answer","not_answered","failed","cancelled","canceled"].includes(status);
}
export function callReportingDate(call:CallFields):{date:string|null;source:"started"|"attempted"|"ended"|"synced"|null}{
 const started=valid(call.started_at);if(started)return {date:started,source:"started"};
 const attempted=valid(call.attempted_at);if(attempted)return {date:attempted,source:"attempted"};
 const ended=valid(call.ended_at);if(ended)return {date:ended,source:"ended"};
 const synced=valid(call.last_synced_at);return {date:synced,source:synced?"synced":null};
}
