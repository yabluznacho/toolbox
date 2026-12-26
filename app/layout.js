import "./globals.css";import Link from "next/link";
export const metadata={title:{default:"Toolbox — free online tools",template:"%s — Toolbox"},description:"200+ free tools that run in your browser. PDF, image, text, developer, calculator and converter tools. No uploads, no sign-up."};
export default function Layout({children}){return <html lang="en"><body>
<header className="top"><div className="wrap topin"><Link href="/" className="brand">Toolbox</Link><nav><Link href="/#pdf">PDF</Link><Link href="/#image">Image</Link><Link href="/#text">Text</Link><Link href="/#developer">Developer</Link><Link href="/#calculators">Calculators</Link></nav></div></header>
<main className="wrap">{children}</main>
<footer className="foot"><div className="wrap">Everything runs in your browser. Files are never uploaded. Free, no sign-up.</div></footer>
</body></html>}
