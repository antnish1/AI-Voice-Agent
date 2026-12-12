/** Assemble a pickup address without repeating locality/city when an LLM
 * incorrectly places a full comma-separated address in pickup_premise.
 * Never make up missing address parts. The normal three-part path is unchanged.
 */
const clean=(v:string)=>v.trim().replace(/\s+/g," ");
const key=(v:string)=>clean(v).toLowerCase().replace(/[.,]/g,"").replace(/\s+/g," ");
export function assemblePickupAddress(premise:string,locality:string,city:string):string|null{
 let p=clean(premise),l=clean(locality),c=clean(city);
 if(!p||p.length>150||l.length<4||l.length>180||c.length<3||c.length>90)return null;
 const items=p.split(",").map(clean).filter(Boolean);
 if(items.length>1){
  while(items.length>1&&(key(items[items.length-1])===key(c)||key(items[items.length-1])===key(l)))items.pop();
  p=items.join(", ");
 }
 // The remaining premise must be an actual house/flat/building marker, not
 // the locality repeated without commas (e.g. "Sector 63 Noida").
 const pKey=key(p),lKey=key(l),cKey=key(c);
 if(!p||pKey===lKey||pKey===cKey
   ||pKey===lKey+" "+cKey||/^(?:sector|locality|area|city|noida)\b/i.test(p))return null;
 if(p.length>150)return null;
 // A badly combined space-only full address must be clarified, not silently saved.
 if(items.length===1&&pKey.endsWith(" "+lKey+" "+cKey))return null;
 return [p,l,c].join(", ");
}
