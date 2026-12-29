import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const code=stripTypeScriptTypes(readFileSync('src/lib/campaign-call-outcome.ts','utf8'));
const {classifyCall,customerOutcome,customerSpeech}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const base={id:'a',status:'answered',humanStatus:'unknown',duration:0,summary:'',transcript:[]};
const speech=[{role:'agent',en_text:'Hello'},{role:'user',en_text:'Yes, speaking.'}];
const human={...base,duration:30,transcript:speech};
test('zero seconds and agent-only transcripts never prove a conversation',()=>{
 for(const transcript of [[],[{role:'agent',en_text:'Service due'}],'unstructured text']){
  assert.equal(classifyCall({...base,transcript}).status,'Pending');
  assert.equal(classifyCall({...base,humanStatus:'human',duration:12,summary:'Hello',transcript}).human,false);
 }
});
test('machine evidence overrides duration and conflicting human flags need review',()=>{
 assert.equal(classifyCall({...base,duration:17,summary:'The call was answered by a voicemail.'}).reason,'Voicemail');
 assert.equal(classifyCall({...base,humanStatus:'human',summary:'The call was answered by a voicemail.'}).status,'Pending');
});
test('provider failures and busy/no answer retain truthful results at zero seconds',()=>{
 assert.equal(classifyCall({...base,status:'busy'}).reason,'Busy');
 assert.equal(classifyCall({...base,status:'no_answer'}).reason,'No answer');
 assert.equal(classifyCall({...base,status:'failed'}).status,'Call Failed');
});
test('agent booking claim is not a verified CRM booking',()=>{
 assert.equal(classifyCall({...human,output:{management_outcome_code:'A1',booking_reference:'synthetic'}}).status,'Action Required');
 assert.equal(classifyCall({...human,appointment:true}).status,'Booked');
 assert.equal(classifyCall({...human,appointment:false,output:{appointment_requested:true}}).status,'Action Required');
});
test('callback saved vs requested remains explicit',()=>{
 assert.equal(classifyCall({...human,callbackRecorded:true}).reason,'Callback recorded in CRM');
 assert.equal(classifyCall({...human,output:{callback_required:true}}).reason,'Callback requested; verify CRM task');
});
test('later unsuccessful retry preserves request; later human decision replaces it',()=>{
 const request={...human,output:{callback_required:true}};
 const busy={...base,id:'b',status:'busy'};
 assert.equal(customerOutcome([request,busy]).callId,'a');
 assert.equal(customerOutcome([request,{...human,id:'c',output:{call_disposition:'SERVICE_DECLINED'}}]).status,'Closed');
});
test('sold/wrong-number ambiguous legacy codes require review',()=>{
 assert.equal(classifyCall({...human,output:{management_outcome_code:'S2'}}).status,'Pending');
 assert.equal(classifyCall({...human,output:{call_disposition:'VEHICLE_SOLD'}}).reason,'Vehicle sold');
});
test('declined service is not DNC; explicit DNC remains sticky',()=>{
 const closed={...human,output:{call_disposition:'SERVICE_DECLINED'}};
 assert.notEqual(classifyCall(closed).reason,'Do not call');
 assert.equal(customerOutcome([{...human,output:{do_not_call:true}},human]).reason,'Do not call');
});
test('JSON transcript is parsed and silence markers are excluded',()=>{
 assert.equal(customerSpeech(JSON.stringify(speech)),true);
 assert.equal(customerSpeech([{role:'user',en_text:'[silence]'}]),false);
});
test('only explicitly supported no-contact outcomes are retryable',()=>{
 assert.equal(classifyCall({...base,summary:'Customer did not respond',duration:40}).retryable,true);
 assert.equal(classifyCall(human).retryable,false);
 assert.equal(classifyCall(base).retryable,false);
});
test('an acknowledgement alone does not erase an unresolved request',()=>{
 assert.equal(customerOutcome([{...human,output:{callback_required:true}},{...human,id:'later'}]).callId,'a');
});
test('settled zero-second result stays under review, never Connected',()=>{
 assert.equal(classifyCall({...base,resultFinal:true}).reason,'Needs review: no verified customer response');
});
test('an active CRM booking survives a later unanswered retry',()=>{
 assert.equal(customerOutcome([{...human,appointment:true},{...base,id:'later',status:'no_answer'}]).status,'Booked');
});
const outcomeUrl='data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const retryCode=stripTypeScriptTypes(readFileSync('src/lib/sarvam/manual-retry.ts','utf8').replace('"../campaign-call-outcome"',JSON.stringify(outcomeUrl)));
const {retryHasConversation,manualRetryEligibility}=await import('data:text/javascript;base64,'+Buffer.from(retryCode).toString('base64'));
test('server retry helper distinguishes machine/silence from unresolved and human outcomes',()=>{
 assert.equal(retryHasConversation({status:'answered',human_status:'unknown',transcript:[],output_variables:{call_summary:'No response from customer'}}),false);
 assert.equal(retryHasConversation({status:'answered',human_status:'unknown',transcript:[]}),true);
 assert.equal(retryHasConversation({status:'answered',transcript:speech}),true);
 assert.equal(retryHasConversation({status:'busy',output_variables:{do_not_call:true}}),true);
 assert.equal(manualRetryEligibility({phone:'synthetic',status:'answered',humanStatus:'voicemail',noConversationEvidence:true,pendingRetry:true}).eligible,false);
});
test('queue and dispatcher recheck scoped active bookings and callbacks before dialling',()=>{
 for(const path of ['src/app/api/sarvam/manual-retry/route.ts','src/app/api/cron/manual-retry/route.ts']){
  const source=readFileSync(path,'utf8');
  assert.match(source,/from\("crm_appointments"\).*?\.eq\("dealership_id",/);
  assert.match(source,/from\("crm_callbacks"\).*?\.eq\("dealership_id",/);
  assert.match(source,/bookingError\|\|callbackError/);
  assert.match(source,/history.some\(retryHasConversation\)/);
 }
});
