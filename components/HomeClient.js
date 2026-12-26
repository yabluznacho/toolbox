"use client";import {useState} from "react";import Link from "next/link";
export default function HomeClient({tools,categories}){
 const[q,setQ]=useState("");const[cat,setCat]=useState("All");
 const shown=tools.filter(t=>(cat==="All"||t.cat===cat)&&(t.title+" "+t.desc+" "+t.cat).toLowerCase().includes(q.toLowerCase()));
 return <>
 <div className="searchbar"><input type="search" placeholder="Search tools — try merge pdf, qr, percentage" value={q} onChange={e=>setQ(e.target.value)} aria-label="Search tools"/></div>
 <div className="tabs">{["All",...categories].map(c=><button key={c} className={cat===c?"tab on":"tab"} onClick={()=>setCat(c)}>{c}</button>)}</div>
 <p className="count">{shown.length} tools</p>
 {categories.filter(c=>cat==="All"||cat===c).map(c=>{const list=shown.filter(t=>t.cat===c);if(!list.length)return null;return <section key={c} id={c.toLowerCase()} className="catsec"><h2>{c}</h2><div className="grid">{list.map(t=><Link key={t.slug} href={`/tools/${t.slug}`} className="card"><strong>{t.title}</strong><span>{t.desc}</span></Link>)}</div></section>})}
 {shown.length===0&&<p className="empty">No tool matches that search yet.</p>}
 </>}
