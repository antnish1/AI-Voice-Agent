"use client";
/** Recording playback is disabled across the CRM. Retained as a safe fallback for older callers. */
export function CallRecordingPlayer(_props:{callId:string;duration:string|number|null|undefined}){
 return <button type="button" disabled aria-label="Play call recording (disabled)" title="Call recording playback is disabled">Play recording</button>;
}
