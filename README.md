# Toolbox — 203 free tools

Next.js static site. Every tool runs client-side in the browser; files are never uploaded.

## Run
npm install
npm run dev     # local
npm run build   # production build (208 static pages)
npm run count   # verify tool count >= 100

## Deploy (Vercel free)
Import the repo in Vercel, framework preset Next.js, no env vars needed.
Optional: NEXT_PUBLIC_SITE_URL=https://your-domain for correct sitemap URLs.

## Structure
- lib/tools.js — registry of all 203 tools (slug, title, category, type, config)
- components/ExtraTools.js — top-100 research additions: Office<->PDF, sign/redact/compare PDF, OCR, media converters, typing test, resume/invoice, everyday tools
- lib/zipoffice.js — dependency-free ZIP + docx/xlsx/pptx writer/reader; lib/gif.js — GIF encoder
- components/ToolRunner.js — engines: PDF (pdf-lib + pdfjs), image (canvas), text, dev, calculators, converters, colour, web
- app/tools/[slug] — one SEO page per tool, statically generated

## Notes / limits
- No YouTube video downloader: downloading others' videos breaks YouTube terms. Thumbnail extractor + public metadata (oEmbed) instead.
- Compress PDF re-saves with object streams; image-heavy PDFs won't shrink much without server-side recompression.
- PDF to text needs a text layer; scanned PDFs: use OCR PDF (Tesseract.js via CDN, runs locally).
- Office conversions extract text (layout/images/tables simplified), stated on each tool page.
- No protect-PDF (pdf-lib cannot encrypt), no AI background removal/upscale (white-background removal + smooth upscale instead, labelled), no URL shortener/AI detector (need a server / would be fake).
- Translator, currency and IP lookup call free public APIs and say so on-page; everything else is local.
- Video conversion/compression re-encodes in real time via MediaRecorder (WebM, or MP4 where supported).
- No accounts, no database needed. Supabase unnecessary unless saving history later.
