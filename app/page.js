import {TOOLS,CATEGORIES} from "../lib/tools";import HomeClient from "../components/HomeClient";
export default function Home(){return <>
<section className="hero"><h1>Everyday tools, in one place.</h1><p>{TOOLS.length} free tools for PDFs, images, text and numbers. They run on your device, so your files stay yours.</p></section>
<HomeClient tools={TOOLS} categories={CATEGORIES}/>
</>}
