import {TOOLS,toolBySlug} from "../../../lib/tools";import ToolRunner from "../../../components/ToolRunner";import Link from "next/link";import {notFound} from "next/navigation";
export function generateStaticParams(){return TOOLS.map(t=>({slug:t.slug}))}
export async function generateMetadata({params}){const{slug}=await params;const t=toolBySlug(slug);return t?{title:t.title,description:t.desc+" Free, runs in your browser, no upload."}:{}}
export default async function Page({params}){const{slug}=await params;const t=toolBySlug(slug);if(!t)notFound();
 const related=TOOLS.filter(x=>x.cat===t.cat&&x.slug!==t.slug).slice(0,6);
 return <><p className="crumb"><Link href="/">Toolbox</Link> / {t.cat}</p><h1 className="tooltitle">{t.title}</h1><p className="lede">{t.desc} Free, and it runs in your browser — nothing is uploaded.</p>
 <ToolRunner tool={t}/>
 <section className="related"><h2>More {t.cat.toLowerCase()} tools</h2><div className="grid">{related.map(r=><Link key={r.slug} href={`/tools/${r.slug}`} className="card"><strong>{r.title}</strong><span>{r.desc}</span></Link>)}</div></section></>}
