# Toolbox — 132 free tools

Next.js static site. Every tool runs client-side in the browser; files are never uploaded.

## Run
npm install
npm run dev     # local
npm run build   # production build (137 static pages)
npm run count   # verify tool count >= 100

## Deploy (Vercel free)
Import the repo in Vercel, framework preset Next.js, no env vars needed.
Optional: NEXT_PUBLIC_SITE_URL=https://your-domain for correct sitemap URLs.

## Structure
- lib/tools.js — registry of all 132 tools (slug, title, category, type, config)
- components/ToolRunner.js — engines: PDF (pdf-lib + pdfjs), image (canvas), text, dev, calculators, converters, colour, web
- app/tools/[slug] — one SEO page per tool, statically generated

## Notes / limits
- No YouTube video downloader: downloading others' videos breaks YouTube terms. Thumbnail extractor + public metadata (oEmbed) instead.
- Compress PDF re-saves with object streams; image-heavy PDFs won't shrink much without server-side recompression.
- PDF to text needs a text layer; scanned PDFs need OCR (not included).
- No accounts, no database needed. Supabase unnecessary unless saving history later.
