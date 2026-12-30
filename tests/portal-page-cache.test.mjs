import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const source=readFileSync(new URL("../src/lib/portal-page-cache.ts",import.meta.url),"utf8");
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {createPortalPageCache,PORTAL_CACHE_TTL_MS}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
test("cache expires and isolates full keys and provider instances",async()=>{
 let now=0;const cache=createPortalPageCache(()=>now),other=createPortalPageCache(()=>now);
 await cache.load("dashboard?period=today",async()=>42);
 assert.equal(cache.read("dashboard?period=today"),42);
 assert.equal(cache.read("dashboard?period=all"),undefined);
 assert.equal(other.read("dashboard?period=today"),undefined);
 now=PORTAL_CACHE_TTL_MS;assert.equal(cache.read("dashboard?period=today"),undefined);
});
test("concurrent requests deduplicate; invalidation blocks old response",async()=>{
 const cache=createPortalPageCache();let resolve;let calls=0;
 const request=()=>{calls++;return new Promise(r=>resolve=r);};
 const a=cache.load("dashboard",request),b=cache.load("dashboard",request);
 assert.equal(a,b);await Promise.resolve();assert.equal(calls,1);
 cache.clear();resolve(1);await assert.rejects(a);assert.equal(cache.read("dashboard"),undefined);
 await cache.load("dashboard",async()=>2);assert.equal(cache.read("dashboard"),2);
});
test("authorization failures evict cached data and entries are bounded",async()=>{
 const cache=createPortalPageCache();
 await cache.load("dashboard",async()=>1);
 await assert.rejects(cache.load("dashboard",async()=>{throw Error("unauthorized");}));
 assert.equal(cache.read("dashboard"),undefined);
 for(let i=0;i<21;i++)await cache.load(String(i),async()=>i);
 assert.equal(cache.read("0"),undefined);assert.equal(cache.read("20"),20);
});

test("directory cache distinguishes fresh data from stale-but-reusable data",async()=>{
 let now=0;const cache=createPortalPageCache(()=>now);
 await cache.load("reports:summary",async()=>({count:6}));
 assert.equal(cache.isFresh("reports:summary"),true);
 now=15000;assert.equal(cache.isFresh("reports:summary"),false);
 assert.deepEqual(cache.read("reports:summary"),{count:6});
 cache.clear();assert.equal(cache.read("reports:summary"),undefined);
});

test("transient refresh failures preserve previously loaded data",async()=>{
 const cache=createPortalPageCache();
 await cache.load("appointments",async()=>({count:4}));
 await assert.rejects(cache.load("appointments",async()=>{throw Error("temporary network failure");}));
 assert.deepEqual(cache.read("appointments"),{count:4});
});
