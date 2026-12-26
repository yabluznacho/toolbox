"use client";
import {useEffect,useRef,useState} from "react";

const dl=(blob,name)=>{const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
const hexRgb=h=>{h=(h||"#111111").replace("#","");return[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255)};

export default function PdfEditor(){
 const[err,setErr]=useState("");const[msg,setMsg]=useState("");const[busy,setBusy]=useState(false);
 const[fileName,setFileName]=useState("");const[pageNum,setPageNum]=useState(1);const[numPages,setNumPages]=useState(0);
 const[mode,setMode]=useState("text");const[color,setColor]=useState("#111111");const[size,setSize]=useState(16);
 const[text,setText]=useState("");const[pending,setPending]=useState(null);const[imgData,setImgData]=useState(null);
 const[imgW,setImgW]=useState(160);const[anns,setAnns]=useState([]);
 const bytesRef=useRef(null);const pdfRef=useRef(null);const baseRef=useRef();const overRef=useRef();const sigRef=useRef();
 const viewRef=useRef({scale:1,w:0,h:0});const dragRef=useRef(null);const sigDraw=useRef(false);

 async function renderPage(n){
  const pdf=pdfRef.current;if(!pdf)return;
  const page=await pdf.getPage(n);
  const vp0=page.getViewport({scale:1});
  const scale=Math.min(1.6,760/vp0.width);
  const vp=page.getViewport({scale});
  viewRef.current={scale,w:vp0.width,h:vp0.height};
  for(const c of[baseRef.current,overRef.current]){c.width=Math.round(vp.width);c.height=Math.round(vp.height)}
  await page.render({canvasContext:baseRef.current.getContext("2d"),viewport:vp}).promise;
  drawOverlay(anns,n);
 }
 function drawOverlay(list=anns,page=pageNum){
  const c=overRef.current;if(!c||!c.width)return;const x=c.getContext("2d");const s=viewRef.current.scale;
  x.clearRect(0,0,c.width,c.height);
  for(const a of list.filter(a=>a.page===page)){
   if(a.kind==="text"){x.fillStyle=a.color;x.font=`${a.size*s}px Helvetica, Arial, sans-serif`;x.textBaseline="top";x.fillText(a.text,a.x*s,a.y*s)}
   else if(a.kind==="stroke"){x.strokeStyle=a.color;x.lineWidth=a.width*s;x.lineCap="round";x.lineJoin="round";x.globalAlpha=a.opacity??1;x.beginPath();a.points.forEach((p,i)=>i?x.lineTo(p[0]*s,p[1]*s):x.moveTo(p[0]*s,p[1]*s));x.stroke();x.globalAlpha=1}
   else if(a.kind==="rect"){x.fillStyle=a.color;x.globalAlpha=a.opacity??1;x.fillRect(a.x*s,a.y*s,a.w*s,a.h*s);x.globalAlpha=1}
   else if(a.kind==="image"&&a.img){x.drawImage(a.img,a.x*s,a.y*s,a.w*s,a.h*s)}
  }
  if(pending&&pending.page===page){x.strokeStyle="#0f6b4f";x.setLineDash([5,4]);x.strokeRect(pending.x*s-2,pending.y*s-2,Math.max(60,text.length*size*.55)*s,(size+6)*s);x.setLineDash([])}
 }
 useEffect(()=>{drawOverlay()},[anns,pending,text,size,color]);

 async function onFile(e){
  const f=e.target.files[0];if(!f)return;setErr("");setMsg("");setBusy(true);
  try{
   const bytes=await f.arrayBuffer();bytesRef.current=bytes;setFileName(f.name);setAnns([]);setPending(null);
   const pdfjs=await import("pdfjs-dist");
   pdfjs.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
   const pdf=await pdfjs.getDocument({data:bytes.slice(0)}).promise;
   pdfRef.current=pdf;setNumPages(pdf.numPages);setPageNum(1);
   // render after state settles so canvases exist
   setTimeout(()=>renderPage(1),50);
   setMsg(`${f.name} — ${pdf.numPages} page(s). Pick a tool, then click or drag on the page.`);
  }catch(ex){setErr(ex.message||String(ex))}setBusy(false);
 }
 const pos=e=>{const r=overRef.current.getBoundingClientRect();const s=viewRef.current.scale;
  return[ (e.clientX-r.left)/r.width*overRef.current.width/s, (e.clientY-r.top)/r.height*overRef.current.height/s ]};

 function down(e){
  if(!pdfRef.current)return;e.preventDefault();const[x,y]=pos(e);
  if(mode==="text"){setPending({x,y,page:pageNum});return}
  if(mode==="image"||mode==="signature"){
   if(!imgData){setErr(mode==="signature"?"Draw your signature below, tap “Use signature”, then click the page.":"Choose an image first, then click the page to place it.");return}
   const w=+imgW||160,h=w*imgData.h/imgData.w;
   setAnns(a=>[...a,{kind:"image",page:pageNum,x,y,w,h,dataUrl:imgData.dataUrl,img:imgData.img}]);setErr("");return;
  }
  dragRef.current={start:[x,y],points:[[x,y]]};
 }
 function move(e){
  const d=dragRef.current;if(!d)return;const[x,y]=pos(e);
  if(mode==="draw"||mode==="highlight-stroke"){d.points.push([x,y]);
   const c=overRef.current,ctx=c.getContext("2d"),s=viewRef.current.scale;
   ctx.strokeStyle=mode==="highlight-stroke"?"#facc15":color;ctx.globalAlpha=mode==="highlight-stroke"?.45:1;
   ctx.lineWidth=(mode==="highlight-stroke"?14:Math.max(1,size/6))*s;ctx.lineCap="round";
   const p=d.points[d.points.length-2];ctx.beginPath();ctx.moveTo(p[0]*s,p[1]*s);ctx.lineTo(x*s,y*s);ctx.stroke();ctx.globalAlpha=1;
  }else{ // rect preview
   drawOverlay();const c=overRef.current,ctx=c.getContext("2d"),s=viewRef.current.scale;
   ctx.fillStyle=mode==="whiteout"?"#ffffff":"#facc15";ctx.globalAlpha=mode==="whiteout"?.9:.4;
   ctx.fillRect(d.start[0]*s,d.start[1]*s,(x-d.start[0])*s,(y-d.start[1])*s);ctx.globalAlpha=1;
   ctx.strokeStyle="#0f6b4f";ctx.strokeRect(d.start[0]*s,d.start[1]*s,(x-d.start[0])*s,(y-d.start[1])*s);
  }
 }
 function up(e){
  const d=dragRef.current;if(!d)return;dragRef.current=null;const[x,y]=pos(e);
  if(mode==="draw"||mode==="highlight-stroke"){
   if(d.points.length>1)setAnns(a=>[...a,{kind:"stroke",page:pageNum,points:d.points,
     color:mode==="highlight-stroke"?"#facc15":color,width:mode==="highlight-stroke"?14:Math.max(1,size/6),
     opacity:mode==="highlight-stroke"?.45:1}]);
  }else{
   const rx=Math.min(d.start[0],x),ry=Math.min(d.start[1],y),w=Math.abs(x-d.start[0]),h=Math.abs(y-d.start[1]);
   if(w>3&&h>3)setAnns(a=>[...a,{kind:"rect",page:pageNum,x:rx,y:ry,w,h,
     color:mode==="whiteout"?"#ffffff":"#facc15",opacity:mode==="whiteout"?1:.4}]);
   else drawOverlay();
  }
 }
 function addText(){
  if(!pending){setErr("Click on the page first to choose where the text goes.");return}
  if(!text.trim()){setErr("Type the text first.");return}
  setAnns(a=>[...a,{kind:"text",page:pending.page,x:pending.x,y:pending.y,text,size:+size||16,color}]);
  setText("");setPending(null);setErr("");
 }
 async function onImage(e){
  const f=e.target.files[0];if(!f)return;
  const dataUrl=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(f)});
  const img=new Image();await new Promise(r=>{img.onload=r;img.src=dataUrl});
  setImgData({dataUrl,img,w:img.naturalWidth,h:img.naturalHeight});setMode("image");setErr("");
  setMsg("Image ready — click on the page to place it.");
 }
 function sigPos(e){const c=sigRef.current,r=c.getBoundingClientRect();
  return[(e.clientX-r.left)/r.width*c.width,(e.clientY-r.top)/r.height*c.height]}
 function useSignature(){
  const c=sigRef.current;const dataUrl=c.toDataURL("image/png");
  const img=new Image();img.onload=()=>{setImgData({dataUrl,img,w:c.width,h:c.height});setMode("signature");
   setMsg("Signature ready — click on the page to place it.")};img.src=dataUrl;
 }
 async function save(){
  if(!bytesRef.current){setErr("Choose a PDF first.");return}
  if(!anns.length){setErr("Add at least one edit first.");return}
  setBusy(true);setErr("");
  try{
   const{PDFDocument,StandardFonts,rgb}=await import("pdf-lib");
   const doc=await PDFDocument.load(bytesRef.current.slice(0));
   const font=await doc.embedFont(StandardFonts.Helvetica);
   const imgCache={};
   for(const a of anns){
    const page=doc.getPages()[a.page-1];if(!page)continue;const H=page.getHeight();
    const[r,g,b]=hexRgb(a.color);
    if(a.kind==="text")page.drawText(a.text,{x:a.x,y:H-a.y-a.size,size:a.size,font,color:rgb(r,g,b)});
    else if(a.kind==="stroke")for(let i=1;i<a.points.length;i++)
      page.drawLine({start:{x:a.points[i-1][0],y:H-a.points[i-1][1]},end:{x:a.points[i][0],y:H-a.points[i][1]},
        thickness:a.width,color:rgb(r,g,b),opacity:a.opacity??1,lineCap:1});
    else if(a.kind==="rect")page.drawRectangle({x:a.x,y:H-a.y-a.h,width:a.w,height:a.h,color:rgb(r,g,b),opacity:a.opacity??1});
    else if(a.kind==="image"){
      if(!imgCache[a.dataUrl]){const raw=Uint8Array.from(atob(a.dataUrl.split(",")[1]),c=>c.charCodeAt(0));
        imgCache[a.dataUrl]=a.dataUrl.startsWith("data:image/png")?await doc.embedPng(raw):await doc.embedJpg(raw)}
      page.drawImage(imgCache[a.dataUrl],{x:a.x,y:H-a.y-a.h,width:a.w,height:a.h});
    }
   }
   const saved=await doc.save();
   dl(new Blob([saved],{type:"application/pdf"}),(fileName.replace(/\.pdf$/i,"")||"document")+"-edited.pdf");
   setMsg(`Done — ${anns.length} edit(s) saved into the PDF. Download started.`);
  }catch(ex){setErr(ex.message||String(ex))}setBusy(false);
 }
 const go=n=>{const p=Math.min(numPages,Math.max(1,n));setPageNum(p);setPending(null);setTimeout(()=>renderPage(p),30)};
 const MODES=[["text","Add text"],["draw","Draw"],["highlight","Highlight box"],["highlight-stroke","Highlight pen"],["whiteout","White-out"],["image","Add image"],["signature","Signature"]];

 return <div className="tool pdfedit">
  <label className="drop"><span>{fileName||"Choose a PDF — edited on your device, never uploaded"}</span>
   <input type="file" accept=".pdf,application/pdf" onChange={onFile}/></label>
  {numPages>0&&<>
   <div className="row" role="tablist" aria-label="Edit tool">
    {MODES.map(([m,label])=><button key={m} className={"tab"+(mode===m?" on":"")} onClick={()=>setMode(m)}>{label}</button>)}
   </div>
   <div className="row">
    <label className="field" style={{flex:"none"}}><span>Colour</span>
     <input type="color" value={color} onChange={e=>setColor(e.target.value)} style={{width:52,height:40,padding:2}}/></label>
    <label className="field" style={{flex:1}}><span>Text / pen size: {size}</span>
     <input type="range" min="8" max="48" value={size} onChange={e=>setSize(+e.target.value)}/></label>
    <label className="field" style={{flex:1}}><span>Image / signature width (pt): {imgW}</span>
     <input type="range" min="40" max="400" value={imgW} onChange={e=>setImgW(+e.target.value)}/></label>
   </div>
   {mode==="text"&&<div className="row">
     <input style={{flex:1}} placeholder="Click the page, type here, then Add text" value={text}
       onChange={e=>setText(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addText()}/>
     <button className="btn" onClick={addText}>Add text</button></div>}
   {mode==="image"&&<label className="drop"><span>Choose a PNG or JPG image, then click the page to place it</span>
     <input type="file" accept="image/png,image/jpeg" onChange={onImage}/></label>}
   {mode==="signature"&&<div>
     <p className="note">Draw your signature, tap Use signature, then click the page to place it.</p>
     <canvas ref={sigRef} width={560} height={180} className="sigpad"
       onPointerDown={e=>{sigDraw.current=true;const c=sigRef.current,x=c.getContext("2d");const[p,q]=sigPos(e);x.strokeStyle="#111";x.lineWidth=3;x.lineCap="round";x.beginPath();x.moveTo(p,q)}}
       onPointerMove={e=>{if(!sigDraw.current)return;const x=sigRef.current.getContext("2d");const[p,q]=sigPos(e);x.lineTo(p,q);x.stroke()}}
       onPointerUp={()=>sigDraw.current=false} onPointerLeave={()=>sigDraw.current=false}/>
     <div className="row">
      <button className="btn ghost" onClick={useSignature}>Use signature</button>
      <button className="btn ghost" onClick={()=>sigRef.current.getContext("2d").clearRect(0,0,560,180)}>Clear pad</button>
      <label className="btn ghost" style={{cursor:"pointer"}}>Or upload signature image
       <input type="file" accept="image/png,image/jpeg" style={{display:"none"}} onChange={onImage}/></label>
     </div></div>}
   <div className="row">
    <button className="btn ghost" disabled={pageNum<=1} onClick={()=>go(pageNum-1)}>← Prev</button>
    <span className="note">Page {pageNum} of {numPages} · {anns.length} edit(s)</span>
    <button className="btn ghost" disabled={pageNum>=numPages} onClick={()=>go(pageNum+1)}>Next →</button>
    <button className="btn ghost" disabled={!anns.length} onClick={()=>setAnns(a=>a.slice(0,-1))}>Undo</button>
    <button className="btn ghost" disabled={!anns.length} onClick={()=>setAnns(a=>a.filter(x=>x.page!==pageNum))}>Clear page</button>
   </div>
   <div className="pdfstage">
    <canvas ref={baseRef} className="pdfbase"/>
    <canvas ref={overRef} className="pdfover" onPointerDown={down} onPointerMove={move}
      onPointerUp={up} onPointerLeave={up}/>
   </div>
   <p className="note">White-out covers content visually in the saved file — it does not remove the underlying text, so don't rely on it for secure redaction.</p>
   <button className="btn" disabled={busy} onClick={save}>{busy?"Working…":"Download edited PDF"}</button>
  </>}
  {err&&<p className="err">{err}</p>}{msg&&<p className="note">{msg}</p>}
 </div>;
}
