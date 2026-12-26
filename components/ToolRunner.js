"use client";
import {useState,useRef} from "react";
import PdfEditor from "./PdfEditor";
import ExtraTools from "./ExtraTools";
const dl=(blob,name)=>{const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
const fmt=n=>{if(!isFinite(n))return"—";const a=Math.abs(n);return a!==0&&(a<0.0001||a>=1e12)?n.toExponential(6):String(Math.round(n*1e8)/1e8)};
function Out({v}){const[cp,setCp]=useState("");if(v==null||v==="")return null;return <div className="out"><pre>{String(v)}</pre><button className="btn ghost" onClick={()=>{navigator.clipboard.writeText(String(v));setCp("Copied")}}>{cp||"Copy"}</button></div>}
function Fields({defs,vals,set}){return <div className="grid2">{defs.map(([k,label,type="number",ph=""])=> <label key={k} className="field"><span>{label}</span><input type={type} placeholder={ph} value={vals[k]??""} onChange={e=>set({...vals,[k]:e.target.value})}/></label>)}</div>}

export default function ToolRunner({tool}){
 const[txt,setTxt]=useState("");const[txt2,setTxt2]=useState("");const[out,setOut]=useState("");const[err,setErr]=useState("");
 const[vals,setVals]=useState({});const[files,setFiles]=useState([]);const[busy,setBusy]=useState(false);const canvasRef=useRef();
 const cfg=tool.config||{};const run=fn=>async()=>{setErr("");setBusy(true);try{await fn()}catch(e){setErr(e.message||String(e))}setBusy(false)};
 const N=k=>parseFloat(vals[k])||0;

 /* ---------- text ---------- */
 const textOps={
  count:t=>{const w=t.trim()?t.trim().split(/\s+/).length:0;return `Words: ${w}\nCharacters: ${t.length}\nCharacters (no spaces): ${t.replace(/\s/g,"").length}\nSentences: ${(t.match(/[.!?]+/g)||[]).length}\nParagraphs: ${t.trim()?t.trim().split(/\n\s*\n/).length:0}\nLines: ${t?t.split("\n").length:0}\nReading time: ${Math.max(1,Math.round(w/200))} min silent, ${Math.max(1,Math.round(w/130))} min aloud`},
  case:t=>`UPPER: ${t.toUpperCase()}\nlower: ${t.toLowerCase()}\nTitle: ${title(t)}\nSentence: ${sentence(t)}\nAlternating: ${[...t].map((c,i)=>i%2?c.toUpperCase():c.toLowerCase()).join("")}`,
  title:t=>title(t), sentence:t=>sentence(t),
  dedupe:t=>[...new Set(t.split("\n"))].join("\n"),
  sort:t=>t.split("\n").sort((a,b)=>a.localeCompare(b)).join("\n"),
  reverse:t=>[...t].reverse().join(""),
  spaces:t=>t.replace(/[ \t]+/g," ").replace(/\n{3,}/g,"\n\n").trim(),
  replace:t=>t.split(vals.find||"").join(vals.repl||""),
  emails:t=>[...new Set(t.match(/[\w.+-]+@[\w-]+\.[\w.]+/g)||[])].join("\n")||"None found",
  urls:t=>[...new Set(t.match(/https?:\/\/[^\s"'<>]+/g)||[])].join("\n")||"None found",
  striphtml:t=>{const d=document.createElement("div");d.innerHTML=t;return d.textContent},
  md2html:t=>t.replace(/^### (.*)$/gm,"<h3>$1</h3>").replace(/^## (.*)$/gm,"<h2>$1</h2>").replace(/^# (.*)$/gm,"<h1>$1</h1>").replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/\*(.+?)\*/g,"<em>$1</em>").replace(/\[([^\]]+)\]\(([^)]+)\)/g,'<a href="$2">$1</a>').split(/\n\n+/).map(p=>p.startsWith("<h")?p:`<p>${p}</p>`).join("\n"),
  lorem:()=>{const s="Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.";return Array.from({length:Math.min(20,N("n")||3)},()=>s).join("\n\n")},
  diff:()=>{const a=txt.split("\n"),b=txt2.split("\n"),s=new Set(b);return a.map(l=>s.has(l)?"  "+l:"- "+l).concat(b.filter(l=>!new Set(a).has(l)).map(l=>"+ "+l)).join("\n")},
  repeat:t=>Array.from({length:Math.min(10000,N("n")||10)},()=>t).join(vals.sep==="space"?" ":"\n"),
  slug:t=>t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),
  joinlines:t=>t.replace(/([^\n])\n(?!\n)/g,"$1 "),
 };
 function title(t){return t.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase())}
 function sentence(t){return t.toLowerCase().replace(/(^\s*\w|[.!?]\s*\w)/g,c=>c.toUpperCase())}

 /* ---------- dev ---------- */
 const devOps={
  json:t=>JSON.stringify(JSON.parse(t),null,2), jsonmin:t=>JSON.stringify(JSON.parse(t)),
  csv2json:t=>{const[ h,...rows]=t.trim().split("\n");const keys=h.split(",").map(s=>s.trim());return JSON.stringify(rows.map(r=>Object.fromEntries(r.split(",").map((v,i)=>[keys[i],v.trim()]))),null,2)},
  json2csv:t=>{const a=JSON.parse(t);const k=Object.keys(a[0]);return k.join(",")+"\n"+a.map(o=>k.map(x=>JSON.stringify(o[x]??"")).join(",")).join("\n")},
  b64e:t=>btoa(String.fromCharCode(...new TextEncoder().encode(t))),
  b64d:t=>new TextDecoder().decode(Uint8Array.from(atob(t.trim()),c=>c.charCodeAt(0))),
  urle:t=>encodeURIComponent(t), urld:t=>decodeURIComponent(t),
  htmle:t=>t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),
  jwt:t=>{const p=t.trim().split(".");if(p.length<2)throw new Error("Not a JWT");const d=s=>JSON.stringify(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0)))),null,2);return "Header:\n"+d(p[0])+"\n\nPayload:\n"+d(p[1])+"\n\nSignature is not verified by this tool."},
  uuid:()=>Array.from({length:Math.min(100,N("n")||5)},()=>crypto.randomUUID()).join("\n"),
  password:()=>{const cs="abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!@#$%^&*";const r=new Uint32Array((N("n")||16)*5);crypto.getRandomValues(r);return Array.from({length:5},(_,j)=>Array.from({length:N("n")||16},(_,i)=>cs[r[j*(N("n")||16)+i]%cs.length]).join("")).join("\n")},
  pwstrength:t=>{let pool=0;if(/[a-z]/.test(t))pool+=26;if(/[A-Z]/.test(t))pool+=26;if(/\d/.test(t))pool+=10;if(/[^A-Za-z0-9]/.test(t))pool+=32;const bits=t.length*Math.log2(pool||1);return `Length: ${t.length}\nEntropy: ~${bits.toFixed(0)} bits\nStrength: ${bits<40?"Weak":bits<60?"Fair":bits<80?"Strong":"Very strong"}`},
  hash:async t=>{const alg=vals.alg||"SHA-256";const h=await crypto.subtle.digest(alg,new TextEncoder().encode(t));return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,"0")).join("")},
  regex:t=>{const re=new RegExp(vals.pattern||"",vals.flags||"g");const m=[...t.matchAll(re)];return m.length?m.map(x=>x[0]).join("\n"):"No matches"},
  timestamp:t=>{const v=t.trim();if(/^\d+$/.test(v)){const ms=v.length>11?+v:+v*1000;return new Date(ms).toString()+"\nISO: "+new Date(ms).toISOString()}const d=new Date(v);if(isNaN(d))throw new Error("Enter a Unix timestamp or a date");return "Seconds: "+Math.floor(d/1000)+"\nMilliseconds: "+d.getTime()},
  chmod:()=>{const v=(vals.owner||"rwx");const conv=s=>[...s].reduce((a,c,i)=>a+(c!=="-"?[4,2,1][i]:0),0);const o=conv(vals.owner||"rwx"),g=conv(vals.group||"r-x"),w=conv(vals.other||"r-x");return `chmod ${o}${g}${w} file\nSymbolic: ${vals.owner||"rwx"}${vals.group||"r-x"}${vals.other||"r-x"}`},
  cssmin:t=>t.replace(/\/\*[\s\S]*?\*\//g,"").replace(/\s+/g," ").replace(/\s*([{}:;,>])\s*/g,"$1").replace(/;}/g,"}").trim(),
  xml:t=>{let pad=0;return t.replace(/>\s*</g,">\n<").split("\n").map(l=>{if(l.startsWith("</"))pad--;const r="  ".repeat(Math.max(0,pad))+l;if(/^<[^!?/][^>]*[^/]>$/.test(l))pad++;return r}).join("\n")},
  cron:t=>{const p=t.trim().split(/\s+/);if(p.length!==5)throw new Error("Cron needs 5 fields: minute hour day month weekday");const f=(v,n)=>v==="*"?`every ${n}`:v.startsWith("*/")?`every ${v.slice(2)} ${n}s`:`${n} ${v}`;return `Runs at ${f(p[0],"minute")}, ${f(p[1],"hour")}, ${f(p[2],"day of month")}, ${f(p[3],"month")}, ${f(p[4],"day of week (0=Sunday)")}.`},
  ua:t=>{const s=t||navigator.userAgent;const br=/Edg/.test(s)?"Edge":/Chrome/.test(s)?"Chrome":/Firefox/.test(s)?"Firefox":/Safari/.test(s)?"Safari":"Unknown";const os=/Windows/.test(s)?"Windows":/Mac OS/.test(s)?"macOS":/Android/.test(s)?"Android":/iPhone|iPad/.test(s)?"iOS":/Linux/.test(s)?"Linux":"Unknown";return `Browser: ${br}\nOS: ${os}\nMobile: ${/Mobi|Android|iPhone/.test(s)?"Yes":"No"}\nRaw: ${s}`},
  binary:t=>/^[01\s]+$/.test(t.trim())?t.trim().split(/\s+/).map(b=>String.fromCharCode(parseInt(b,2))).join(""):[...t].map(c=>c.charCodeAt(0).toString(2).padStart(8,"0")).join(" "),
  roman:t=>{const v=t.trim().toUpperCase();if(/^\d+$/.test(v)){let n=+v;if(n<1||n>3999)throw new Error("1 to 3999");const T=[[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]];let r="";for(const[a,b]of T)while(n>=a){r+=b;n-=a}return r}const M={I:1,V:5,X:10,L:50,C:100,D:500,M:1000};let r=0;for(let i=0;i<v.length;i++)r+=M[v[i]]<(M[v[i+1]]||0)?-M[v[i]]:M[v[i]];return String(r)},
  base:t=>{const n=parseInt(t.trim(),10);if(isNaN(n))throw new Error("Enter a decimal number");return `Decimal: ${n}\nHex: ${n.toString(16).toUpperCase()}\nOctal: ${n.toString(8)}\nBinary: ${n.toString(2)}`},
 };

 /* ---------- calculators ---------- */
 const calcOps={
  percent:()=>`${fmt(N("p"))}% of ${fmt(N("a"))} = ${fmt(N("a")*N("p")/100)}\n${fmt(N("a"))} is ${fmt(N("a")/N("b")*100)}% of ${fmt(N("b"))}\nChange ${fmt(N("a"))} to ${fmt(N("b"))}: ${fmt((N("b")-N("a"))/N("a")*100)}%`,
  discount:()=>`Sale price: ${fmt(N("price")*(1-N("off")/100))}\nYou save: ${fmt(N("price")*N("off")/100)}`,
  tip:()=>{const tip=N("bill")*N("pct")/100;return `Tip: ${fmt(tip)}\nTotal: ${fmt(N("bill")+tip)}\nPer person (${N("people")||1}): ${fmt((N("bill")+tip)/(N("people")||1))}`},
  bmi:()=>{const m=N("cm")/100,b=N("kg")/(m*m);return `BMI: ${b.toFixed(1)}\nCategory: ${b<18.5?"Underweight":b<25?"Healthy":b<30?"Overweight":"Obese"}`},
  loan:()=>{const r=N("rate")/1200,n=N("years")*12,p=N("amount");const m=r?p*r/(1-Math.pow(1+r,-n)):p/n;return `Monthly payment: ${fmt(m)}\nTotal paid: ${fmt(m*n)}\nTotal interest: ${fmt(m*n-p)}`},
  compound:()=>{let bal=N("principal");const r=N("rate")/1200;for(let i=0;i<N("years")*12;i++)bal=bal*(1+r)+N("monthly");return `Final balance: ${fmt(bal)}\nYou put in: ${fmt(N("principal")+N("monthly")*N("years")*12)}\nInterest earned: ${fmt(bal-N("principal")-N("monthly")*N("years")*12)}`},
  simple:()=>`Interest: ${fmt(N("principal")*N("rate")/100*N("years"))}\nTotal: ${fmt(N("principal")*(1+N("rate")/100*N("years")))}`,
  age:()=>{const d=new Date(vals.dob),now=new Date();let y=now.getFullYear()-d.getFullYear(),m=now.getMonth()-d.getMonth(),dd=now.getDate()-d.getDate();if(dd<0){m--;dd+=30}if(m<0){y--;m+=12}return `${y} years, ${m} months, ${dd} days\nTotal days: ${Math.floor((now-d)/86400000)}`},
  datediff:()=>{const d=Math.abs(new Date(vals.b)-new Date(vals.a))/86400000;return `${fmt(d)} days\n${fmt(d/7)} weeks\n${fmt(d/30.44)} months (approx)`},
  vat:()=>`Ex VAT: ${fmt(N("amount"))} -> inc VAT (20%): ${fmt(N("amount")*1.2)}\nInc VAT: ${fmt(N("amount"))} -> ex VAT: ${fmt(N("amount")/1.2)} (VAT part ${fmt(N("amount")-N("amount")/1.2)})`,
  salary:()=>`Weekly (40h): ${fmt(N("hourly")*40)}\nMonthly: ${fmt(N("hourly")*40*52/12)}\nYearly: ${fmt(N("hourly")*40*52)}`,
  fuel:()=>{const litres=N("miles")/N("mpg")*4.54609;return `Fuel used: ${fmt(litres)} litres\nCost: ${fmt(litres*N("price"))}`},
  electric:()=>{const kwh=N("watts")/1000*N("hours");return `${fmt(kwh)} kWh per day\nCost per day: ${fmt(kwh*N("rate")/100)}\nCost per year: ${fmt(kwh*N("rate")/100*365)}`},
  fraction:()=>{const g=(a,b)=>b?g(b,a%b):a;const d=g(Math.abs(N("num")),Math.abs(N("den")));return `${N("num")}/${N("den")} = ${N("num")/d}/${N("den")/d} = ${fmt(N("num")/N("den"))}`},
  quadratic:()=>{const[a,b,c]=[N("a"),N("b"),N("c")],d=b*b-4*a*c;return d<0?"No real roots":`x = ${fmt((-b+Math.sqrt(d))/(2*a))} or ${fmt((-b-Math.sqrt(d))/(2*a))}`},
  average:()=>{const a=txt.split(/[\s,]+/).filter(Boolean).map(Number).sort((x,y)=>x-y);if(!a.length)throw new Error("Enter numbers");const mean=a.reduce((s,x)=>s+x,0)/a.length;const med=a.length%2?a[(a.length-1)/2]:(a[a.length/2-1]+a[a.length/2])/2;return `Count: ${a.length}\nMean: ${fmt(mean)}\nMedian: ${fmt(med)}\nMin: ${a[0]}  Max: ${a[a.length-1]}  Range: ${fmt(a[a.length-1]-a[0])}\nSum: ${fmt(a.reduce((s,x)=>s+x,0))}`},
  prime:()=>{const n=Math.floor(N("n"));if(n<2)return "Not prime";const f=[];for(let i=2;i*i<=n;i++)if(n%i===0)f.push(i);return f.length?`Not prime. Smallest factor: ${f[0]}`:"Prime"},
  factorial:()=>{let r=1n;for(let i=2n;i<=BigInt(Math.floor(N("n")));i++)r*=i;return String(r)},
  aspect:()=>{const[w,h,nw]=[N("w"),N("h"),N("nw")];const g=(a,b)=>b?g(b,a%b):a;return `Ratio: ${w/g(w,h)}:${h/g(w,h)}\nNew height at width ${nw}: ${fmt(h*nw/w)}`},
  random:()=>Array.from({length:Math.min(1000,N("count")||10)},()=>Math.floor(Math.random()*((N("max")||100)-(N("min")||1)+1))+(N("min")||1)).join(", "),
  grade:()=>{const p=N("score")/N("total")*100;return `${p.toFixed(1)}%\nGrade: ${p>=90?"A":p>=80?"B":p>=70?"C":p>=60?"D":p>=50?"E":"F"}`},
  pxrem:()=>`${fmt(N("px"))}px = ${fmt(N("px")/(N("base")||16))}rem (base ${N("base")||16}px)`,
  shoe:()=>{const uk=N("uk");return `UK ${uk} = US men ${fmt(uk+0.5)}, US women ${fmt(uk+2)}, EU ${fmt(uk+33.5)} (approx)`},
 };
 const calcFields={percent:[["a","Number A"],["b","Number B"],["p","Percent %"]],discount:[["price","Price"],["off","Discount %"]],tip:[["bill","Bill"],["pct","Tip %"],["people","People"]],bmi:[["kg","Weight (kg)"],["cm","Height (cm)"]],loan:[["amount","Amount"],["rate","Annual rate %"],["years","Years"]],compound:[["principal","Starting amount"],["monthly","Monthly deposit"],["rate","Annual rate %"],["years","Years"]],simple:[["principal","Principal"],["rate","Annual rate %"],["years","Years"]],age:[["dob","Date of birth","date"]],datediff:[["a","From","date"],["b","To","date"]],vat:[["amount","Amount"]],salary:[["hourly","Hourly wage"]],fuel:[["miles","Distance (miles)"],["mpg","MPG (UK)"],["price","Price per litre"]],electric:[["watts","Watts"],["hours","Hours per day"],["rate","Rate (pence per kWh)"]],fraction:[["num","Numerator"],["den","Denominator"]],quadratic:[["a","a"],["b","b"],["c","c"]],prime:[["n","Number"]],factorial:[["n","n"]],aspect:[["w","Width"],["h","Height"],["nw","New width"]],random:[["min","Min"],["max","Max"],["count","How many"]],grade:[["score","Score"],["total","Out of"]],pxrem:[["px","Pixels"],["base","Base font size"]],shoe:[["uk","UK size"]]};

 /* ---------- colour helpers ---------- */
 const hexRgb=h=>{h=h.replace("#","");if(h.length===3)h=[...h].map(c=>c+c).join("");return[0,2,4].map(i=>parseInt(h.slice(i,i+2),16))};
 const rgbHex=(r,g,b)=>"#"+[r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,"0")).join("");
 const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)};

 /* ---------- file tools ---------- */
 async function loadImg(file){const url=URL.createObjectURL(file);const img=new Image();await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src=url});return img}
 async function imageRun(){
  const f=files[0];if(!f)throw new Error("Choose an image first");const img=await loadImg(f);
  if(cfg.mode==="info"){setOut(`File: ${f.name}\nType: ${f.type}\nSize: ${(f.size/1024).toFixed(1)} KB\nDimensions: ${img.naturalWidth} x ${img.naturalHeight}px`);return}
  if(cfg.mode==="palette"){const c=document.createElement("canvas");c.width=c.height=50;const x=c.getContext("2d");x.drawImage(img,0,0,50,50);const d=x.getImageData(0,0,50,50).data;const map={};for(let i=0;i<d.length;i+=16){const k=rgbHex(d[i]&0xf0,d[i+1]&0xf0,d[i+2]&0xf0);map[k]=(map[k]||0)+1}setOut(Object.entries(map).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([k])=>k).join("\n"));return}
  let w=img.naturalWidth,h=img.naturalHeight;
  if(cfg.mode==="resize"){w=N("w")||w;h=vals.keep==="no"?(N("h")||h):Math.round(h*w/img.naturalWidth)}
  if(cfg.mode==="crop"){w=Math.min(w,N("w")||w);h=Math.min(h,N("h")||h)}
  if(cfg.mode==="favicon"){w=h=180}
  const rot=cfg.mode==="rotate"&&vals.action!=="flip";
  const c=document.createElement("canvas");c.width=rot?h:w;c.height=rot?w:h;const x=c.getContext("2d");
  if(cfg.format==="image/jpeg"){x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height)}
  if(cfg.filter)x.filter=cfg.filter; if(cfg.mode==="blur")x.filter=`blur(${N("amount")||5}px)`;
  if(rot){x.translate(c.width/2,c.height/2);x.rotate(Math.PI/2);x.drawImage(img,-w/2,-h/2,w,h)}
  else if(cfg.mode==="rotate"){x.translate(w,0);x.scale(-1,1);x.drawImage(img,0,0,w,h)}
  else if(cfg.mode==="crop"){x.drawImage(img,(img.naturalWidth-w)/2,(img.naturalHeight-h)/2,w,h,0,0,w,h)}
  else x.drawImage(img,0,0,w,h);
  if(cfg.mode==="caption"){x.filter="none";x.fillStyle="rgba(0,0,0,.65)";x.fillRect(0,h-70,w,70);x.fillStyle="#fff";x.font=`bold ${Math.max(20,w/18)}px sans-serif`;x.textAlign="center";x.fillText(txt||"Caption",w/2,h-25)}
  const format=cfg.format||(cfg.mode==="compress"?"image/jpeg":"image/png");
  const q=cfg.mode==="compress"?(N("quality")||80)/100:0.92;
  c.toBlob(b=>{dl(b,"output."+(cfg.ext||(format==="image/jpeg"?"jpg":"png")));setOut(`Done. ${c.width} x ${c.height}px, ${(b.size/1024).toFixed(1)} KB (was ${(f.size/1024).toFixed(1)} KB). Download started.`)},format,q);
 }
 async function pdfRun(){
  const {PDFDocument,StandardFonts,rgb,degrees}=await import("pdf-lib");
  if(cfg.mode==="text2pdf"){const doc=await PDFDocument.create();const font=await doc.embedFont(StandardFonts.Helvetica);let page=doc.addPage([595,842]);let y=800;for(const line of txt.split("\n")){for(let i=0;i<Math.max(1,line.length);i+=95){if(y<50){page=doc.addPage([595,842]);y=800}page.drawText(line.slice(i,i+95),{x:50,y,size:11,font});y-=16}}dl(new Blob([await doc.save()],{type:"application/pdf"}),"document.pdf");setOut("PDF created. Download started.");return}
  if(cfg.mode==="img2pdf"){if(!files.length)throw new Error("Choose images first");const doc=await PDFDocument.create();for(const f of files){const bytes=await f.arrayBuffer();const im=f.type.includes("png")?await doc.embedPng(bytes):await doc.embedJpg(bytes);const p=doc.addPage([im.width,im.height]);p.drawImage(im,{x:0,y:0,width:im.width,height:im.height})}dl(new Blob([await doc.save()],{type:"application/pdf"}),"images.pdf");setOut(`${files.length} image(s) converted. Download started.`);return}
  if(!files.length)throw new Error("Choose a PDF first");
  if(cfg.mode==="merge"){const doc=await PDFDocument.create();for(const f of files){const src=await PDFDocument.load(await f.arrayBuffer());(await doc.copyPages(src,src.getPageIndices())).forEach(p=>doc.addPage(p))}dl(new Blob([await doc.save()],{type:"application/pdf"}),"merged.pdf");setOut(`Merged ${files.length} PDFs into ${doc.getPageCount()} pages.`);return}
  const bytes=await files[0].arrayBuffer();
  if(cfg.mode==="pdf2img"||cfg.mode==="pdf2text"){
    const pdfjs=await import("pdfjs-dist");pdfjs.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
    const pdf=await pdfjs.getDocument({data:bytes}).promise;
    if(cfg.mode==="pdf2text"){let s="";for(let i=1;i<=pdf.numPages;i++){const pg=await pdf.getPage(i);const tc=await pg.getTextContent();s+=tc.items.map(it=>it.str).join(" ")+"\n\n"}setOut(s.trim()||"No text layer found (scanned PDF?)");return}
    const pg=await pdf.getPage(Math.min(pdf.numPages,N("page")||1));const vp=pg.getViewport({scale:2});const c=document.createElement("canvas");c.width=vp.width;c.height=vp.height;await pg.render({canvasContext:c.getContext("2d"),viewport:vp}).promise;c.toBlob(b=>{dl(b,"page.png");setOut(`Page rendered at ${c.width} x ${c.height}px. Download started.`)},"image/png");return;
  }
  const doc=await PDFDocument.load(bytes);
  if(cfg.mode==="info"){setOut(`File: ${files[0].name}\nSize: ${(files[0].size/1024).toFixed(1)} KB\nPages: ${doc.getPageCount()}\nTitle: ${doc.getTitle()||"—"}\nAuthor: ${doc.getAuthor()||"—"}\nSubject: ${doc.getSubject()||"—"}\nCreator: ${doc.getCreator()||"—"}`);return}
  const parseRange=s=>{const out=[];for(const part of (s||"").split(",")){const[a,b]=part.split("-").map(x=>parseInt(x));if(a&&b)for(let i=a;i<=b;i++)out.push(i-1);else if(a)out.push(a-1)}return out.filter(i=>i>=0&&i<doc.getPageCount())};
  if(cfg.mode==="split"){const idx=parseRange(vals.pages||"1");if(!idx.length)throw new Error("Enter pages like 1-3,5");const nd=await PDFDocument.create();(await nd.copyPages(doc,idx)).forEach(p=>nd.addPage(p));dl(new Blob([await nd.save()],{type:"application/pdf"}),"extracted.pdf");setOut(`Extracted ${idx.length} page(s).`);return}
  if(cfg.mode==="delete"){parseRange(vals.pages).sort((a,b)=>b-a).forEach(i=>doc.removePage(i))}
  if(cfg.mode==="reverse"){const nd=await PDFDocument.create();(await nd.copyPages(doc,doc.getPageIndices().reverse())).forEach(p=>nd.addPage(p));dl(new Blob([await nd.save()],{type:"application/pdf"}),"reversed.pdf");setOut("Pages reversed.");return}
  if(cfg.mode==="rotate")doc.getPages().forEach(p=>p.setRotation(degrees((p.getRotation().angle+(N("angle")||90))%360)));
  if(cfg.mode==="numbers"){const font=await doc.embedFont(StandardFonts.Helvetica);doc.getPages().forEach((p,i)=>p.drawText(String(i+1),{x:p.getWidth()/2,y:24,size:11,font,color:rgb(.3,.3,.3)}))}
  if(cfg.mode==="watermark"){const font=await doc.embedFont(StandardFonts.HelveticaBold);doc.getPages().forEach(p=>p.drawText(txt||"DRAFT",{x:p.getWidth()/4,y:p.getHeight()/2,size:54,font,color:rgb(.75,.75,.75),rotate:degrees(35),opacity:.45}))}
  if(cfg.mode==="metadata"){if(vals.title)doc.setTitle(vals.title);if(vals.author)doc.setAuthor(vals.author);if(vals.subject)doc.setSubject(vals.subject)}
  const saved=await doc.save({useObjectStreams:true});
  dl(new Blob([saved],{type:"application/pdf"}),"output.pdf");
  setOut(`Done. ${(saved.length/1024).toFixed(1)} KB (was ${(files[0].size/1024).toFixed(1)} KB), ${doc.getPageCount()} pages. Download started.`);
 }

 /* ---------- render ---------- */
 const fileInput=(accept,multiple=false)=><label className="drop"><span>{files.length?files.map(f=>f.name).join(", "):"Choose file"+(multiple?"s":"")+" — processed on your device, never uploaded"}</span><input type="file" accept={accept} multiple={multiple} onChange={e=>setFiles([...e.target.files])}/></label>;
 const btn=(label,fn)=><button className="btn" disabled={busy} onClick={run(fn)}>{busy?"Working…":label}</button>;

 if(tool.type==="pdfeditor")return <PdfEditor/>;
 if(tool.type==="extra")return <ExtraTools tool={tool}/>;
 if(tool.type==="pdf")return <div className="tool">
   {cfg.mode==="text2pdf"?<textarea rows={10} value={txt} onChange={e=>setTxt(e.target.value)} placeholder="Type or paste text"/>:
    fileInput(cfg.mode==="img2pdf"?"image/png,image/jpeg":".pdf,application/pdf",cfg.mode==="merge"||cfg.mode==="img2pdf")}
   {cfg.mode==="split"||cfg.mode==="delete"?<Fields defs={[["pages","Pages (e.g. 1-3,5)","text"]]} vals={vals} set={setVals}/>:null}
   {cfg.mode==="rotate"?<Fields defs={[["angle","Degrees (90, 180, 270)"]]} vals={vals} set={setVals}/>:null}
   {cfg.mode==="pdf2img"?<Fields defs={[["page","Page number"]]} vals={vals} set={setVals}/>:null}
   {cfg.mode==="watermark"?<input placeholder="Watermark text" value={txt} onChange={e=>setTxt(e.target.value)}/>:null}
   {cfg.mode==="metadata"?<Fields defs={[["title","Title","text"],["author","Author","text"],["subject","Subject","text"]]} vals={vals} set={setVals}/>:null}
   {btn("Run tool",pdfRun)}{err&&<p className="err">{err}</p>}<Out v={out}/></div>;

 if(tool.type==="image")return <div className="tool">{fileInput("image/*")}
   {cfg.mode==="resize"&&<><Fields defs={[["w","Width (px)"],["h","Height (px, if not keeping ratio)"]]} vals={vals} set={setVals}/><label className="check"><input type="checkbox" checked={vals.keep!=="no"} onChange={e=>setVals({...vals,keep:e.target.checked?"yes":"no"})}/> Keep aspect ratio</label></>}
   {cfg.mode==="crop"&&<Fields defs={[["w","Crop width (px)"],["h","Crop height (px)"]]} vals={vals} set={setVals}/>}
   {cfg.mode==="compress"&&<Fields defs={[["quality","Quality 10-100 (80 default)"]]} vals={vals} set={setVals}/>}
   {cfg.mode==="blur"&&<Fields defs={[["amount","Blur amount (px)"]]} vals={vals} set={setVals}/>}
   {cfg.mode==="rotate"&&<select value={vals.action||"rotate"} onChange={e=>setVals({...vals,action:e.target.value})}><option value="rotate">Rotate 90°</option><option value="flip">Flip horizontally</option></select>}
   {cfg.mode==="caption"&&<input placeholder="Caption text" value={txt} onChange={e=>setTxt(e.target.value)}/>}
   {btn("Run tool",imageRun)}{err&&<p className="err">{err}</p>}<Out v={out}/></div>;

 if(tool.type==="unit"||tool.type==="temp"){
   const units=tool.type==="temp"?["Celsius","Fahrenheit","Kelvin"]:Object.keys(cfg.units);
   const from=vals.from||units[0],to=vals.to||units[1];const v=parseFloat(vals.v);
   let res="";if(!isNaN(v)){if(tool.type==="temp"){const c=from==="Celsius"?v:from==="Fahrenheit"?(v-32)*5/9:v-273.15;res=fmt(to==="Celsius"?c:to==="Fahrenheit"?c*9/5+32:c+273.15)}else res=fmt(v*cfg.units[from]/cfg.units[to])}
   return <div className="tool"><div className="grid2"><label className="field"><span>Value</span><input type="number" value={vals.v||""} onChange={e=>setVals({...vals,v:e.target.value})}/></label>
   <label className="field"><span>From</span><select value={from} onChange={e=>setVals({...vals,from:e.target.value})}>{units.map(u=><option key={u}>{u}</option>)}</select></label>
   <label className="field"><span>To</span><select value={to} onChange={e=>setVals({...vals,to:e.target.value})}>{units.map(u=><option key={u}>{u}</option>)}</select></label></div>
   {res&&<Out v={`${vals.v} ${from} = ${res} ${to}`}/>}</div>;
 }

 if(tool.type==="calc")return <div className="tool">
   {cfg.op==="average"&&<textarea rows={4} placeholder="Numbers separated by spaces or commas" value={txt} onChange={e=>setTxt(e.target.value)}/>}
   <Fields defs={calcFields[cfg.op]||[]} vals={vals} set={setVals}/>
   {btn("Calculate",async()=>setOut(calcOps[cfg.op]()))}{err&&<p className="err">{err}</p>}<Out v={out}/></div>;

 if(tool.type==="colour"){
   const hex=vals.hex||"#2563eb";
   const runColour=()=>{
     if(cfg.op==="hex"||cfg.op==="picker"){const[r,g,b]=hexRgb(hex);return `${hex}\nRGB: rgb(${r}, ${g}, ${b})`}
     if(cfg.op==="rgb")return rgbHex(N("r"),N("g"),N("b"));
     if(cfg.op==="palette"){const base=Math.random()*360;return Array.from({length:5},(_,i)=>`hsl(${Math.round((base+i*40)%360)}, 65%, ${35+i*10}%)`).join("\n")}
     if(cfg.op==="gradient")return `background: linear-gradient(${N("angle")||90}deg, ${vals.c1||"#2563eb"}, ${vals.c2||"#16a34a"});`;
     if(cfg.op==="contrast"){const l1=lum(hexRgb(vals.c1||"#111111")),l2=lum(hexRgb(vals.c2||"#ffffff"));const ratio=(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);return `Contrast ratio: ${ratio.toFixed(2)}:1\nAA normal text: ${ratio>=4.5?"Pass":"Fail"}\nAA large text: ${ratio>=3?"Pass":"Fail"}\nAAA: ${ratio>=7?"Pass":"Fail"}`}
     if(cfg.op==="tints"){const[r,g,b]=hexRgb(hex);const mix=(v,t)=>v+(t-v)*0;return [.8,.6,.4,.2,0].map(f=>rgbHex(r+(255-r)*f,g+(255-g)*f,b+(255-b)*f)).concat([.2,.4,.6].map(f=>rgbHex(r*(1-f),g*(1-f),b*(1-f)))).join("\n")}
   };
   return <div className="tool">
     {(cfg.op==="hex"||cfg.op==="picker"||cfg.op==="tints")&&<div className="row"><input type="color" value={hex} onChange={e=>setVals({...vals,hex:e.target.value})}/><input value={hex} onChange={e=>setVals({...vals,hex:e.target.value})}/><span className="swatch" style={{background:hex}}/></div>}
     {cfg.op==="rgb"&&<Fields defs={[["r","Red 0-255"],["g","Green 0-255"],["b","Blue 0-255"]]} vals={vals} set={setVals}/>}
     {(cfg.op==="gradient"||cfg.op==="contrast")&&<div className="row"><input type="color" value={vals.c1||"#2563eb"} onChange={e=>setVals({...vals,c1:e.target.value})}/><input type="color" value={vals.c2||"#16a34a"} onChange={e=>setVals({...vals,c2:e.target.value})}/>{cfg.op==="gradient"&&<input type="number" placeholder="Angle" onChange={e=>setVals({...vals,angle:e.target.value})}/>}</div>}
     {cfg.op==="gradient"&&<div className="grad" style={{background:`linear-gradient(${N("angle")||90}deg, ${vals.c1||"#2563eb"}, ${vals.c2||"#16a34a"})`}}/>}
     {btn(cfg.op==="palette"?"Generate palette":"Convert",async()=>setOut(runColour()))}{err&&<p className="err">{err}</p>}<Out v={out}/></div>;
 }

 if(tool.type==="web"){
   const ytId=s=>{const m=s.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/)||s.match(/^([\w-]{11})$/);return m?m[1]:null};
   const webRun=async()=>{
     if(cfg.op==="ytthumb"){const id=ytId(txt.trim());if(!id)throw new Error("Paste a YouTube link");setOut([`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,`https://i.ytimg.com/vi/${id}/hqdefault.jpg`,`https://i.ytimg.com/vi/${id}/mqdefault.jpg`].join("\n"));return}
     if(cfg.op==="ytmeta"){const id=ytId(txt.trim());if(!id)throw new Error("Paste a YouTube link");const r=await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`);if(!r.ok)throw new Error("Video not found or private");const j=await r.json();setOut(`Title: ${j.title}\nChannel: ${j.author_name}\nThumbnail: ${j.thumbnail_url}`);return}
     if(cfg.op==="urlparse"){const u=new URL(txt.trim());setOut(`Protocol: ${u.protocol}\nHost: ${u.host}\nPath: ${u.pathname}\nQuery: ${u.search||"—"}\nHash: ${u.hash||"—"}\nParams:\n${[...u.searchParams].map(([k,v])=>`  ${k} = ${v}`).join("\n")||"  none"}`);return}
     if(cfg.op==="utm"){const u=new URL(vals.url);["source","medium","campaign"].forEach(k=>vals[k]&&u.searchParams.set("utm_"+k,vals[k]));setOut(u.toString());return}
     if(cfg.op==="meta"){setOut(`<title>${vals.title||""}</title>\n<meta name="description" content="${vals.desc||""}">\n<meta property="og:title" content="${vals.title||""}">\n<meta property="og:description" content="${vals.desc||""}">\n<meta property="og:image" content="${vals.image||""}">\n<meta name="twitter:card" content="summary_large_image">`);return}
     if(cfg.op==="robots"){setOut(`User-agent: *\n${vals.disallow?`Disallow: ${vals.disallow}`:"Allow: /"}\nSitemap: ${vals.sitemap||"https://example.com/sitemap.xml"}`);return}
     if(cfg.op==="og"){setOut(`${vals.title||"Page title"}\n${vals.desc||"Page description"}\n${vals.url||"example.com"}`);return}
   };
   return <div className="tool">
     {(cfg.op.startsWith("yt")||cfg.op==="urlparse")&&<input placeholder={cfg.op==="urlparse"?"https://example.com/path?a=1":"Paste YouTube link"} value={txt} onChange={e=>setTxt(e.target.value)}/>}
     {cfg.op==="utm"&&<Fields defs={[["url","URL","text"],["source","Source (google)","text"],["medium","Medium (cpc)","text"],["campaign","Campaign","text"]]} vals={vals} set={setVals}/>}
     {(cfg.op==="meta"||cfg.op==="og")&&<Fields defs={[["title","Title","text"],["desc","Description","text"],["image","Image URL","text"],["url","Page URL","text"]]} vals={vals} set={setVals}/>}
     {cfg.op==="robots"&&<Fields defs={[["disallow","Disallow path (blank = allow all)","text"],["sitemap","Sitemap URL","text"]]} vals={vals} set={setVals}/>}
     {(cfg.op==="ytthumb")&&out&&<div className="thumbs">{out.split("\n").map(u=><a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="YouTube thumbnail"/></a>)}</div>}
     {btn("Run tool",webRun)}{err&&<p className="err">{err}</p>}<Out v={out}/>
     {cfg.op.startsWith("yt")&&<p className="note">We don't offer a YouTube video downloader: downloading videos you don't own breaks YouTube's terms. Thumbnails and public metadata are fine.</p>}
   </div>;
 }

 /* text + dev default */
 const isDev=tool.type==="dev";
 const needsText=!["uuid","password","chmod"].includes(cfg.op);
 return <div className="tool">
   {needsText&&<textarea rows={cfg.op==="diff"?6:8} value={txt} onChange={e=>setTxt(e.target.value)} placeholder="Type or paste here"/>}
   {cfg.op==="diff"&&<textarea rows={6} value={txt2} onChange={e=>setTxt2(e.target.value)} placeholder="Second text"/>}
   {cfg.op==="replace"&&<Fields defs={[["find","Find","text"],["repl","Replace with","text"]]} vals={vals} set={setVals}/>}
   {(cfg.op==="lorem"||cfg.op==="repeat"||cfg.op==="uuid")&&<Fields defs={[["n","How many"]]} vals={vals} set={setVals}/>}
   {cfg.op==="password"&&<Fields defs={[["n","Length (16 default)"]]} vals={vals} set={setVals}/>}
   {cfg.op==="hash"&&<select value={vals.alg||"SHA-256"} onChange={e=>setVals({...vals,alg:e.target.value})}><option>SHA-256</option><option>SHA-1</option><option>SHA-512</option></select>}
   {cfg.op==="regex"&&<Fields defs={[["pattern","Pattern","text"],["flags","Flags (g, i, m)","text"]]} vals={vals} set={setVals}/>}
   {cfg.op==="chmod"&&<Fields defs={[["owner","Owner (rwx)","text"],["group","Group (r-x)","text"],["other","Other (r-x)","text"]]} vals={vals} set={setVals}/>}
   {(cfg.op==="qr"||cfg.op==="wifiqr")&&<>
     {cfg.op==="wifiqr"&&<Fields defs={[["ssid","Network name (SSID)","text"],["pass","Password","text"]]} vals={vals} set={setVals}/>}
     {btn("Generate QR code",async()=>{const QR=(await import("qrcode")).default;const data=cfg.op==="wifiqr"?`WIFI:T:WPA;S:${vals.ssid};P:${vals.pass};;`:txt;const url=await QR.toDataURL(data,{width:512,margin:2});setOut(url)})}
     {out&&out.startsWith("data:image")&&<div className="qr"><img src={out} alt="QR code"/><a className="btn ghost" href={out} download="qr-code.png">Download PNG</a></div>}
   </>}
   {cfg.op!=="qr"&&cfg.op!=="wifiqr"&&btn("Run tool",async()=>setOut(await (isDev?devOps[cfg.op]:textOps[cfg.op])(txt)))}
   {err&&<p className="err">{err}</p>}{!(out||"").startsWith("data:image")&&<Out v={out}/>}
 </div>;
}
