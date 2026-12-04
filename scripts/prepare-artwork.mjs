import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {inflateRawSync} from 'node:zlib';
import {basename,join} from 'node:path';
import sharp from 'sharp';
const target=join(process.cwd(),'public','assets','artwork');
await mkdir(target,{recursive:true});
async function archive(name){
 const b=await readFile(join(process.cwd(),'web',name));
 let end=b.length-22;while(end>=Math.max(0,b.length-65557)&&b.readUInt32LE(end)!==0x06054b50)end--;
 if(end<0||b.readUInt32LE(end)!==0x06054b50)throw Error('Invalid ZIP: '+name);
 const count=b.readUInt16LE(end+10);let p=b.readUInt32LE(end+16);const files=new Map();
 for(let i=0;i<count;i++){
  if(b.readUInt32LE(p)!==0x02014b50)throw Error('Invalid ZIP directory');
  const flags=b.readUInt16LE(p+8),method=b.readUInt16LE(p+10),size=b.readUInt32LE(p+20),rawSize=b.readUInt32LE(p+24),n=b.readUInt16LE(p+28),x=b.readUInt16LE(p+30),c=b.readUInt16LE(p+32),o=b.readUInt32LE(p+42);
  const path=b.subarray(p+46,p+46+n).toString('utf8');p+=46+n+x+c;
  if(!/\.(png|webp|jpe?g)$/i.test(path)||path.includes('__MACOSX/'))continue;
  if(flags&1||rawSize>30_000_000||b.readUInt32LE(o)!==0x04034b50)throw Error('Unsupported artwork ZIP entry: '+path);
  const start=o+30+b.readUInt16LE(o+26)+b.readUInt16LE(o+28);
  const packed=b.subarray(start,start+size);
  const data=method===0?packed:method===8?inflateRawSync(packed,{maxOutputLength:30_000_000}):null;
  if(!data||data.length!==rawSize)throw Error('Invalid artwork: '+path);
  files.set(basename(path).toLowerCase(),data);
 }
 console.log(name+': '+[...files.keys()].join(', '));return files;
}
// Copy the approved original transparent PNGs byte-for-byte; do not crop or encode.
const robotSource=await archive('robot_icons_transparent.zip');
const robotTarget=join(process.cwd(),'public','assets','robot-icons');
await mkdir(robotTarget,{recursive:true});
const robotNames=["active-agent","analytics","audience","blocked","calendar","call-pending","campaign","checklist","contacts","failed-document","failed-task","favorite","growth","idle-agent","incoming-call","laptop","missed-call","modules","outgoing-call","paused","phone-call","scheduled-task","security","success","task-schedule","team","telephone","users","voice-active","voice-agent","voice-laptop","voice-workstation","welcome-team"];
for(const name of robotNames){
 const data=robotSource.get(name+'.png');
 if(!data||!data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||data[25]!==6)throw Error('Missing or non-RGBA robot PNG: '+name);
 await writeFile(join(robotTarget,name+'.png'),data);
}
// Dedicated Reports summary illustrations: retain the original 627px WebP files.
const reportCrispSource=await archive('reports_crisp_assets.zip');
const reportCrispTarget=join(process.cwd(),'public','assets','reports-crisp');
await mkdir(reportCrispTarget,{recursive:true});
for(const name of ['total-reports','appointments','callbacks','pickup-drop']){
 const data=reportCrispSource.get(name+'.webp');
 if(!data||data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WEBP')throw Error('Missing or invalid Reports artwork: '+name);
 await writeFile(join(reportCrispTarget,name+'.webp'),data);
 // Dark-mode variant: remove only edge-connected near-white matte at native resolution.
 const {data:rgba,info}=await sharp(data).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const {width:w,height:h}=info,seen=new Uint8Array(w*h),queue=new Int32Array(w*h);
 let head=0,tail=0;
 const push=p=>{
  if(seen[p])return;
  const i=p*4,r=rgba[i],g=rgba[i+1],b=rgba[i+2];
  if(rgba[i+3]>8&&(Math.min(r,g,b)<225||Math.max(r,g,b)-Math.min(r,g,b)>18))return;
  seen[p]=1;queue[tail++]=p;
 };
 for(let x=0;x<w;x++){push(x);push((h-1)*w+x)}
 for(let y=0;y<h;y++){push(y*w);push(y*w+w-1)}
 while(head<tail){const p=queue[head++],x=p%w,y=Math.floor(p/w);rgba[p*4+3]=0;if(x)push(p-1);if(x+1<w)push(p+1);if(y)push(p-w);if(y+1<h)push(p+w)}
 await sharp(rgba,{raw:{width:w,height:h,channels:4}}).webp({lossless:true,effort:5}).toFile(join(reportCrispTarget,name+'-dark.webp'));
}
const source=await archive('frontier-voice-crm-assets.zip');
const agentSource=await archive('frontier_voice_crm_agents_3d_assets (1).zip');
const reports=await archive('reports-assets.zip');
const get=(map,key)=>{const b=map.get(key);if(!b)throw Error('Missing artwork: '+key);return b};
const available=[];
async function save(name,input,{crop,max=1254,removeBackground=true}={}){
 let image=sharp(input).ensureAlpha();if(crop)image=image.extract(crop);
 const {data,info}=await image.raw().toBuffer({resolveWithObject:true});const {width:w,height:h}=info;
 // Remove only the near-neutral, light background connected to the outer edge.
 // Enclosed white artwork is retained; existing transparent assets keep their alpha.
 let hasAlpha=false;for(let i=3;i<data.length;i+=4)if(data[i]<250){hasAlpha=true;break}
 if(removeBackground&&!hasAlpha){
  const total=w*h,seen=new Uint8Array(total),queue=new Int32Array(total);let head=0,tail=0;
  const bg=(p)=>{const i=p*4,r=data[i],g=data[i+1],b=data[i+2];return Math.min(r,g,b)>=232&&Math.max(r,g,b)-Math.min(r,g,b)<=11};
  const push=(p)=>{if(!seen[p]&&bg(p)){seen[p]=1;queue[tail++]=p}};
  for(let x=0;x<w;x++){push(x);push((h-1)*w+x)}for(let y=0;y<h;y++){push(y*w);push(y*w+w-1)}
  while(head<tail){const p=queue[head++],x=p%w,y=Math.floor(p/w);data[p*4+3]=0;if(x)push(p-1);if(x+1<w)push(p+1);if(y)push(p-w);if(y+1<h)push(p+w)}
 }
 let l=w,t=h,r=-1,b=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]>24){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y)}
 if(r<l)throw Error('Blank artwork: '+name);
 const margin=4;l=Math.max(0,l-margin);t=Math.max(0,t-margin);r=Math.min(w-1,r+margin);b=Math.min(h-1,b+margin);
 let out=sharp(data,{raw:{width:w,height:h,channels:4}}).extract({left:l,top:t,width:r-l+1,height:b-t+1}).resize({width:max,height:max,fit:'inside',withoutEnlargement:true}).webp({quality:94,alphaQuality:100,effort:5});
 await out.toFile(join(target,name+'.webp'));available.push(name);console.log('Prepared '+name+' ('+(r-l+1)+' x '+(b-t+1)+' source crop)');
}
for(const name of ['dashboard-hero','total-customers','campaigns-megaphone','active-campaigns-play','scheduled-campaigns-calendar','total-calls-phone','answered-calls-headset','failed-calls-headset','average-call-duration-stopwatch']){
 await save(name,get(source,name+'.png'),{max:name==='dashboard-hero'?1400:768});
}
const sheet=get(source,'reports-icons-collection.png');
// The supplied 1600 x 800 artwork sheet: crop its original illustration cells, never the 60px previews.
const {width:sw,height:sh}=await sharp(sheet).metadata();
const rect=(x,y,w,h)=>({left:Math.floor(x*sw/1600),top:Math.floor(y*sh/800),width:Math.floor(w*sw/1600),height:Math.floor(h*sh/800)});
for(const [name,box] of Object.entries({'reports-icon':[28,27,286,300],'reports-total-calls':[330,33,315,286],'reports-appointment':[668,32,297,288],'reports-callback':[980,47,257,274],'reports-pickup-drop':[1278,63,298,258],'reports-hero':[111,322,519,304]})){
 await save(name,sheet,{crop:rect(...box),max:1024});
}
await save('reports-customer-avatar',get(reports,'customer-avatar.webp'),{max:768});
const normalize=(s)=>s.replace(/\.[^.]+$/,'').replace(/[^a-z0-9]+/g,'-');
const aliases={
 'agents-hero':[/hero/,/banner/,/header/,/robot.*(?:main|welcome)/],
 'agents-kajal':[/kajal/,/configured/,/current.*agent/],
 'agents-support':[/customer.*support/,/support.*agent/,/^support$/],
 'agents-sales':[/sales/,/outreach/],
 'agents-reminder':[/reminder/,/service.*agent/],
 'agents-promotion':[/promotion/,/marketing/],
 'agents-feedback':[/feedback/],
 'agents-total':[/total.*agent/,/agent.*total/,/^total$/],
 'agents-active':[/^(?:kpi-)?active(?:-agents?)?$/, /active.*badge/],
 'agents-inactive':[/inactive/,/pause/],
 'agents-recommended':[/recommend/,/star/],
 'customers-hero':[/customer.*(?:hero|banner|header)/],
 'customers-active':[/active.*customer/,/customer.*active/],
 'customers-empty':[/customer.*empty/,/empty.*customer/]
};
const entries=[...agentSource].map(([name,bytes])=>({name,key:normalize(name),bytes}));const used=new Set();
for(const [name,patterns] of Object.entries(aliases)){
 const found=entries.find(e=>!used.has(e.name)&&patterns.some(re=>re.test(e.key))&&!(name==='agents-hero'&&/customer/.test(e.key)));
 if(found){await save(name,found.bytes,{max:name.endsWith('hero')?1400:768});used.add(found.name)}
 else console.warn('No dedicated source for '+name+'; retain existing fallback');
}

// Render matching dimensional status-button artwork into transparent WebP files.
// Supersampled gradients, bevels and shadows are rasterized at build time.
async function statusButton(name,kind){
 const pause=kind==='hold';
 const top=pause?'#92d9ff':'#ffadb9',mid=pause?'#4c9cf0':'#f05c76',bottom=pause?'#2250ae':'#b82045';
 const symbol=pause?'<rect x="104" y="79" width="32" height="101" rx="15"/><rect x="153" y="79" width="32" height="101" rx="15"/>':'<path d="M108 94L180 166M180 94L108 166" fill="none" stroke="#fff" stroke-width="31" stroke-linecap="round"/>';
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="288" height="288" viewBox="0 0 288 288"><defs><linearGradient id="body" x1="0" y1="0" x2="0.8" y2="1"><stop stop-color="'+top+'"/><stop offset=".48" stop-color="'+mid+'"/><stop offset="1" stop-color="'+bottom+'"/></linearGradient><linearGradient id="rim" x2=".2" y2="1"><stop stop-color="#fff" stop-opacity=".72"/><stop offset=".48" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#10234a" stop-opacity=".42"/></linearGradient><radialGradient id="shine" cx=".24" cy=".14" r=".85"><stop stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><filter id="shadow"><feGaussianBlur stdDeviation="7"/></filter></defs><ellipse cx="144" cy="260" rx="95" ry="12" fill="#1b2e55" opacity=".22" filter="url(#shadow)"/><rect x="27" y="39" width="234" height="220" rx="69" fill="'+bottom+'"/><rect x="24" y="22" width="240" height="225" rx="70" fill="url(#body)" stroke="url(#rim)" stroke-width="6"/><rect x="30" y="28" width="228" height="212" rx="64" fill="url(#shine)"/><g fill="#23395c" opacity=".22" transform="translate(0 5)">'+symbol+'</g><g fill="#fff">'+symbol+'</g></svg>';
 await save(name,Buffer.from(svg),{max:288,removeBackground:false});
}
await statusButton('campaign-hold','hold');
await statusButton('campaign-rejected','reject');

// Reuse the supplied dimensional handset silhouette with distinct status overlays.
for(const [name,color,symbol] of [['busy-calls-phone','#347ac5','<path d="M91 144h106" stroke="#fff" stroke-width="27" stroke-linecap="round"/>'],['no-answer-phone','#8655d9','<path d="M93 99l102 90m0-90L93 189" stroke="#fff" stroke-width="23" stroke-linecap="round"/>'],['other-calls-phone','#64748b','<circle cx="144" cy="103" r="13" fill="#fff"/><path d="M144 132v62" stroke="#fff" stroke-width="22" stroke-linecap="round"/>']]){
 const phone=await sharp(join(target,'total-calls-phone.webp')).resize(190,190,{fit:'inside'}).png().toBuffer();
 const badge=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 288 288"><defs><linearGradient id="g" x2=".8" y2="1"><stop stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient></defs><circle cx="144" cy="144" r="128" fill="'+color+'"/><circle cx="144" cy="144" r="124" fill="url(#g)"/>'+symbol+'</svg>');
 const composite=await sharp({create:{width:240,height:240,channels:4,background:'#00000000'}}).composite([{input:phone,gravity:'northwest'},{input:badge,gravity:'southeast'}]).png().toBuffer();
 await save(name,composite,{max:288,removeBackground:false});
}
await writeFile(join(target,'manifest.json'),JSON.stringify(available,null,2)+'\n');
