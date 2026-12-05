import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const launch=readFileSync("src/app/api/sarvam/launch/route.ts","utf8");
const provider=readFileSync("src/lib/sarvam/outbound-provider.ts","utf8");
test("zero retries still serialize as an empty interval list through the validated approved policy",()=>{
 const code=readFileSync("src/lib/sarvam/campaign-retry-policy.ts","utf8");
 assert.match(code,/if\(p.max_retries===0\)return \{max_retries:0,retry_interval_minutes:\[\],/);\n assert.match(code,/internal_error:\{enabled:false/);
 assert.match(launch,/retry_config:retryConfig/);
 assert.match(launch,/sarvamRetryConfig\(campaignRetryPolicy\(/);
});
test("validation field reporting never leaks raw values or arbitrary provider paths",()=>{
 const start=provider.indexOf("export function safeValidationFields");const end=provider.indexOf("export async function sarvamPost",start);const source=ts.transpileModule(provider.slice(start,end),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;const exports={};Function("exports",source)(exports);
 assert.deepEqual(exports.safeValidationFields({detail:[{loc:["body","app_config","retry_config","retry_interval_minutes"],msg:"private value",input:"secret"},{loc:["body","unknown-private-value"]},{loc:["body","users",0,"user_phone_number"]}]}),["app_config.retry_config.retry_interval_minutes","users.0.user_phone_number"]);
 assert.deepEqual(exports.safeValidationFields({detail:"private value"}),[]);
});

test("nested and string provider errors classify without leaking message contents",()=>{
 const start=provider.indexOf("export function safeValidationReasons");const end=provider.indexOf("function safeResponseShape",start);const source=ts.transpileModule(provider.slice(start,end),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;const exports={};Function("exports",source)(exports);
 assert.deepEqual(exports.safeValidationReasons({error:{message:"webhook configuration invalid secret value",detail:[{msg:"retry interval must be an array"}]}}),["Webhook configuration","Retry configuration","Expected a list"]);
 assert.deepEqual(exports.safeValidationReasons({detail:"opaque private data"}),[]);
});
