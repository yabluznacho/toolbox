"use client";
import {useState,useRef,useEffect} from "react";
import {makeZip,readZip,makeDocx,makeXlsx,makePptx,officeXmlToParagraphs} from "../lib/zipoffice";
import {encodeGif} from "../lib/gif";

const dl=(blob,name)=>{const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
const fmt=n=>isFinite(n)?String(Math.round(n*100)/100):"—";
function Out({v}){const[cp,setCp]=useState("");if(v==null||v==="")return null;return <div className="out"><pre>{String(v)}</pre><button className="btn ghost" onClick={()=>{navigator.clipboard.writeText(String(v));setCp("Copied")}}>{cp||"Copy"}</button></div>}
function Fields({defs,vals,set}){return <div className="grid2">{defs.map(([k,label,type="text",ph=""])=> <label key={k} className="field"><span>{label}</span>{type==="select"
 ?<select value={vals[k]??ph.split("|")[0]} onChange={e=>set({...vals,[k]:e.target.value})}>{ph.split("|").map(o=><option key={o}>{o}</option>)}</select>
 :<input type={type} placeholder={ph} value={vals[k]??""} onChange={e=>set({...vals,[k]:e.target.value})}/>}</label>)}</div>}
const loadScript=src=>new Promise((res,rej)=>{if(document.querySelector(`script[src="${src}"]`))return res();const s=document.createElement("script");s.src=src;s.onload=res;s.onerror=()=>rej(new Error("Could not load library from CDN (offline?)"));document.head.appendChild(s)});
async function loadImg(file){const url=URL.createObjectURL(file);const img=new Image();await new Promise((res,rej)=>{img.onload=res;img.onerror=()=>rej(new Error("Could not read that image"));img.src=url});return img}
const canvasBlob=(c,type="image/png",q=.92)=>new Promise(r=>c.toBlob(r,type,q));
function wrapText(text,max){const lines=[];for(const para of String(text).split("\n")){let cur="";for(const w of para.split(/\s+/)){if((cur+" "+w).trim().length>max){lines.push(cur.trim());cur=w}else cur+=" "+w}lines.push(cur.trim())}return lines}

async function pdfPagesText(file){
  const pdfjs=await import("pdfjs-dist");pdfjs.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
  const pdf=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;
  const pages=[];
  for(let i=1;i<=pdf.numPages;i++){
    const pg=await pdf.getPage(i);const tc=await pg.getTextContent();
    const rows=new Map();
    for(const it of tc.items){const y=Math.round(it.transform[5]/4)*4;if(!rows.has(y))rows.set(y,[]);rows.get(y).push({x:it.transform[4],s:it.str})}
    const lines=[...rows.entries()].sort((a,b)=>b[0]-a[0]).map(([,items])=>items.sort((a,b)=>a.x-b.x).map(o=>o.s).join(" ").replace(/\s+/g," ").trim()).filter(Boolean);
    pages.push(lines);
  }
  return {pdf,pages};
}
async function textPagesToPdf(pages,title){
  const {PDFDocument,StandardFonts}=await import("pdf-lib");
  const doc=await PDFDocument.create();const font=await doc.embedFont(StandardFonts.Helvetica);
  const bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const clean=s=>s.replace(/[^\x20-\x7E]/g,"?");
  for(const lines of pages){
    let page=doc.addPage([595,842]);let y=800;
    if(title){page.drawText(clean(title).slice(0,80),{x:50,y,size:16,font:bold});y-=30;title=null}
    for(const raw of lines){for(const line of wrapText(raw,95)){
      if(y<50){page=doc.addPage([595,842]);y=800}
      page.drawText(clean(line),{x:50,y,size:11,font});y-=16;
    }}
  }
  return new Blob([await doc.save()],{type:"application/pdf"});
}
function encodeWav(buffer,startSec=0,endSec=null){
  const rate=buffer.sampleRate;const start=Math.floor(startSec*rate);
  const end=endSec?Math.min(buffer.length,Math.floor(endSec*rate)):buffer.length;
  const len=Math.max(0,end-start);const chans=Math.min(2,buffer.numberOfChannels);
  const out=new ArrayBuffer(44+len*chans*2);const v=new DataView(out);
  const wstr=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  wstr(0,"RIFF");v.setUint32(4,36+len*chans*2,true);wstr(8,"WAVEfmt ");v.setUint32(16,16,true);
  v.setUint16(20,1,true);v.setUint16(22,chans,true);v.setUint32(24,rate,true);v.setUint32(28,rate*chans*2,true);
  v.setUint16(32,chans*2,true);v.setUint16(34,16,true);wstr(36,"data");v.setUint32(40,len*chans*2,true);
  const data=[];for(let c=0;c<chans;c++)data.push(buffer.getChannelData(c));
  let o=44;for(let i=0;i<len;i++)for(let c=0;c<chans;c++){const s=Math.max(-1,Math.min(1,data[c][start+i]));v.setInt16(o,s<0?s*0x8000:s*0x7fff,true);o+=2}
  return new Blob([out],{type:"audio/wav"});
}
async function encodeMp3(buffer,startSec=0,endSec=null){
  await loadScript("https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js");
  const rate=buffer.sampleRate;const start=Math.floor(startSec*rate);
  const end=endSec?Math.min(buffer.length,Math.floor(endSec*rate)):buffer.length;
  const chans=Math.min(2,buffer.numberOfChannels);
  const enc=new window.lamejs.Mp3Encoder(chans,rate,128);
  const to16=ch=>{const a=new Int16Array(end-start);const d=buffer.getChannelData(ch);for(let i=0;i<a.length;i++){const s=Math.max(-1,Math.min(1,d[start+i]));a[i]=s<0?s*0x8000:s*0x7fff}return a};
  const left=to16(0),right=chans>1?to16(1):null;const parts=[];
  for(let i=0;i<left.length;i+=1152){
    const chunk=right?enc.encodeBuffer(left.subarray(i,i+1152),right.subarray(i,i+1152)):enc.encodeBuffer(left.subarray(i,i+1152));
    if(chunk.length)parts.push(new Uint8Array(chunk));
  }
  const tail=enc.flush();if(tail.length)parts.push(new Uint8Array(tail));
  return new Blob(parts,{type:"audio/mpeg"});
}
async function decodeAudio(file){
  const ctx=new (window.AudioContext||window.webkitAudioContext)();
  try{return await ctx.decodeAudioData(await file.arrayBuffer())}
  catch(e){throw new Error("Your browser could not decode that file's audio. Try MP3, WAV, M4A or an MP4 with a standard audio track.")}
  finally{ctx.close()}
}
async function recordVideo(file,{maxWidth=854,bitrate=1000000}={}){
  const url=URL.createObjectURL(file);const video=document.createElement("video");
  video.src=url;video.muted=true;video.playsInline=true;
  await new Promise((res,rej)=>{video.onloadedmetadata=res;video.onerror=()=>rej(new Error("Browser cannot play that video format"))});
  const scale=Math.min(1,maxWidth/video.videoWidth);
  const c=document.createElement("canvas");c.width=Math.round(video.videoWidth*scale/2)*2;c.height=Math.round(video.videoHeight*scale/2)*2;
  const x=c.getContext("2d");
  const stream=c.captureStream(30);
  try{const vs=video.captureStream?video.captureStream():null;vs&&vs.getAudioTracks().forEach(t=>stream.addTrack(t))}catch(e){}
  const mime=["video/mp4","video/webm;codecs=vp9","video/webm"].find(m=>window.MediaRecorder&&MediaRecorder.isTypeSupported(m));
  if(!mime)throw new Error("MediaRecorder is not supported in this browser");
  const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:bitrate});
  const chunks=[];rec.ondataavailable=e=>e.data.size&&chunks.push(e.data);
  const done=new Promise(r=>rec.onstop=r);
  let raf;const draw=()=>{x.drawImage(video,0,0,c.width,c.height);if(!video.ended)raf=requestAnimationFrame(draw)};
  rec.start(500);await video.play();draw();
  await new Promise(r=>{video.onended=r});
  cancelAnimationFrame(raf);rec.stop();await done;URL.revokeObjectURL(url);
  return {blob:new Blob(chunks,{type:mime}),ext:mime.includes("mp4")?"mp4":"webm",width:c.width,height:c.height,duration:video.duration};
}

const FIELD_DEFS={
 "sign-pdf":[["name","Or type your name instead","text","Your name"]],
 "redact-pdf":[["term","Word or phrase to black out","text","e.g. salary"]],
 "organize-pdf-pages":[["order","New page order (e.g. 3,1,2)","text"]],
 "crop-pdf":[["pct","Crop margin from each edge %","number","10"]],
 "fill-pdf-form":[["fields","One per line: field name = value","text","Use the text box below instead"]],
 "compress-image-to-kb":[["kb","Target size (KB)","number","100"]],
 "image-upscaler":[["factor","Scale factor","select","2|3|4"]],
 "remove-white-background":[["tol","Tolerance 0-100","number","30"]],
 "background-changer":[["tol","Tolerance 0-100","number","30"],["color","New background colour","color"]],
 "blur-face":[["x","Region left %","number","30"],["y","Region top %","number","20"],["w","Region width %","number","40"],["h","Region height %","number","40"]],
 "watermark-image":[["text","Watermark text","text","DRAFT"]],
 "meme-generator":[["top","Top text","text"],["bottom","Bottom text","text"]],
 "logo-maker":[["text","Logo text","text","Your brand"],["shape","Shape","select","circle|square|none"],["bg","Background","color"],["fg","Text colour","color"]],
 "photo-editor":[["brightness","Brightness %","number","100"],["contrast","Contrast %","number","100"],["saturate","Saturation %","number","100"]],
 "audio-trimmer":[["start","Start (seconds)","number","0"],["end","End (seconds, blank = end)","number"]],
 "video-compressor":[["width","Max width px","number","640"],["kbps","Video bitrate kbps","number","600"]],
 "video-to-gif":[["seconds","Seconds to capture","number","3"],["width","GIF width px","number","320"]],
 "gif-maker":[["delay","Frame delay (centiseconds)","number","50"],["width","GIF width px","number","480"]],
 "text-to-speech":[["rate","Speed 0.5-2","number","1"],["pitch","Pitch 0.5-2","number","1"]],
 "grammar-checker":[], "citation-generator":[["author","Author (Surname, First)","text"],["year","Year","number"],["title","Title","text"],["source","Publisher / journal / site","text"],["style","Style","select","APA|MLA|Harvard"]],
 "translator":[["from","From language code","text","en"],["to","To language code","text","es"]],
 "hashtag-generator":[["count","How many","number","15"]],
 "gpa-calculator":[["grades","Grades with credits, e.g. A:3, B+:4","text","A:3, B:3"]],
 "calorie-calculator":[["kg","Weight kg","number"],["cm","Height cm","number"],["age","Age","number"],["sex","Sex","select","female|male"],["activity","Activity","select","sedentary|light|moderate|active"]],
 "retirement-calculator":[["age","Current age","number","30"],["retire","Retirement age","number","67"],["saved","Already saved","number","0"],["monthly","Monthly saving","number","200"],["rate","Annual return %","number","5"]],
 "income-tax-calculator-uk":[["salary","Annual salary £","number","35000"]],
 "fraction-calculator":[["a","First fraction","text","1/2"],["b","Second fraction","text","1/3"],["op","Operation","select","add|subtract|multiply|divide"]],
 "resume-builder":[["name","Full name","text"],["role","Job title","text"],["email","Email","text"],["phone","Phone","text"]],
 "invoice-generator":[["from","From (your name/business)","text"],["to","Billed to","text"],["number","Invoice number","text","001"],["items","Items, one per line: description | qty | price","text","Use text box below"]],
 "barcode-generator":[["code","Code (letters, numbers, - . $ / + % space)","text","HELLO-123"]],
 "currency-converter":[["amount","Amount","number","100"],["from","From","select","GBP|USD|EUR|JPY|AUD|CAD|INR|CHF"],["to","To","select","USD|GBP|EUR|JPY|AUD|CAD|INR|CHF"]],
 "time-zone-converter":[["time","Date and time","datetime-local"],["zone","Target time zone","select","Europe/London|America/New_York|America/Los_Angeles|Asia/Dubai|Asia/Kolkata|Asia/Tokyo|Australia/Sydney|UTC"]],
 "random-name-generator":[["count","How many","number","10"]],
 "dice-roller":[["dice","Number of dice","number","2"],["sides","Sides per die","number","6"]],
 "countdown-timer":[["minutes","Minutes","number","5"]],
 "pomodoro-timer":[["work","Work minutes","number","25"],["rest","Break minutes","number","5"]],
};
const FILE_ACCEPT={
 "pdf-to-word":".pdf","word-to-pdf":".docx","pdf-to-excel":".pdf","excel-to-pdf":".xlsx,.csv","pdf-to-powerpoint":".pdf","powerpoint-to-pdf":".pptx",
 "sign-pdf":".pdf","unlock-pdf":".pdf","redact-pdf":".pdf","compare-pdf":".pdf","organize-pdf-pages":".pdf","crop-pdf":".pdf","pdf-to-jpg":".pdf","jpg-to-pdf":"image/jpeg,image/png","ocr-pdf":".pdf","fill-pdf-form":".pdf",
 "heic-to-jpg":".heic,.heif,image/heic","svg-to-png":".svg,image/svg+xml","image-to-svg":"image/*","remove-white-background":"image/*","background-changer":"image/*",
 "image-upscaler":"image/*","compress-image-to-kb":"image/*","passport-photo":"image/*","meme-generator":"image/*","logo-maker":"","photo-editor":"image/*",
 "watermark-image":"image/*","blur-face":"image/*","image-to-text":"image/*",
 "mp4-to-mp3":"video/*,audio/*","audio-converter":"audio/*,video/*","audio-trimmer":"audio/*,video/*",
 "video-compressor":"video/*","video-converter":"video/*","mov-to-mp4":"video/*,.mov","video-to-gif":"video/*","gif-maker":"image/*",
 "zip-extractor":".zip","zip-creator":"",
};
const MULTI=new Set(["compare-pdf","gif-maker","zip-creator","jpg-to-pdf"]);
const TEXT_OPS=new Set(["grammar-checker","paraphrasing-tool","text-summarizer","translator","text-to-speech","scientific-calculator","fill-pdf-form","invoice-generator","resume-builder"]);
const TEXT2_OPS=new Set(["plagiarism-checker"]);
const NOTES={
 "pdf-to-word":"Extracts the text layer into an editable .docx. Layout, images and tables are not preserved exactly, and scanned PDFs need OCR first.",
 "word-to-pdf":"Reads .docx paragraphs into a clean PDF. Complex formatting, images and tables are simplified to text.",
 "pdf-to-excel":"Splits extracted text lines into spreadsheet cells (columns split on wide gaps). Works best on simple tables; check the result.",
 "excel-to-pdf":"Reads the first sheet of .xlsx (or a CSV) into a text PDF. Formatting and formulas show as stored values.",
 "pdf-to-powerpoint":"One slide per PDF page with its extracted text. Images and layout are not carried over.",
 "powerpoint-to-pdf":"Extracts slide text into a PDF, one page per slide. Images and design are not carried over.",
 "unlock-pdf":"Removes owner restrictions (printing/copying limits) from PDFs that open without a password. It cannot crack a password you do not know.",
 "redact-pdf":"Pages are rendered to images and matches blacked out, so the hidden text is genuinely gone. The result is an image PDF (larger, no selectable text). Check every page before sharing.",
 "fill-pdf-form":"Lists the form fields it finds; add name = value lines in the text box and run again to fill them. Only works on PDFs with real form fields.",
 "ocr-pdf":"OCR runs in your browser via Tesseract.js, downloaded from a CDN on first use (a few MB). Your file is not uploaded. Accuracy depends on scan quality.",
 "image-to-text":"OCR runs in your browser via Tesseract.js, downloaded from a CDN on first use (a few MB). Your image is not uploaded.",
 "heic-to-jpg":"Uses the heic2any decoder from a CDN on first use. Your photo is not uploaded.",
 "remove-white-background":"Removes a plain white/light background by colour tolerance — not AI. Works best on product shots and logos on white.",
 "background-changer":"Replaces a plain white/light background with a solid colour by tolerance — not AI cut-out.",
 "image-upscaler":"Enlarges with smooth interpolation. It cannot invent detail like an AI upscaler.",
 "image-to-svg":"Wraps your image inside an SVG file. It does not vectorise/trace the artwork.",
 "mp4-to-mp3":"Decodes the audio track in your browser and encodes MP3 (lamejs from CDN). Only convert files you have the rights to.",
 "video-compressor":"Re-encodes in real time by playing the video through a canvas, so a 1-minute video takes about a minute. Output is WebM (or MP4 where the browser supports recording it). Keep this tab in front.",
 "video-converter":"Re-encodes in real time in your browser. Output is WebM, or MP4 where the browser supports recording it. Keep this tab in front.",
 "mov-to-mp4":"Re-encodes in real time in your browser. Output is MP4 where the browser supports recording it, otherwise WebM. Keep this tab in front.",
 "video-to-gif":"Captures the first seconds as frames. GIFs get big fast — keep width and seconds small.",
 "speech-to-text":"Uses your browser's speech recognition (best in Chrome). Audio may be processed by your browser vendor's service.",
 "translator":"Sends the text to the free MyMemory translation API. Do not paste anything private.",
 "currency-converter":"Fetches live rates from the free Frankfurter API (ECB reference rates).",
 "ip-address-lookup":"Asks ipify what public IP address your connection shows.",
 "plagiarism-checker":"Compares two texts against each other for overlap. It does not search the web, so it cannot detect copying from online sources.",
 "grammar-checker":"Basic rule checks only (double words, capitalisation, spacing, common mistakes) — not a full grammar engine.",
 "paraphrasing-tool":"Swaps common words for synonyms as a starting point. Always read and rewrite the result yourself.",
 "income-tax-calculator-uk":"Estimate using 2026/27 England/Wales/NI bands, personal allowance and employee National Insurance. Not tax advice.",
 "passport-photo":"Centre-crops to the 35x45mm ratio. Check your country's rules for background, expression and head size before submitting.",
 "screen-recorder":"Your browser will ask what to share. Recording stays on your device.",
 "voice-recorder":"Your browser will ask for microphone access. Recording stays on your device.",
};

export default function ExtraTools({tool}){
 const op=tool.config.op;
 const[txt,setTxt]=useState("");const[txt2,setTxt2]=useState("");const[out,setOut]=useState("");const[err,setErr]=useState("");
 const[vals,setVals]=useState({});const[files,setFiles]=useState([]);const[busy,setBusy]=useState(false);
 const sigRef=useRef();const sigDrawn=useRef(false);
 const[elapsed,setElapsed]=useState(0);const[running,setRunning]=useState(false);
 const[typed,setTyped]=useState("");const[typingStart,setTypingStart]=useState(null);
 const[recording,setRecording]=useState(false);const recRef=useRef(null);
 useEffect(()=>{if(!running)return;const t0=Date.now()-elapsed*1000;const id=setInterval(()=>setElapsed((Date.now()-t0)/1000),100);return()=>clearInterval(id)},[running]);
 const fmtTime=s=>`${String(Math.floor(s/60)).padStart(2,"0")}:${String(Math.floor(s%60)).padStart(2,"0")}.${Math.floor(s%1*10)}`;
 const N=(k,d=0)=>{const v=parseFloat(vals[k]);return isNaN(v)?d:v};
 const run=fn=>async()=>{setErr("");setBusy(true);try{await fn()}catch(e){setErr(e.message||String(e))}setBusy(false)};
 const needFile=()=>{if(!files[0])throw new Error("Choose a file first");return files[0]};

 async function pdfOffice(){
  const f=needFile();
  if(op==="pdf-to-word"){const{pages}=await pdfPagesText(f);const paras=pages.flatMap((ls,i)=>[...ls,""]);if(!paras.join("").trim())throw new Error("No text layer found — try OCR PDF first");dl(new Blob([makeDocx(paras)],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}),"converted.docx");setOut(`Done: ${pages.length} page(s) of text into converted.docx`);return}
  if(op==="pdf-to-excel"){const{pages}=await pdfPagesText(f);const rows=pages.flat().map(l=>l.split(/\s{2,}|\t/).map(s=>s.trim()));if(!rows.length)throw new Error("No text layer found — try OCR PDF first");dl(new Blob([makeXlsx(rows)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),"converted.xlsx");setOut(`Done: ${rows.length} rows into converted.xlsx`);return}
  if(op==="pdf-to-powerpoint"){const{pages}=await pdfPagesText(f);const slides=pages.map((ls,i)=>({title:ls[0]||`Page ${i+1}`,lines:ls.slice(1)}));dl(new Blob([makePptx(slides)],{type:"application/vnd.openxmlformats-officedocument.presentationml.presentation"}),"converted.pptx");setOut(`Done: ${slides.length} slide(s)`);return}
  if(op==="word-to-pdf"){const z=await readZip(await f.arrayBuffer());const paras=officeXmlToParagraphs(await z.text("word/document.xml"));if(!paras.length)throw new Error("No readable text in that .docx");dl(await textPagesToPdf([paras]),"converted.pdf");setOut(`Done: ${paras.length} paragraph(s)`);return}
  if(op==="powerpoint-to-pdf"){const z=await readZip(await f.arrayBuffer());const names=z.names.filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>parseInt(a.match(/\d+/))-parseInt(b.match(/\d+/)));if(!names.length)throw new Error("No slides found in that .pptx");const pages=[];for(const n of names)pages.push(officeXmlToParagraphs(await z.text(n)));dl(await textPagesToPdf(pages),"converted.pdf");setOut(`Done: ${pages.length} slide(s)`);return}
  if(op==="excel-to-pdf"){
    let rows=[];
    if(f.name.toLowerCase().endsWith(".csv")){rows=(await f.text()).trim().split(/\r?\n/).map(l=>l.split(","))}
    else{
      const z=await readZip(await f.arrayBuffer());
      const sharedXml=await z.text("xl/sharedStrings.xml");
      const shared=sharedXml?[...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m=>[...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(x=>x[1]).join("")):[];
      const sheetName=z.names.find(n=>/^xl\/worksheets\/sheet\d+\.xml$/.test(n));
      const sheet=await z.text(sheetName);if(!sheet)throw new Error("No worksheet found");
      rows=[...sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map(r=>[...r[1].matchAll(/<c[^>]*(?:\st="([^"]*)")?[^>]*>(?:<v>([^<]*)<\/v>|<is><t[^>]*>([^<]*)<\/t><\/is>)?<\/c>/g)].map(c=>{
        if(c[3]!=null)return c[3];if(c[1]==="s")return shared[parseInt(c[2])]||"";return c[2]||"";
      }));
    }
    if(!rows.length)throw new Error("No rows found");
    dl(await textPagesToPdf([rows.map(r=>r.join("   "))]),"converted.pdf");setOut(`Done: ${rows.length} row(s)`);return;
  }
  const {PDFDocument,StandardFonts,rgb}=await import("pdf-lib");
  if(op==="unlock-pdf"){const doc=await PDFDocument.load(await f.arrayBuffer(),{ignoreEncryption:true});dl(new Blob([await doc.save()],{type:"application/pdf"}),"unlocked.pdf");setOut("Saved a copy without owner restrictions. If it needed a password to open, this will not have removed that.");return}
  if(op==="compare-pdf"){
    if(files.length<2)throw new Error("Choose two PDFs");
    const a=(await pdfPagesText(files[0])).pages.flat(),b=(await pdfPagesText(files[1])).pages.flat();
    const setB=new Set(b),setA=new Set(a);
    const onlyA=a.filter(l=>!setB.has(l)),onlyB=b.filter(l=>!setA.has(l));
    setOut(`Lines: ${a.length} vs ${b.length}\nOnly in first (${onlyA.length}):\n${onlyA.slice(0,40).map(l=>"- "+l).join("\n")}\n\nOnly in second (${onlyB.length}):\n${onlyB.slice(0,40).map(l=>"+ "+l).join("\n")}`);return;
  }
  if(op==="ocr-pdf"||op==="image-to-text"){
    await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");
    let imageSource=f;
    if(op==="ocr-pdf"){
      const pdfjs=await import("pdfjs-dist");pdfjs.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
      const pdf=await pdfjs.getDocument({data:await f.arrayBuffer()}).promise;
      let all="";
      for(let i=1;i<=Math.min(pdf.numPages,10);i++){
        setOut(`OCR page ${i} of ${Math.min(pdf.numPages,10)}…`);
        const pg=await pdf.getPage(i);const vp=pg.getViewport({scale:2});
        const c=document.createElement("canvas");c.width=vp.width;c.height=vp.height;
        await pg.render({canvasContext:c.getContext("2d"),viewport:vp}).promise;
        const{data}=await window.Tesseract.recognize(c,"eng");
        all+=data.text.trim()+"\n\n";
      }
      setOut(all.trim()||"No text recognised");return;
    }
    const{data}=await window.Tesseract.recognize(imageSource,"eng");
    setOut(data.text.trim()||"No text recognised");return;
  }
  if(op==="redact-pdf"){
    const term=(vals.term||"").trim();if(!term)throw new Error("Enter the word or phrase to black out");
    const pdfjs=await import("pdfjs-dist");pdfjs.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
    const pdf=await pdfjs.getDocument({data:await f.arrayBuffer()}).promise;
    const doc=await PDFDocument.create();let hits=0;
    for(let i=1;i<=pdf.numPages;i++){
      const pg=await pdf.getPage(i);const scale=2;const vp=pg.getViewport({scale});
      const c=document.createElement("canvas");c.width=vp.width;c.height=vp.height;
      const x=c.getContext("2d");await pg.render({canvasContext:x,viewport:vp}).promise;
      const tc=await pg.getTextContent();x.fillStyle="#000";
      for(const it of tc.items){
        if(it.str.toLowerCase().includes(term.toLowerCase())){
          hits++;const tx=it.transform[4]*scale,ty=vp.height-it.transform[5]*scale;
          x.fillRect(tx-2,ty-it.height*scale-2,it.width*scale+4,it.height*scale+6);
        }
      }
      const jpg=await canvasBlob(c,"image/jpeg",.85);
      const img=await doc.embedJpg(await jpg.arrayBuffer());
      const page=doc.addPage([vp.width/scale,vp.height/scale]);
      page.drawImage(img,{x:0,y:0,width:vp.width/scale,height:vp.height/scale});
    }
    dl(new Blob([await doc.save()],{type:"application/pdf"}),"redacted.pdf");
    setOut(`Blacked out ${hits} match(es) of "${term}". Pages are now images so the text is gone. Check every page — split words may be missed.`);return;
  }
  const doc=await PDFDocument.load(await f.arrayBuffer(),{ignoreEncryption:true});
  if(op==="sign-pdf"){
    const page=doc.getPages()[doc.getPageCount()-1];
    if(sigRef.current&&sigDrawn.current){
      const png=await canvasBlob(sigRef.current,"image/png");
      const img=await doc.embedPng(await png.arrayBuffer());
      page.drawImage(img,{x:50,y:60,width:180,height:180*img.height/img.width});
    }else if(vals.name){
      const font=await doc.embedFont(StandardFonts.TimesRomanItalic);
      page.drawText(vals.name,{x:50,y:70,size:28,font,color:rgb(.1,.1,.4)});
    }else throw new Error("Draw a signature or type your name");
    dl(new Blob([await doc.save()],{type:"application/pdf"}),"signed.pdf");setOut("Signature placed at the bottom of the last page.");return;
  }
  if(op==="organize-pdf-pages"){
    const order=(vals.order||"").split(/[,\s]+/).filter(Boolean).map(s=>parseInt(s)-1);
    if(!order.length||order.some(i=>isNaN(i)||i<0||i>=doc.getPageCount()))throw new Error(`Enter page numbers between 1 and ${doc.getPageCount()}, e.g. 3,1,2`);
    const nd=await PDFDocument.create();(await nd.copyPages(doc,order)).forEach(p=>nd.addPage(p));
    dl(new Blob([await nd.save()],{type:"application/pdf"}),"organized.pdf");setOut(`New order: ${order.map(i=>i+1).join(", ")}`);return;
  }
  if(op==="crop-pdf"){
    const pct=Math.min(45,Math.max(0,N("pct",10)))/100;
    doc.getPages().forEach(p=>{const{w,h}={w:p.getWidth(),h:p.getHeight()};p.setCropBox(w*pct,h*pct,w*(1-2*pct),h*(1-2*pct))});
    dl(new Blob([await doc.save()],{type:"application/pdf"}),"cropped.pdf");setOut("Margins cropped on every page.");return;
  }
  if(op==="fill-pdf-form"){
    const form=doc.getForm();const fields=form.getFields();
    if(!fields.length)throw new Error("This PDF has no fillable form fields");
    const wanted={};txt.split("\n").forEach(l=>{const i=l.indexOf("=");if(i>0)wanted[l.slice(0,i).trim()]=l.slice(i+1).trim()});
    let filled=0;
    for(const field of fields){
      const name=field.getName();
      if(wanted[name]!=null){try{field.setText(wanted[name]);filled++}catch(e){try{field.check();filled++}catch(e2){}}}
    }
    if(!filled){setOut("Form fields found:\n"+fields.map(x=>x.getName()).join("\n")+"\n\nAdd lines like:  fieldname = value  in the text box, then run again.");return}
    try{form.flatten()}catch(e){}
    dl(new Blob([await doc.save()],{type:"application/pdf"}),"filled.pdf");setOut(`Filled ${filled} field(s).`);return;
  }
  if(op==="pdf-to-jpg"){
    const pdfjs=await import("pdfjs-dist");pdfjs.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
    const pdf=await pdfjs.getDocument({data:await f.arrayBuffer()}).promise;
    for(let i=1;i<=Math.min(pdf.numPages,20);i++){
      const pg=await pdf.getPage(i);const vp=pg.getViewport({scale:2});
      const c=document.createElement("canvas");c.width=vp.width;c.height=vp.height;
      const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);
      await pg.render({canvasContext:x,viewport:vp}).promise;
      dl(await canvasBlob(c,"image/jpeg",.9),`page-${i}.jpg`);
    }
    setOut(`Downloaded ${Math.min(pdf.numPages,20)} page image(s)${pdf.numPages>20?" (first 20)":""}.`);return;
  }
  if(op==="jpg-to-pdf"){
    const nd=await PDFDocument.create();
    for(const file of files){const bytes=await file.arrayBuffer();const im=file.type.includes("png")?await nd.embedPng(bytes):await nd.embedJpg(bytes);const p=nd.addPage([im.width,im.height]);p.drawImage(im,{x:0,y:0,width:im.width,height:im.height})}
    dl(new Blob([await nd.save()],{type:"application/pdf"}),"images.pdf");setOut(`${files.length} image(s) converted.`);return;
  }
 }

 async function imageOps(){
  if(op==="logo-maker"){
    const c=document.createElement("canvas");c.width=c.height=800;const x=c.getContext("2d");
    x.fillStyle=vals.bg||"#0f6b4f";
    if((vals.shape||"circle")==="circle"){x.beginPath();x.arc(400,400,380,0,7);x.fill()}
    else if(vals.shape==="square"){x.beginPath();x.roundRect(20,20,760,760,120);x.fill()}
    else x.fillRect(0,0,800,800);
    x.fillStyle=vals.fg||"#ffffff";x.textAlign="center";x.textBaseline="middle";
    const text=vals.text||"Your brand";let size=110;x.font=`700 ${size}px sans-serif`;
    while(x.measureText(text).width>640&&size>24){size-=8;x.font=`700 ${size}px sans-serif`}
    x.fillText(text,400,400);
    dl(await canvasBlob(c),"logo.png");setOut("Logo downloaded (800x800 PNG).");return;
  }
  const f=needFile();
  if(op==="heic-to-jpg"){
    await loadScript("https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js");
    const blob=await window.heic2any({blob:f,toType:"image/jpeg",quality:.9});
    dl(Array.isArray(blob)?blob[0]:blob,"converted.jpg");setOut("Converted to JPG.");return;
  }
  if(op==="image-to-svg"){
    const img=await loadImg(f);const c=document.createElement("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;
    c.getContext("2d").drawImage(img,0,0);
    const data=c.toDataURL("image/png");
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${c.width}" height="${c.height}" viewBox="0 0 ${c.width} ${c.height}"><image width="${c.width}" height="${c.height}" href="${data}"/></svg>`;
    dl(new Blob([svg],{type:"image/svg+xml"}),"image.svg");setOut("SVG downloaded (image embedded, not traced).");return;
  }
  const img=await loadImg(f);
  const make=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return[c,c.getContext("2d")]};
  if(op==="svg-to-png"){const[c,x]=make(img.naturalWidth||800,img.naturalHeight||800);x.drawImage(img,0,0,c.width,c.height);dl(await canvasBlob(c),"converted.png");setOut(`PNG ${c.width}x${c.height} downloaded.`);return}
  if(op==="passport-photo"){
    const ratio=35/45;let w=img.naturalWidth,h=w/ratio;
    if(h>img.naturalHeight){h=img.naturalHeight;w=h*ratio}
    const[c,x]=make(413,531);x.fillStyle="#fff";x.fillRect(0,0,413,531);
    x.drawImage(img,(img.naturalWidth-w)/2,Math.max(0,(img.naturalHeight-h)/4),w,h,0,0,413,531);
    dl(await canvasBlob(c,"image/jpeg",.95),"passport-photo.jpg");setOut("413x531px (35x45mm at 300dpi) downloaded.");return;
  }
  if(op==="compress-image-to-kb"){
    const target=N("kb",100)*1024;let scale=1,blob=null;
    for(let attempt=0;attempt<8;attempt++){
      const[c,x]=make(Math.round(img.naturalWidth*scale),Math.round(img.naturalHeight*scale));
      x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
      let lo=.1,hi=.95;
      for(let i=0;i<7;i++){const mid=(lo+hi)/2;blob=await canvasBlob(c,"image/jpeg",mid);if(blob.size>target)hi=mid;else lo=mid}
      blob=await canvasBlob(c,"image/jpeg",lo);
      if(blob.size<=target||scale<.2)break;scale*=.75;
    }
    dl(blob,"compressed.jpg");setOut(`Result ${(blob.size/1024).toFixed(1)} KB (target ${N("kb",100)} KB).`);return;
  }
  if(op==="remove-white-background"||op==="background-changer"){
    const[c,x]=make(img.naturalWidth,img.naturalHeight);x.drawImage(img,0,0);
    const data=x.getImageData(0,0,c.width,c.height);const tol=N("tol",30)/100*255;
    const bg=vals.color||"#2563eb";const br=parseInt(bg.slice(1,3),16),bgc=parseInt(bg.slice(3,5),16),bb=parseInt(bg.slice(5,7),16);
    for(let i=0;i<data.data.length;i+=4){
      const r=data.data[i],g=data.data[i+1],b=data.data[i+2];
      if(r>255-tol&&g>255-tol&&b>255-tol){
        if(op==="remove-white-background")data.data[i+3]=0;
        else{data.data[i]=br;data.data[i+1]=bgc;data.data[i+2]=bb}
      }
    }
    x.putImageData(data,0,0);
    dl(await canvasBlob(c,op==="remove-white-background"?"image/png":"image/jpeg"),op==="remove-white-background"?"no-background.png":"new-background.jpg");
    setOut("Done. Plain backgrounds work best; white parts of the subject may also change.");return;
  }
  const scale=op==="image-upscaler"?N("factor",2):1;
  const[c,x]=make(Math.round(img.naturalWidth*scale),Math.round(img.naturalHeight*scale));
  if(op==="photo-editor")x.filter=`brightness(${N("brightness",100)}%) contrast(${N("contrast",100)}%) saturate(${N("saturate",100)}%)`;
  x.imageSmoothingEnabled=true;x.imageSmoothingQuality="high";
  x.drawImage(img,0,0,c.width,c.height);
  if(op==="meme-generator"){
    x.filter="none";x.textAlign="center";x.fillStyle="#fff";x.strokeStyle="#000";
    const size=Math.max(28,c.width/10);x.font=`900 ${size}px Impact, sans-serif`;x.lineWidth=size/8;
    const draw=(t,y)=>{if(!t)return;const s=t.toUpperCase();x.strokeText(s,c.width/2,y,c.width-20);x.fillText(s,c.width/2,y,c.width-20)};
    draw(vals.top,size+10);draw(vals.bottom,c.height-16);
  }
  if(op==="watermark-image"){
    x.filter="none";x.save();x.translate(c.width/2,c.height/2);x.rotate(-Math.PI/6);
    x.font=`700 ${Math.max(28,c.width/12)}px sans-serif`;x.textAlign="center";
    x.fillStyle="rgba(255,255,255,.45)";x.fillText(vals.text||"DRAFT",0,0);x.restore();
  }
  if(op==="blur-face"){
    const bx=c.width*N("x",30)/100,by=c.height*N("y",20)/100,bw=c.width*N("w",40)/100,bh=c.height*N("h",40)/100;
    x.filter="blur(18px)";x.drawImage(img,bx,by,bw,bh,bx-20,by-20,bw+40,bh+40);x.filter="none";
    x.save();x.beginPath();x.rect(bx,by,bw,bh);x.clip();x.filter="blur(18px)";x.drawImage(img,0,0);x.restore();
  }
  dl(await canvasBlob(c,"image/png"),"output.png");
  setOut(`Done: ${c.width}x${c.height}px PNG downloaded.`);
 }

 async function mediaOps(){
  if(op==="mp4-to-mp3"||op==="audio-converter"||op==="audio-trimmer"){
    const f=needFile();const buffer=await decodeAudio(f);
    const start=op==="audio-trimmer"?N("start",0):0;
    const end=op==="audio-trimmer"&&vals.end?N("end"):null;
    if(op==="audio-converter"){dl(encodeWav(buffer,start,end),"converted.wav");setOut(`WAV downloaded (${buffer.duration.toFixed(1)}s, ${buffer.sampleRate}Hz).`)}
    else{dl(await encodeMp3(buffer,start,end),"converted.mp3");setOut("MP3 downloaded (128kbps).")}
    return;
  }
  if(op==="video-compressor"||op==="video-converter"||op==="mov-to-mp4"){
    const f=needFile();setOut("Recording in real time — keep this tab in front…");
    const opts=op==="video-compressor"?{maxWidth:N("width",640),bitrate:N("kbps",600)*1000}:{maxWidth:1280,bitrate:2500000};
    const{blob,ext,width,height}=await recordVideo(f,opts);
    dl(blob,"converted."+ext);
    setOut(`Done: ${width}x${height} .${ext}, ${(blob.size/1048576).toFixed(2)} MB (was ${(f.size/1048576).toFixed(2)} MB).`);return;
  }
  if(op==="video-to-gif"){
    const f=needFile();const url=URL.createObjectURL(f);const video=document.createElement("video");
    video.src=url;video.muted=true;video.playsInline=true;
    await new Promise((res,rej)=>{video.onloadedmetadata=res;video.onerror=()=>rej(new Error("Browser cannot play that video"))});
    const w=N("width",320),h=Math.round(w*video.videoHeight/video.videoWidth);
    const c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d");
    const frames=[];const total=Math.min(N("seconds",3),video.duration||3);const fps=8;
    await video.play();
    for(let t=0;t<total;t+=1/fps){
      await new Promise(r=>setTimeout(r,1000/fps));
      x.drawImage(video,0,0,w,h);
      frames.push({rgba:x.getImageData(0,0,w,h).data,width:w,height:h});
      if(video.ended)break;
    }
    video.pause();URL.revokeObjectURL(url);
    const gif=encodeGif(frames,Math.round(100/fps));
    dl(new Blob([gif],{type:"image/gif"}),"clip.gif");
    setOut(`GIF downloaded: ${frames.length} frames, ${(gif.length/1024).toFixed(0)} KB.`);return;
  }
  if(op==="gif-maker"){
    if(files.length<2)throw new Error("Choose at least two images");
    const w=N("width",480);const imgs=[];
    for(const f of files.slice(0,30))imgs.push(await loadImg(f));
    const h=Math.round(w*imgs[0].naturalHeight/imgs[0].naturalWidth);
    const c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d");
    const frames=imgs.map(img=>{x.fillStyle="#fff";x.fillRect(0,0,w,h);x.drawImage(img,0,0,w,h);return{rgba:x.getImageData(0,0,w,h).data,width:w,height:h}});
    const gif=encodeGif(frames,Math.max(2,N("delay",50)));
    dl(new Blob([gif],{type:"image/gif"}),"animation.gif");
    setOut(`GIF downloaded: ${frames.length} frames, ${(gif.length/1024).toFixed(0)} KB.`);return;
  }
 }

 async function textOps(){
  if(op==="grammar-checker"){
    const issues=[];const t=txt;
    [...t.matchAll(/\b(\w+)\s+\1\b/gi)].forEach(m=>issues.push(`Repeated word: "${m[0]}"`));
    [...t.matchAll(/(^|[.!?]\s+)([a-z])/g)].forEach(m=>issues.push(`Sentence should start with a capital: "…${t.slice(Math.max(0,m.index),m.index+24)}…"`));
    [...t.matchAll(/\s+([,.!?;:])/g)].forEach(()=>issues.push("Space before punctuation"));
    [...t.matchAll(/([,.!?;:])([A-Za-z])/g)].forEach(m=>issues.push(`Missing space after punctuation: "${m[0]}"`));
    const common={teh:"the",recieve:"receive",seperate:"separate",occured:"occurred",definately:"definitely",accomodate:"accommodate",enviroment:"environment",goverment:"government",wich:"which",thier:"their",alot:"a lot",cant:"can't",dont:"don't",wont:"won't",im:"I'm"};
    for(const[w,fix]of Object.entries(common))if(new RegExp(`\\b${w}\\b`,"i").test(t))issues.push(`"${w}" → "${fix}"`);
    if(/\bi\b/.test(t))issues.push('Standalone "i" should be "I"');
    if(!/[.!?]\s*$/.test(t.trim())&&t.trim())issues.push("No ending punctuation");
    setOut(issues.length?[...new Set(issues)].join("\n"):"No basic issues found. This is a rule check, not a full grammar engine.");return;
  }
  if(op==="paraphrasing-tool"){
    const syn={important:"significant",big:"large",small:"compact",fast:"quick",good:"strong",bad:"poor",use:"utilise",make:"create",show:"demonstrate",help:"support",get:"obtain",many:"numerous",also:"additionally",but:"however",so:"therefore",very:"highly",really:"truly",thing:"item",people:"individuals",buy:"purchase",start:"begin",end:"finish",need:"require",want:"wish",think:"believe",say:"state",new:"fresh",easy:"simple",hard:"difficult",happy:"pleased",showcase:"present"};
    let changed=0;
    const outText=txt.replace(/\b[A-Za-z]+\b/g,w=>{const s=syn[w.toLowerCase()];if(!s)return w;changed++;return w[0]===w[0].toUpperCase()?s[0].toUpperCase()+s.slice(1):s});
    setOut(outText+`\n\n(${changed} word(s) swapped — read it through and rewrite in your own voice.)`);return;
  }
  if(op==="text-summarizer"){
    const sentences=txt.match(/[^.!?]+[.!?]+/g)||[];
    if(sentences.length<3)throw new Error("Paste at least a few sentences");
    const freq={};txt.toLowerCase().replace(/[^a-z\s]/g,"").split(/\s+/).forEach(w=>{if(w.length>3)freq[w]=(freq[w]||0)+1});
    const scored=sentences.map((s,i)=>({s:s.trim(),i,score:s.toLowerCase().split(/\s+/).reduce((a,w)=>a+(freq[w.replace(/[^a-z]/g,"")]||0),0)/Math.max(1,s.split(/\s+/).length)}));
    const keep=Math.max(1,Math.ceil(sentences.length/4));
    setOut(scored.sort((a,b)=>b.score-a.score).slice(0,keep).sort((a,b)=>a.i-b.i).map(x=>x.s).join(" "));return;
  }
  if(op==="plagiarism-checker"){
    const shingles=t=>{const w=t.toLowerCase().replace(/[^a-z0-9\s]/g,"").split(/\s+/).filter(Boolean);const s=new Set();for(let i=0;i+4<w.length;i++)s.add(w.slice(i,i+5).join(" "));return s};
    const a=shingles(txt),b=shingles(txt2);
    if(!a.size||!b.size)throw new Error("Both texts need at least a sentence or two");
    const shared=[...a].filter(x=>b.has(x));
    setOut(`Overlap: ${(shared.length/Math.min(a.size,b.size)*100).toFixed(1)}% of 5-word phrases match\nMatching phrases: ${shared.length}\n\n${shared.slice(0,15).map(s=>'"'+s+'…"').join("\n")}\n\nThis compares the two texts only — it does not search the web.`);return;
  }
  if(op==="citation-generator"){
    const{author="Author, A.",year="2026",title="Title",source="Source",style="APA"}=vals;
    setOut(style==="APA"?`${author} (${year}). ${title}. ${source}.`
      :style==="MLA"?`${author}. "${title}." ${source}, ${year}.`
      :`${author} (${year}) ${title}. ${source}.`);return;
  }
  if(op==="translator"){
    const url=`https://api.mymemory.translated.net/get?q=${encodeURIComponent(txt.slice(0,500))}&langpair=${vals.from||"en"}|${vals.to||"es"}`;
    const r=await fetch(url);const j=await r.json();
    if(!j.responseData)throw new Error("Translation failed — check language codes (en, es, fr, de, ur, hi…)");
    setOut(j.responseData.translatedText);return;
  }
  if(op==="hashtag-generator"){
    const words=[...new Set(txt.toLowerCase().replace(/[^a-z0-9\s]/g,"").split(/\s+/).filter(w=>w.length>2))];
    const tags=words.map(w=>"#"+w);
    const combos=[];for(let i=0;i+1<words.length;i++)combos.push("#"+words[i]+words[i+1]);
    setOut([...tags,...combos].slice(0,N("count",15)).join(" ")||"Type a topic or caption first");return;
  }
  if(op==="scientific-calculator"){
    const expr=txt.trim().toLowerCase().replace(/\^/g,"**").replace(/π/g,"pi");
    if(!/^[0-9+\-*/().\s%a-z]+$/.test(expr))throw new Error("Use numbers and + - * / ^ ( ) plus sin cos tan sqrt log ln pi e");
    const scope={sin:Math.sin,cos:Math.cos,tan:Math.tan,sqrt:Math.sqrt,log:Math.log10,ln:Math.log,abs:Math.abs,pi:Math.PI,e:Math.E};
    const names=Object.keys(scope);
    const fn=new Function(...names,`"use strict";return (${expr})`);
    const result=fn(...names.map(n=>scope[n]));
    if(typeof result!=="number"||!isFinite(result))throw new Error("Could not evaluate that");
    setOut(`${txt} = ${fmt(result)}`);return;
  }
  if(op==="gpa-calculator"){
    const points={"A+":4,"A":4,"A-":3.7,"B+":3.3,"B":3,"B-":2.7,"C+":2.3,"C":2,"C-":1.7,"D+":1.3,"D":1,"F":0};
    let total=0,credits=0;
    for(const part of (vals.grades||"").split(",")){const[g,c]=part.split(":").map(s=>s.trim());if(points[g.toUpperCase()]==null)throw new Error(`Unknown grade "${g}" — use A, B+, C- etc`);const cr=parseFloat(c)||1;total+=points[g.toUpperCase()]*cr;credits+=cr}
    setOut(`GPA: ${(total/credits).toFixed(2)} over ${credits} credits`);return;
  }
  if(op==="calorie-calculator"){
    const bmr=(vals.sex==="male"?10*N("kg")+6.25*N("cm")-5*N("age")+5:10*N("kg")+6.25*N("cm")-5*N("age")-161);
    const mult={sedentary:1.2,light:1.375,moderate:1.55,active:1.725}[vals.activity||"sedentary"];
    const tdee=bmr*mult;
    setOut(`BMR: ${Math.round(bmr)} kcal/day\nMaintenance: ${Math.round(tdee)} kcal/day\nLose ~0.5kg/week: ${Math.round(tdee-500)} kcal/day\nGain ~0.5kg/week: ${Math.round(tdee+500)} kcal/day`);return;
  }
  if(op==="retirement-calculator"){
    const years=Math.max(0,N("retire",67)-N("age",30));let bal=N("saved");
    const r=N("rate",5)/1200;for(let i=0;i<years*12;i++)bal=bal*(1+r)+N("monthly",200);
    setOut(`In ${years} years: ~${fmt(bal)}\nYou put in: ${fmt(N("saved")+N("monthly",200)*years*12)}\nGrowth: ${fmt(bal-N("saved")-N("monthly",200)*years*12)}\nEstimate only — returns are not guaranteed.`);return;
  }
  if(op==="income-tax-calculator-uk"){
    const salary=N("salary",35000);
    let allowance=12570;if(salary>100000)allowance=Math.max(0,12570-(salary-100000)/2);
    const taxable=Math.max(0,salary-allowance);
    let tax=0;const bands=[[37700,.2],[87440,.4],[Infinity,.45]];let left=taxable;
    for(const[width,rate]of bands){const take=Math.min(left,width);tax+=take*rate;left-=take;if(left<=0)break}
    const ni=Math.max(0,Math.min(salary,50270)-12570)*.08+Math.max(0,salary-50270)*.02;
    setOut(`Gross: £${fmt(salary)}\nIncome tax: £${fmt(tax)}\nNational Insurance: £${fmt(ni)}\nTake-home: £${fmt(salary-tax-ni)} per year (£${fmt((salary-tax-ni)/12)} per month)\nEstimate, England/Wales/NI, no pension/student loan.`);return;
  }
  if(op==="fraction-calculator"){
    const parse=s=>{const[a,b]=String(s).split("/").map(Number);if(!a||!b)throw new Error("Use fractions like 1/2");return[a,b]};
    const[a,b]=parse(vals.a),[c,d]=parse(vals.b);
    const ops={add:[a*d+c*b,b*d],subtract:[a*d-c*b,b*d],multiply:[a*c,b*d],divide:[a*d,b*c]};
    let[n,dn]=ops[vals.op||"add"];const g=(x,y)=>y?g(y,x%y):Math.abs(x);const div=g(n,dn)||1;
    setOut(`${vals.a} ${vals.op||"add"} ${vals.b} = ${n/div}/${dn/div} = ${fmt(n/dn)}`);return;
  }
  if(op==="resume-builder"){
    const lines=[vals.name||"Your Name",vals.role||"",[vals.email,vals.phone].filter(Boolean).join("  ·  "),"",...txt.split("\n")];
    dl(await textPagesToPdf([lines]),"resume.pdf");
    setOut("Resume PDF downloaded. Put sections like Experience, Education, Skills in the text box, one bullet per line.");return;
  }
  if(op==="invoice-generator"){
    const items=txt.split("\n").filter(Boolean).map(l=>{const[d,q,p]=l.split("|").map(s=>s.trim());return{desc:d||l,qty:parseFloat(q)||1,price:parseFloat(p)||0}});
    const total=items.reduce((s,i)=>s+i.qty*i.price,0);
    const lines=[`INVOICE ${vals.number||"001"}`,"",`From: ${vals.from||""}`,`Billed to: ${vals.to||""}`,"",
      ...items.map(i=>`${i.desc}  x${i.qty}  @ ${fmt(i.price)}  =  ${fmt(i.qty*i.price)}`),"",`TOTAL: ${fmt(total)}`];
    dl(await textPagesToPdf([lines]),"invoice.pdf");setOut(`Invoice downloaded. Total ${fmt(total)}.`);return;
  }
  if(op==="barcode-generator"){
    const patterns={"0":"nnnwwnwnn","1":"wnnwnnnnw","2":"nnwwnnnnw","3":"wnwwnnnnn","4":"nnnwwnnnw","5":"wnnwwnnnn","6":"nnwwwnnnn","7":"nnnwnnwnw","8":"wnnwnnwnn","9":"nnwwnnwnn","A":"wnnnnwnnw","B":"nnwnnwnnw","C":"wnwnnwnnn","D":"nnnnwwnnw","E":"wnnnwwnnn","F":"nnwnwwnnn","G":"nnnnnwwnw","H":"wnnnnwwnn","I":"nnwnnwwnn","J":"nnnnwwwnn","K":"wnnnnnnww","L":"nnwnnnnww","M":"wnwnnnnwn","N":"nnnnwnnww","O":"wnnnwnnwn","P":"nnwnwnnwn","Q":"nnnnnnwww","R":"wnnnnnwwn","S":"nnwnnnwwn","T":"nnnnwnwwn","U":"wwnnnnnnw","V":"nwwnnnnnw","W":"wwwnnnnnn","X":"nwnnwnnnw","Y":"wwnnwnnnn","Z":"nwwnwnnnn","-":"nwnnnnwnw",".":"wwnnnnwnn"," ":"nwwnnnwnn","$":"nwnwnwnnn","/":"nwnwnnnwn","+":"nwnnnwnwn","%":"nnnwnwnwn","*":"nwnnwnwnn"};
    const code="*"+(vals.code||"HELLO").toUpperCase()+"*";
    for(const ch of code)if(!patterns[ch])throw new Error(`Character "${ch}" is not in Code 39`);
    const unit=3;const width=[...code].reduce((s,ch)=>s+patterns[ch].split("").reduce((a,p)=>a+(p==="w"?3:1),0)+1,0)*unit+40;
    const c=document.createElement("canvas");c.width=width;c.height=160;const x=c.getContext("2d");
    x.fillStyle="#fff";x.fillRect(0,0,width,160);x.fillStyle="#000";let px=20;
    for(const ch of code){
      let bar=true;for(const p of patterns[ch]){const w=(p==="w"?3:1)*unit;if(bar)x.fillRect(px,10,w,110);px+=w;bar=!bar}
      px+=unit;
    }
    x.font="20px monospace";x.textAlign="center";x.fillText(code.slice(1,-1),width/2,148);
    dl(await canvasBlob(c),"barcode.png");setOut("Code 39 barcode downloaded.");return;
  }
  if(op==="currency-converter"){
    const r=await fetch(`https://api.frankfurter.app/latest?amount=${N("amount",100)}&from=${vals.from||"GBP"}&to=${vals.to||"USD"}`);
    const j=await r.json();const converted=j.rates[vals.to||"USD"];
    setOut(`${fmt(N("amount",100))} ${vals.from||"GBP"} = ${fmt(converted)} ${vals.to||"USD"}\nECB reference rate, ${j.date}`);return;
  }
  if(op==="time-zone-converter"){
    if(!vals.time)throw new Error("Pick a date and time");
    const d=new Date(vals.time);
    setOut(`Your time: ${d.toLocaleString()}\n${vals.zone||"Europe/London"}: ${d.toLocaleString("en-GB",{timeZone:vals.zone||"Europe/London"})}`);return;
  }
  if(op==="random-name-generator"){
    const first=["Alex","Sam","Jordan","Taylor","Casey","Robin","Jamie","Morgan","Riley","Avery","Charlie","Finley","Harper","Rowan","Ellis","Noor","Priya","Mateo","Yuki","Freya"];
    const last=["Smith","Khan","Patel","Brown","Garcia","Kim","Novak","Haddad","O'Brien","Larsen","Costa","Weber","Ali","Fischer","Rossi","Dubois","Silva","Ahmed","Lindqvist","Moreau"];
    setOut(Array.from({length:Math.min(100,N("count",10))},()=>first[Math.floor(Math.random()*first.length)]+" "+last[Math.floor(Math.random()*last.length)]).join("\n"));return;
  }
  if(op==="dice-roller"){
    const rolls=Array.from({length:Math.min(100,N("dice",2))},()=>1+Math.floor(Math.random()*N("sides",6)));
    setOut(`Rolled: ${rolls.join(", ")}\nTotal: ${rolls.reduce((a,b)=>a+b,0)}`);return;
  }
  if(op==="ip-address-lookup"){
    const r=await fetch("https://api.ipify.org?format=json");const j=await r.json();
    setOut(`Your public IP address: ${j.ip}`);return;
  }
  if(op==="zip-extractor"){
    const f=needFile();const z=await readZip(await f.arrayBuffer());
    setOut("Files in archive:\n"+z.names.join("\n")+"\n\nDownloading each file…");
    for(const name of z.names){if(name.endsWith("/"))continue;const data=await z.extract(name);dl(new Blob([data]),name.split("/").pop())}
    return;
  }
  if(op==="zip-creator"){
    if(!files.length)throw new Error("Choose files to zip");
    const entries=[];for(const f of files)entries.push({name:f.name,data:new Uint8Array(await f.arrayBuffer())});
    dl(new Blob([makeZip(entries)],{type:"application/zip"}),"archive.zip");
    setOut(`Zipped ${files.length} file(s) (stored, no compression — size similar to originals).`);return;
  }
 }

 /* ---------- special interactive tools ---------- */
 const sigPad=<canvas ref={sigRef} className="sigpad" width={560} height={180}
   onPointerDown={e=>{const c=sigRef.current,x=c.getContext("2d");const r=c.getBoundingClientRect();
     x.lineWidth=2.5;x.lineCap="round";x.strokeStyle="#111";
     x.beginPath();x.moveTo((e.clientX-r.left)*560/r.width,(e.clientY-r.top)*180/r.height);
     c.setPointerCapture(e.pointerId);sigDrawn.current=true;c.dataset.drawing="1"}}
   onPointerMove={e=>{const c=sigRef.current;if(!c.dataset.drawing)return;const x=c.getContext("2d");const r=c.getBoundingClientRect();
     x.lineTo((e.clientX-r.left)*560/r.width,(e.clientY-r.top)*180/r.height);x.stroke()}}
   onPointerUp={e=>{sigRef.current.dataset.drawing=""}}/>;
 const clearSig=()=>{const c=sigRef.current;c.getContext("2d").clearRect(0,0,560,180);sigDrawn.current=false};

 if(op==="signature-generator")return <div className="tool">{sigPad}
   <div className="row"><button className="btn" onClick={run(async()=>{if(!sigDrawn.current)throw new Error("Draw your signature first");dl(await canvasBlob(sigRef.current),"signature.png");setOut("Signature PNG downloaded (transparent background).")})}>Download PNG</button>
   <button className="btn ghost" onClick={clearSig}>Clear</button></div>
   {err&&<p className="err">{err}</p>}<Out v={out}/></div>;

 if(op==="typing-test"){
   const passage="The quick brown fox jumps over the lazy dog while the sun rises over the quiet town and people start their day with coffee and plans.";
   const done=typed.length>=passage.length;
   const correct=[...typed].filter((c,i)=>c===passage[i]).length;
   const mins=typingStart?(Date.now()-typingStart)/60000:0;
   return <div className="tool"><p className="note">{passage}</p>
     <textarea rows={4} value={typed} placeholder="Start typing here — timer starts on first key"
       onChange={e=>{if(!typingStart)setTypingStart(Date.now());setTyped(e.target.value.slice(0,passage.length))}}/>
     {typed&&<Out v={`Accuracy: ${Math.round(correct/typed.length*100)}%\nSpeed: ${mins>0?Math.round((correct/5)/mins):0} WPM${done?"\nFinished!":""}`}/>}
     <button className="btn ghost" onClick={()=>{setTyped("");setTypingStart(null)}}>Restart</button></div>;
 }
 if(op==="stopwatch"||op==="countdown-timer"||op==="pomodoro-timer"){
   const target=op==="countdown-timer"?N("minutes",5)*60:op==="pomodoro-timer"?N("work",25)*60:null;
   const remaining=target!=null?Math.max(0,target-elapsed):null;
   return <div className="tool">
     <Fields defs={FIELD_DEFS[op]||[]} vals={vals} set={setVals}/>
     <p style={{fontSize:44,fontWeight:700,margin:0,fontVariantNumeric:"tabular-nums"}}>{fmtTime(remaining!=null?remaining:elapsed)}</p>
     {remaining===0&&<p className="note">Time up{op==="pomodoro-timer"?" — take your break":""}.</p>}
     <div className="row">
       <button className="btn" onClick={()=>setRunning(!running)}>{running?"Pause":"Start"}</button>
       <button className="btn ghost" onClick={()=>{setRunning(false);setElapsed(0)}}>Reset</button>
     </div></div>;
 }
 if(op==="screen-recorder"||op==="voice-recorder"){
   const startRec=async()=>{
     const stream=op==="screen-recorder"
       ?await navigator.mediaDevices.getDisplayMedia({video:true,audio:true})
       :await navigator.mediaDevices.getUserMedia({audio:true});
     const rec=new MediaRecorder(stream);const chunks=[];
     rec.ondataavailable=e=>e.data.size&&chunks.push(e.data);
     rec.onstop=()=>{stream.getTracks().forEach(t=>t.stop());
       const type=op==="screen-recorder"?"video/webm":"audio/webm";
       dl(new Blob(chunks,{type}),op==="screen-recorder"?"screen-recording.webm":"voice-recording.webm");
       setOut("Recording downloaded.");setRecording(false)};
     recRef.current=rec;rec.start();setRecording(true);setOut("Recording…");
   };
   return <div className="tool"><p className="note">{NOTES[op]}</p>
     {!recording?<button className="btn" onClick={run(startRec)}>Start recording</button>
     :<button className="btn" onClick={()=>recRef.current&&recRef.current.stop()}>Stop and download</button>}
     {err&&<p className="err">{err}</p>}<Out v={out}/></div>;
 }
 if(op==="speech-to-text"){
   const listen=()=>{
     const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
     if(!SR)throw new Error("Speech recognition is not supported in this browser — try Chrome");
     const rec=new SR();rec.lang="en-GB";rec.interimResults=true;rec.continuous=true;
     rec.onresult=e=>{let s="";for(const r of e.results)s+=r[0].transcript;setTxt(s)};
     rec.onerror=e=>setErr("Recognition error: "+e.error);
     recRef.current=rec;rec.start();setRecording(true);
   };
   return <div className="tool"><p className="note">{NOTES[op]}</p>
     <textarea rows={6} value={txt} onChange={e=>setTxt(e.target.value)} placeholder="Your speech will appear here"/>
     <div className="row">
       {!recording?<button className="btn" onClick={run(async()=>listen())}>Start listening</button>
       :<button className="btn" onClick={()=>{recRef.current&&recRef.current.stop();setRecording(false)}}>Stop</button>}
     </div>{err&&<p className="err">{err}</p>}</div>;
 }

 /* ---------- standard dispatch ---------- */
 const isPdf=["pdf-to-word","word-to-pdf","pdf-to-excel","excel-to-pdf","pdf-to-powerpoint","powerpoint-to-pdf","sign-pdf","unlock-pdf","redact-pdf","compare-pdf","organize-pdf-pages","crop-pdf","pdf-to-jpg","jpg-to-pdf","ocr-pdf","fill-pdf-form"].includes(op);
 const isImage=["heic-to-jpg","svg-to-png","image-to-svg","remove-white-background","background-changer","image-upscaler","compress-image-to-kb","passport-photo","meme-generator","logo-maker","photo-editor","watermark-image","blur-face","image-to-text"].includes(op);
 const isMedia=["mp4-to-mp3","audio-converter","audio-trimmer","video-compressor","video-converter","mov-to-mp4","video-to-gif","gif-maker"].includes(op);
 const handler=isPdf||op==="image-to-text"?pdfOffice:isImage?imageOps:isMedia?mediaOps:textOps;
 const accept=FILE_ACCEPT[op];
 const btnLabel=op==="text-to-speech"?"Speak":op==="zip-extractor"?"Extract":accept!=null&&accept!==""?"Run tool":"Run";
 const mainAction=op==="text-to-speech"?async()=>{
   const u=new SpeechSynthesisUtterance(txt);u.rate=N("rate",1);u.pitch=N("pitch",1);
   speechSynthesis.cancel();speechSynthesis.speak(u);setOut("Speaking…");
 }:handler;

 return <div className="tool">
   {accept!=null&&accept!==""&&<label className="drop"><span>{files.length?files.map(f=>f.name).join(", "):"Choose file"+(MULTI.has(op)?"s":"")+" — processed on your device, never uploaded"}</span>
     <input type="file" accept={accept} multiple={MULTI.has(op)} onChange={e=>setFiles([...e.target.files])}/></label>}
   {op==="zip-creator"&&<label className="drop"><span>{files.length?files.map(f=>f.name).join(", "):"Choose files to zip"}</span>
     <input type="file" multiple onChange={e=>setFiles([...e.target.files])}/></label>}
   {op==="sign-pdf"&&<>{sigPad}<button className="btn ghost" onClick={clearSig}>Clear signature</button></>}
   {(TEXT_OPS.has(op)||TEXT2_OPS.has(op))&&<textarea rows={7} value={txt} onChange={e=>setTxt(e.target.value)}
     placeholder={op==="invoice-generator"?"Items, one per line: description | qty | price":op==="resume-builder"?"Experience, education, skills — one bullet per line":op==="fill-pdf-form"?"field name = value (one per line), or leave blank to list fields":"Type or paste here"}/>}
   {TEXT2_OPS.has(op)&&<textarea rows={7} value={txt2} onChange={e=>setTxt2(e.target.value)} placeholder="Second text to compare"/>}
   <Fields defs={(FIELD_DEFS[op]||[]).filter(d=>d[0]!=="fields"&&d[0]!=="items")} vals={vals} set={setVals}/>
   <button className="btn" disabled={busy} onClick={run(mainAction)}>{busy?"Working…":btnLabel}</button>
   {err&&<p className="err">{err}</p>}<Out v={out}/>
   {NOTES[op]&&<p className="note">{NOTES[op]}</p>}
 </div>;
}
