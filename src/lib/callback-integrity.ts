/**
 * Callback timing and case identity must be distinct from a row's creation
 * timestamp. requested_at is NOT evidence of a customer-agreed time.
 */
export type CallbackTimeRecord={
 preferred_callback_at?:string|null;
 customer_followup_date?:string|null;
 requested_at?:string|null;
 notes?:string|null;
 source?:string|null;
 callback_mode?:string|null;
};
export function callbackCaseReference(reason:string):string|null{
 return reason.toUpperCase().match(/\b(?:C[0-9]{5}|CMP-[A-Z0-9]{6,30})\b/)?.[0]??null;
}
export function matchingCallbackTask(notes:string|null|undefined,prefix:string,reason:string,reference:string|null):boolean{
 const saved=notes??"";
 if(reference){
  if(!saved.toUpperCase().includes(reference))return false;
  return saved.startsWith(prefix)||saved.startsWith("Complaint "+reference+":");
 }
 return saved.startsWith(prefix)&&saved.includes(reason.slice(0,100));
}
export function customerPreferredCallbackAt(record:CallbackTimeRecord):string|null{
 if(record.preferred_callback_at)return record.preferred_callback_at;
 // Date-only KIA callbacks must never appear with their record creation time
 // falsely presented as the customer's explicitly agreed calling hour.
 if(record.customer_followup_date)return null;
 const notes=record.notes??"";
 // Backward compatibility: only infer legacy times from explicit confirmation
 // or portal-entered scheduled human calls, NEVER from complaint-created NOW().
 if(record.source==="verified_call_result"&&record.requested_at)return record.requested_at;
 if(record.source==="manual"&&!notes.startsWith("Complaint ")&&
    !notes.includes("No specific callback time agreed")&&
    (!notes.startsWith("Voice advisor request [")||notes.includes("Customer preferred callback date/time requested.")))
  return record.requested_at??null;
 return null;
}
