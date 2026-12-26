import {TOOLS} from "../lib/tools.js";
const cats={};TOOLS.forEach(t=>cats[t.cat]=(cats[t.cat]||0)+1);
console.log(`Total tools: ${TOOLS.length}`);console.log(cats);
if(TOOLS.length<100){console.error("FAIL: under 100");process.exit(1)}
if(new Set(TOOLS.map(t=>t.slug)).size!==TOOLS.length){console.error("FAIL: duplicate slugs");process.exit(1)}
console.log(TOOLS.map(t=>t.slug).join("\n"));
