import {TOOLS} from "../lib/tools";
export default function sitemap(){const base=process.env.NEXT_PUBLIC_SITE_URL||"https://example.com";return[{url:base},...TOOLS.map(t=>({url:`${base}/tools/${t.slug}`}))]}
export const dynamic="force-static";
