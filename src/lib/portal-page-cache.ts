// Bounded in-memory cache; no browser storage or cross-account sharing.
export const PORTAL_CACHE_TTL_MS=300_000;
export const PORTAL_CACHE_FRESH_MS=15_000;
const MAX_ENTRIES=20;
export function createPortalPageCache(now:()=>number=Date.now){
 const entries=new Map<string,{data:unknown;at:number}>();
 const pending=new Map<string,{controller:AbortController;promise:Promise<unknown>}>();
 function read<T>(key:string):T|undefined{
  const entry=entries.get(key);
  if(!entry)return undefined;
  if(now()-entry.at>=PORTAL_CACHE_TTL_MS){entries.delete(key);return undefined;}
  return entry.data as T;
 }
 function isFresh(key:string){const entry=entries.get(key);return !!entry&&now()-entry.at<PORTAL_CACHE_FRESH_MS;}
 function clear(){entries.clear();for(const task of pending.values())task.controller.abort();pending.clear();}
 function load<T>(key:string,request:(signal:AbortSignal)=>Promise<T>):Promise<T>{
  const existing=pending.get(key);if(existing)return existing.promise as Promise<T>;
  const controller=new AbortController();
  const task:{controller:AbortController;promise:Promise<unknown>}={controller,promise:Promise.resolve().then(()=>request(controller.signal)).then(data=>{
   if(controller.signal.aborted||pending.get(key)!==task)throw Error("Page cache invalidated");
   entries.delete(key);entries.set(key,{data,at:now()});
   while(entries.size>MAX_ENTRIES){const oldest=entries.keys().next().value;if(oldest===undefined)break;entries.delete(oldest);}
   return data;
  }).catch(error=>{if(error instanceof Error&&error.message==="unauthorized")entries.delete(key);throw error;}).finally(()=>{if(pending.get(key)===task)pending.delete(key);})};
  pending.set(key,task);return task.promise as Promise<T>;
 }
 return {read,isFresh,load,clear};
}
