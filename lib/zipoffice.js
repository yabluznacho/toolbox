// Minimal ZIP writer/reader + Office Open XML (docx/xlsx/pptx) generators.
// Stored (uncompressed) entries: valid ZIP, larger but dependency-free.
const CRC_TABLE=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
export function crc32(bytes){let c=0xffffffff;for(let i=0;i<bytes.length;i++)c=CRC_TABLE[(c^bytes[i])&0xff]^(c>>>8);return (c^0xffffffff)>>>0}
const enc=new TextEncoder();
export function makeZip(files){ // files: [{name, data:Uint8Array|string}]
  const chunks=[];const central=[];let offset=0;
  for(const f of files){
    const name=enc.encode(f.name);const data=typeof f.data==="string"?enc.encode(f.data):f.data;
    const crc=crc32(data);
    const head=new DataView(new ArrayBuffer(30));
    head.setUint32(0,0x04034b50,true);head.setUint16(4,20,true);head.setUint16(6,0x0800,true);
    head.setUint16(8,0,true);head.setUint32(14,crc,true);head.setUint32(18,data.length,true);head.setUint32(22,data.length,true);
    head.setUint16(26,name.length,true);
    chunks.push(new Uint8Array(head.buffer),name,data);
    const cen=new DataView(new ArrayBuffer(46));
    cen.setUint32(0,0x02014b50,true);cen.setUint16(4,20,true);cen.setUint16(6,20,true);cen.setUint16(8,0x0800,true);
    cen.setUint32(16,crc,true);cen.setUint32(20,data.length,true);cen.setUint32(24,data.length,true);
    cen.setUint16(28,name.length,true);cen.setUint32(42,offset,true);
    central.push(new Uint8Array(cen.buffer),name);
    offset+=30+name.length+data.length;
  }
  const cenSize=central.reduce((s,c)=>s+c.length,0);
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);
  end.setUint32(12,cenSize,true);end.setUint32(16,offset,true);
  const all=[...chunks,...central,new Uint8Array(end.buffer)];
  const out=new Uint8Array(all.reduce((s,c)=>s+c.length,0));let p=0;
  for(const c of all){out.set(c,p);p+=c.length}
  return out;
}
export async function readZip(buffer){
  const bytes=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer);
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let eocd=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-66000);i--){if(view.getUint32(i,true)===0x06054b50){eocd=i;break}}
  if(eocd<0)throw new Error("Not a valid ZIP/Office file");
  const count=view.getUint16(eocd+10,true);let off=view.getUint32(eocd+16,true);
  const entries={};
  for(let n=0;n<count;n++){
    if(view.getUint32(off,true)!==0x02014b50)break;
    const method=view.getUint16(off+10,true);
    const compSize=view.getUint32(off+20,true);
    const nameLen=view.getUint16(off+28,true),extraLen=view.getUint16(off+30,true),commentLen=view.getUint16(off+32,true);
    const localOff=view.getUint32(off+42,true);
    const name=new TextDecoder().decode(bytes.slice(off+46,off+46+nameLen));
    const lNameLen=view.getUint16(localOff+26,true),lExtraLen=view.getUint16(localOff+28,true);
    const start=localOff+30+lNameLen+lExtraLen;
    const comp=bytes.slice(start,start+compSize);
    entries[name]={method,comp};
    off+=46+nameLen+extraLen+commentLen;
  }
  async function extract(name){
    const e=entries[name];if(!e)return null;
    if(e.method===0)return e.comp;
    if(e.method===8){
      const stream=new Blob([e.comp]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    throw new Error("Unsupported ZIP compression method "+e.method);
  }
  return {names:Object.keys(entries),extract,
    async text(name){const b=await extract(name);return b?new TextDecoder().decode(b):null}};
}
export const xmlEsc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

export function makeDocx(paragraphs){
  const body=paragraphs.map(p=>`<w:p><w:r><w:t xml:space="preserve">${xmlEsc(p)}</w:t></w:r></w:p>`).join("");
  return makeZip([
    {name:"[Content_Types].xml",data:XML+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`},
    {name:"_rels/.rels",data:XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`},
    {name:"word/document.xml",data:XML+`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`},
  ]);
}
const colName=i=>{let s="";i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26)}return s};
export function makeXlsx(rows){
  const sheetRows=rows.map((row,r)=>`<row r="${r+1}">`+row.map((cell,c)=>{
    const ref=colName(c)+(r+1);const num=cell!==""&&cell!=null&&!isNaN(Number(cell))&&String(cell).trim()!=="";
    return num?`<c r="${ref}"><v>${Number(cell)}</v></c>`:`<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(cell)}</t></is></c>`;
  }).join("")+"</row>").join("");
  return makeZip([
    {name:"[Content_Types].xml",data:XML+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`},
    {name:"_rels/.rels",data:XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`},
    {name:"xl/workbook.xml",data:XML+`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`},
    {name:"xl/_rels/workbook.xml.rels",data:XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`},
    {name:"xl/worksheets/sheet1.xml",data:XML+`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`},
  ]);
}
export function makePptx(slides){ // slides: [{title, lines[]}]
  const slideXml=s=>{
    const paras=[s.title,...s.lines].filter(x=>x!=null).map((line,i)=>
      `<a:p><a:r><a:rPr lang="en-GB" sz="${i===0?3200:1800}"${i===0?' b="1"':""}/><a:t>${xmlEsc(line)}</a:t></a:r></a:p>`).join("");
    return XML+`<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="TextBox"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="457200" y="274638"/><a:ext cx="8229600" cy="4572000"/></a:xfrm></p:spPr><p:txBody><a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp></p:spTree></p:cSld></p:sld>`;
  };
  const overrides=slides.map((_,i)=>`<Override PartName="/ppt/slides/slide${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("");
  const sldIds=slides.map((_,i)=>`<p:sldId id="${256+i}" r:id="rId${i+2}"/>`).join("");
  const rels=slides.map((_,i)=>`<Relationship Id="rId${i+2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i+1}.xml"/>`).join("");
  return makeZip([
    {name:"[Content_Types].xml",data:XML+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>${overrides}</Types>`},
    {name:"_rels/.rels",data:XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`},
    {name:"ppt/presentation.xml",data:XML+`<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldIdLst>${sldIds}</p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/></p:presentation>`},
    {name:"ppt/_rels/presentation.xml.rels",data:XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`},
    ...slides.map((s,i)=>({name:`ppt/slides/slide${i+1}.xml`,data:slideXml(s)})),
  ]);
}
// Extract readable text from Office XML
export function officeXmlToParagraphs(xml){
  if(!xml)return[];
  const withBreaks=xml.replace(/<\/w:p>/g,"\n").replace(/<\/a:p>/g,"\n").replace(/<w:tab[^>]*\/>/g,"\t").replace(/<w:br[^>]*\/>/g,"\n");
  const texts=[...withBreaks.matchAll(/<(?:w:t|a:t)[^>]*>([^<]*)<\/(?:w:t|a:t)>|(\n)/g)];
  let out="";for(const m of texts)out+=m[2]?"\n":m[1];
  return out.split("\n").map(s=>s.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&")).filter(s=>s.trim()!=="");
}
