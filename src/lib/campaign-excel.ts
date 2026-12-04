// Browser-only XLSX template and first-sheet reader. No external Excel service or customer-data upload.
import {RECIPIENT_TEMPLATE_HEADERS,RECIPIENT_BOOLEAN_HEADERS} from "./sarvam/recipient-template";
export {RECIPIENT_TEMPLATE_HEADERS} from "./sarvam/recipient-template";
const encode=(s:string)=>new TextEncoder().encode(s);
const escapeXml=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
function crc32(data:Uint8Array):number {
 let c=0xffffffff;
 for(const b of data){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}
 return (c^0xffffffff)>>>0;
}
function templateZip(files:Array<[string,string]>):Blob{
 const chunks:Uint8Array[]=[];const central:Uint8Array[]=[];let offset=0;
 const u16=(v:DataView,p:number,n:number)=>v.setUint16(p,n,true);
 const u32=(v:DataView,p:number,n:number)=>v.setUint32(p,n>>>0,true);
 for(const [name,text] of files){
  const filename=encode(name),data=encode(text),crc=crc32(data);
  const local=new Uint8Array(30+filename.length),lv=new DataView(local.buffer);
  u32(lv,0,0x04034b50);u16(lv,4,20);u16(lv,6,0x800);u32(lv,14,crc);u32(lv,18,data.length);u32(lv,22,data.length);u16(lv,26,filename.length);local.set(filename,30);
  chunks.push(local,data);
  const header=new Uint8Array(46+filename.length),hv=new DataView(header.buffer);
  u32(hv,0,0x02014b50);u16(hv,4,20);u16(hv,6,20);u16(hv,8,0x800);u32(hv,16,crc);u32(hv,20,data.length);u32(hv,24,data.length);u16(hv,28,filename.length);u32(hv,42,offset);header.set(filename,46);
  central.push(header);offset+=local.length+data.length;
 }
 const centralSize=central.reduce((n,x)=>n+x.length,0);
 const end=new Uint8Array(22),ev=new DataView(end.buffer);
 u32(ev,0,0x06054b50);u16(ev,8,files.length);u16(ev,10,files.length);u32(ev,12,centralSize);u32(ev,16,offset);
 return new Blob([...chunks,...central,end].map(bytes=>Uint8Array.from(bytes).buffer),{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}
export function makeRecipientTemplate():Blob {
 const cells=RECIPIENT_TEMPLATE_HEADERS.map((name,i)=>{
  let col="",n=i+1;while(n){n--;col=String.fromCharCode(65+n%26)+col;n=Math.floor(n/26);}
  return '<c r="'+col+'1" t="inlineStr"><is><t>'+escapeXml(name)+'</t></is></c>';
 }).join("");
 const validationRanges=RECIPIENT_BOOLEAN_HEADERS.map(name=>{let col="",n=RECIPIENT_TEMPLATE_HEADERS.indexOf(name)+1;while(n){n--;col=String.fromCharCode(65+n%26)+col;n=Math.floor(n/26);}return col+"2:"+col+"251";}).join(" ");
 const validations='<dataValidations count="1"><dataValidation type="list" errorStyle="stop" allowBlank="1" showDropDown="0" showErrorMessage="1" errorTitle="Invalid value" error="Select TRUE or FALSE only." sqref="'+validationRanges+'"><formula1>"TRUE,FALSE"</formula1></dataValidation></dataValidations>';
 const sheet='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetData><row r="1">'+cells+'</row></sheetData>'+validations+'</worksheet>';
 return templateZip([
  ["[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
  ["_rels/.rels",'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
  ["xl/workbook.xml",'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Recipients" sheetId="1" r:id="rId1"/></sheets></workbook>'],
  ["xl/_rels/workbook.xml.rels",'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
  ["xl/worksheets/sheet1.xml",sheet]
 ]);
}
function parseXml(text:string):Document {
 const xml=new DOMParser().parseFromString(text,"application/xml");
 if(xml.getElementsByTagName("parsererror").length)throw Error("Excel worksheet XML is invalid.");
 return xml;
}
function nodes(parent:Document|Element,name:string):Element[]{
 return Array.from(parent.getElementsByTagNameNS("*",name));
}
function textOf(parent:Element,name:string):string{
 return nodes(parent,name)[0]?.textContent??"";
}
function columnIndex(address:string):number{
 let n=0;for(const ch of address.toUpperCase().match(/^[A-Z]+/)?.[0]??"")n=n*26+ch.charCodeAt(0)-64;
 return n-1;
}
async function unzipEntries(buffer:ArrayBuffer):Promise<Map<string,string>>{
 const b=new Uint8Array(buffer),view=new DataView(buffer);
 let eocd=-1;
 for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(view.getUint32(i,true)===0x06054b50){eocd=i;break;}
 if(eocd<0)throw Error("This is not a valid .xlsx workbook.");
 const count=view.getUint16(eocd+10,true),start=view.getUint32(eocd+16,true);
 if(count>400)throw Error("The workbook has too many embedded files.");
 const decoder=new TextDecoder(),out=new Map<string,string>();let at=start;
 for(let i=0;i<count;i++){
  if(at+46>b.length||view.getUint32(at,true)!==0x02014b50)throw Error("Workbook ZIP directory is invalid.");
  const method=view.getUint16(at+10,true),packed=view.getUint32(at+20,true),unpacked=view.getUint32(at+24,true);
  const nl=view.getUint16(at+28,true),extra=view.getUint16(at+30,true),comment=view.getUint16(at+32,true);
  const local=view.getUint32(at+42,true),name=decoder.decode(b.subarray(at+46,at+46+nl));
  at+=46+nl+extra+comment;
  if(!name.endsWith(".xml")&&!name.endsWith(".rels"))continue;
  if(unpacked>8*1024*1024||packed>8*1024*1024)throw Error("An Excel worksheet is too large.");
  if(local+30>b.length||view.getUint32(local,true)!==0x04034b50)throw Error("Workbook ZIP entry is invalid.");
  const pos=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
  if(pos+packed>b.length)throw Error("Truncated Excel workbook.");
  let data=b.slice(pos,pos+packed);
  if(method===8){
   if(typeof DecompressionStream==="undefined")throw Error("This browser cannot decompress Excel files. Please use the latest Chrome or Edge.");
   const stream=new Blob([Uint8Array.from(data).buffer]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
   const inflated=await new Response(stream).arrayBuffer();
   if(inflated.byteLength>8*1024*1024)throw Error("Excel worksheet exceeds the conversion limit.");
   data=new Uint8Array(inflated);
  }else if(method!==0)throw Error("Unsupported Excel compression method.");
  if(data.length!==unpacked)throw Error("Excel file is incomplete.");
  out.set(name,decoder.decode(data));
 }
 return out;
}
export async function excelToRows(file:File):Promise<string[][]>{
 if(!/\.xlsx$/i.test(file.name)||file.size>5*1024*1024||!file.size)throw Error("Choose an .xlsx Excel workbook up to 5 MB.");
 const entries=await unzipEntries(await file.arrayBuffer());
 if(!entries.has("xl/workbook.xml"))throw Error("The file is not a supported Excel workbook.");
 const wb=parseXml(entries.get("xl/workbook.xml")!);
 const first=nodes(wb,"sheet")[0];if(!first)throw Error("The Excel workbook has no worksheets.");
 const relId=first.getAttribute("r:id")||first.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id");
 const relDoc=parseXml(entries.get("xl/_rels/workbook.xml.rels")??"");
 const rel=nodes(relDoc,"Relationship").find(x=>x.getAttribute("Id")===relId);
 const target=rel?.getAttribute("Target")??"worksheets/sheet1.xml";
 const path=target.startsWith("/")?target.replace(/^\//,""):("xl/"+target).replace(/\/\.\//g,"");
 if(path.includes(".."))throw Error("Invalid worksheet path.");
 const sheetText=entries.get(path);
 if(!sheetText)throw Error("The first worksheet could not be read.");
 const shared=entries.has("xl/sharedStrings.xml")?nodes(parseXml(entries.get("xl/sharedStrings.xml")!),"si").map(x=>nodes(x,"t").map(n=>n.textContent??"").join("")):[];
 const sheet=parseXml(sheetText),output:string[][]=[];
 const sheetRows=nodes(sheet,"sheetData").flatMap(n=>nodes(n,"row"));
 if(sheetRows.length>50001)throw Error("Excel preview supports at most 50,000 data rows.");
 for(const row of sheetRows){
  const values:string[]=[];let cursor=0;
  for(const cell of nodes(row,"c")){
   const address=cell.getAttribute("r")??"",idx=columnIndex(address);
   const col=idx>=0?idx:cursor;cursor=col+1;
   if(col>=80)throw Error("Excel preview supports at most 80 columns.");
   const type=cell.getAttribute("t");
   const raw=textOf(cell,"v");
   values[col]=type==="s"?shared[Number(raw)]??"":type==="inlineStr"?nodes(cell,"is")[0]?nodes(nodes(cell,"is")[0],"t").map(n=>n.textContent??"").join(""):"":type==="b"?(raw==="1"?"TRUE":"FALSE"):raw;
  }
  if(values.some(x=>(x??"").trim()))output.push(Array.from({length:values.length},(_,i)=>values[i]??""));
 }
 return output;
}
export function rowsToCsv(rows:string[][]):string {
 const escape=(s:string)=>/[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
 return rows.map(row=>row.map(x=>escape(x??"")).join(",")).join("\r\n")+"\r\n";
}

/** An Excel report containing only recorded call-outcome fields; never exports transcript text. */
export function makeCallOutcomeReport(rows:Array<{
 dialed_number:string|null;status:string;duration_seconds:number|null;
 started_at:string|null;ended_at:string|null;sarvam_attempt_id:string;
 agent_id:string|null
}>):Blob{
 const headers=["Mobile","Connectivity","Duration (seconds)","Call started","Call ended","Sarvam attempt ID","Agent ID"];
 const lines=[headers,...rows.map(r=>[
  r.dialed_number??"",r.status,String(r.duration_seconds??""),
  r.started_at??"",r.ended_at??"",r.sarvam_attempt_id,r.agent_id??""
 ])];
 const cell=(value:string,col:number,row:number)=>{
  let letters="",n=col+1;while(n){n--;letters=String.fromCharCode(65+n%26)+letters;n=Math.floor(n/26);}
  // Inline strings prevent Excel formula execution for untrusted customer/provider fields.
  return '<c r="'+letters+row+'" t="inlineStr"><is><t>'+escapeXml(value)+'</t></is></c>';
 };
 const body=lines.map((line,i)=>'<row r="'+(i+1)+'">'+line.map((v,j)=>cell(v,j,i+1)).join("")+'</row>').join("");
 const sheet='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+body+'</sheetData></worksheet>';
 return templateZip([
  ["[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
  ["_rels/.rels",'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
  ["xl/workbook.xml",'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Call Outcomes" sheetId="1" r:id="rId1"/></sheets></workbook>'],
  ["xl/_rels/workbook.xml.rels",'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
  ["xl/worksheets/sheet1.xml",sheet]
 ]);
}

export const SERVICE_REPORT_HEADERS=["Customer Name","Mobile","Model","Reg. Number","Service Type","Service DueDate","Last ServiceDate","Original CallDate","Last Reported Mileage","Last Follow up date","Last Follow up Remarks"] as const;
export function makeServiceReport(rows:string[][],headers:readonly string[]=SERVICE_REPORT_HEADERS):Blob{
 const lines=[Array.from(headers),...rows];
 const cell=(value:string,col:number,row:number)=>{
  let letters="",n=col+1;while(n){n--;letters=String.fromCharCode(65+n%26)+letters;n=Math.floor(n/26);}
  // Inline strings prevent Excel formula execution for untrusted customer/provider fields.
  return '<c r="'+letters+row+'" t="inlineStr"><is><t xml:space="preserve">'+escapeXml(value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,""))+'</t></is></c>';
 };
 const body=lines.map((line,i)=>'<row r="'+(i+1)+'">'+line.map((v,j)=>cell(v,j,i+1)).join("")+'</row>').join("");
 const sheet='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+body+'</sheetData></worksheet>';
 return templateZip([
  ["[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
  ["_rels/.rels",'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
  ["xl/workbook.xml",'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Service Records" sheetId="1" r:id="rId1"/></sheets></workbook>'],
  ["xl/_rels/workbook.xml.rels",'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
  ["xl/worksheets/sheet1.xml",sheet]
 ]);
}

/** Separate summary and detailed worksheets, with literal values and permission-checked recording links. */
export function makeDetailedCampaignWorkbook(summary:string[][],headers:readonly string[],rows:string[][]):Blob{
 const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main", rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
 const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const col=(i:number)=>{let s="",n=i+1;while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;};
 const clean=(s:string)=>escapeXml(s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"").slice(0,32767));
 const sheet=(lines:string[][],detail:boolean)=>{
  const width=lines[0]?.length??1;
  const links:string[]=[];const targets:string[]=[];
  const body=lines.map((line,i)=>'<row r="'+(i+1)+'">'+line.map((v,j)=>{
   const ref=col(j)+(i+1),style=i===0?(detail?(j<8?1:j<26?2:3):1):4;
   if(detail&&i>0&&j===7&&/^https?:\/\/[^/]+\/api\/reports\/recording\?id=[a-f0-9-]+$/i.test(v)){targets.push(v);links.push('<hyperlink ref="'+ref+'" r:id="rId'+targets.length+'"/>');}
   return '<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+clean(v)+'</t></is></c>';
  }).join("")+'</row>').join("");
  const cols=Array.from({length:width},(_,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+Math.min(55,Math.max(12,...lines.slice(0,200).map(r=>(r[j]??"").length+2)))+'" customWidth="1"/>').join("");
  return {xml:xml+'<worksheet xmlns="'+ns+'" xmlns:r="'+rel+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+cols+'</cols><sheetData>'+body+'</sheetData><autoFilter ref="A1:'+col(width-1)+Math.max(1,lines.length)+'"/>'+(links.length?'<hyperlinks>'+links.join("")+'</hyperlinks>':"")+'</worksheet>',targets};
 };
 const a=sheet(summary,false),b=sheet([Array.from(headers),...rows],true);
 const relationship=(id:string,type:string,target:string,external=false)=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+escapeXml(target)+'"'+(external?' TargetMode="External"':"")+'/>';
 const rels=(s:string)=>xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+s+'</Relationships>';
 const files:Array<[string,string]>=[
 ["[Content_Types].xml",xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
 ["_rels/.rels",rels(relationship("rId1","officeDocument","xl/workbook.xml"))],
 ["xl/workbook.xml",xml+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Campaign Summary" sheetId="1" r:id="rId1"/><sheet name="Detailed Call Report" sheetId="2" r:id="rId2"/></sheets></workbook>'],
 ["xl/_rels/workbook.xml.rels",rels(relationship("rId1","worksheet","worksheets/sheet1.xml")+relationship("rId2","worksheet","worksheets/sheet2.xml")+relationship("rId3","styles","styles.xml"))],
 ["xl/worksheets/sheet1.xml",a.xml],["xl/worksheets/sheet2.xml",b.xml],
 ["xl/styles.xml",xml+'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+["FF526174","FF2563A0","FF23835F"].map(c=>'<fill><patternFill patternType="solid"><fgColor rgb="'+c+'"/><bgColor indexed="64"/></patternFill></fill>').join("")+'</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'+[2,3,4].map(i=>'<xf numFmtId="0" fontId="1" fillId="'+i+'" borderId="0" xfId="0" applyFill="1" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>').join("")+'<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>']
 ];
 if(b.targets.length)files.push(["xl/worksheets/_rels/sheet2.xml.rels",rels(b.targets.map((url,i)=>relationship("rId"+(i+1),"hyperlink",url,true)).join(""))]);
 return templateZip(files);
}
