# MindScan Studio

A private, browser-only workspace that combines:

1. **Mind Map Studio** – infinite canvas, keyboard-first editing, node styling, notes, links,
   icons and tags, focus mode, presentation mode, AI generation with Google Gemini, and clean
   exports to PNG, SVG, PDF, Markdown and JSON.
2. **Scanner & PDF Toolkit** – camera document scanner with automatic edge detection and
   perspective correction, PDF editor (Arabic/English text, pen, highlighter, shapes, real
   redaction, images and signatures), page organizer, merge, split, Images ⇄ PDF,
   PDF → Word/Text with Arabic + English OCR, Word/Markdown/HTML → PDF and PDF compression.

Everything runs **100% client-side**. Files never leave the device. The UI is fully bilingual
(Arabic RTL / English LTR) with light and dark themes.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run preview    # serve the production build
```

`npm run dev` / `npm run build` first run `scripts/copy-assets.mjs`, which copies the PDF.js
fonts/CMaps and the Tesseract.js worker, WebAssembly engine and Arabic + English language data
into `public/`, so OCR and Arabic PDFs work without any CDN.

The build output in `dist/` is a static site (relative paths, hash routing) that can be hosted
for free on GitHub Pages, Netlify, Vercel, Cloudflare Pages or Firebase Hosting.

## Deploy for free (Cloudflare Pages)

1. In the Cloudflare dashboard open **Workers & Pages → Create → Pages → Connect to Git** and pick this repository.
2. Build settings: framework preset **None** (or Vite), build command `npm run build`,
   build output directory `dist`. Node 22 is selected through `.nvmrc`.
3. Optional: add the `VITE_FIREBASE_*` variables under **Settings → Environment variables**
   to enable cloud sync, then redeploy.
4. Every push to `main` deploys automatically. The site is served over HTTPS, which the camera scanner requires.

If the project was created as a **Worker** (Workers & Pages → Create → Import a repository), use build command
`npm run build` and deploy command `npx wrangler deploy`; `wrangler.jsonc` serves `dist/` as static assets.

`public/_headers` sets caching for the hashed assets and the OCR/PDF.js data, plus basic security headers.

## Highlights added in this version

- **Installable app (PWA)**: install from the browser or Settings; the app shell is cached by a
  service worker so it opens offline. Settings → "App & offline" downloads the OCR language data
  and PDF fonts (about 20 MB) so every tool works without internet.
- **Mind maps without a key**: the generator offers three engines:
  - *Without AI*: offline, rule-based. Outlines, bullets and Markdown map 1:1; prose becomes
    one branch per section with its key sentences plus a key-terms branch. A bare topic gives
    a thinking-framework outline. It reorganizes text, it does not invent new ideas.
  - *Browser AI*: the browser's built-in on-device model (Chrome Prompt API) when available.
  - *Gemini*: best quality, with your own free key.
- **12 bilingual templates** (SWOT, project plan, meeting notes, lesson and book summaries,
  decision making, problem solving, SMART goal, weekly planner, research plan…) and
  **8 colour themes** per map.
- **Read-only share links without a server**: the map is compressed into the part of the link
  after `#`, which browsers never send to the server.
- **Scanner**: live document outline in the camera, automatic capture when the page is steady
  (and waits for the next page), and **searchable PDF** with an invisible OCR text layer
  (Arabic + English).
- **Better OCR on photos**: images are upscaled, de-shadowed and contrast-stretched before
  recognition.

## AI (Gemini)

Open **Settings → AI**, paste a free API key from
[Google AI Studio](https://aistudio.google.com/app/apikey) and pick a model (default
`gemini-3.8-flash`, with automatic fallback when a model is retired). The key is stored only in the browser's `localStorage` and requests go
directly from the browser to Google. Responses are constrained with a JSON schema that mirrors
Mind Elixir's node tree.

## Cloud sync (optional Firebase)

Without configuration the app runs in **Local Mode** (IndexedDB + JSON backup/restore).
To enable Google sign-in and sync of mind maps (JSON only, never PDFs or images):

1. Create a Firebase project and a Web app; enable **Authentication → Google** and **Firestore**.
2. `cp .env.example .env` and fill in the `VITE_FIREBASE_*` values.
3. Deploy the included `firestore.rules` (each user can only access `users/{uid}/maps`).
4. Add your hosting domain to **Authentication → Settings → Authorized domains**.

## Project structure

```
src/
  components/
    layout/        Navbar, logo
    ui/            Modal, Dropzone, Progress, Toasts, Segmented, Slider
    mindmap/       MindMapStudio, MindCanvas (Mind Elixir), NodeInspector, AiModal,
                   Presenter, exporters, model (Markdown import/export)
    pdf/           PdfHub + tools: scanner/, editor/, organize/, convert/, optimize/
  services/        gemini.ts, firebase.ts, storage.ts (IndexedDB), pdf.ts (PDF.js), ocr.ts
  lib/             imaging (perspective warp, filters, edge detection), pdfBuild, pdfOps,
                   docxBuild, zip, utils
  i18n/            en.ts, ar.ts, provider (language + direction)
  store/           app (theme, toasts), cloud (auth/sync), route (hash router)
```

## Notes and limits

- **Compression**: lossy levels re-encode each page as an optimized JPEG (text becomes
  non-selectable); the lossless level only restructures the file.
- **Redaction**: by default, pages with redaction boxes are flattened to images so the hidden
  content is really removed.
- **Word/Markdown/HTML → PDF**: "Download PDF" produces high-resolution page images (exact
  Arabic shaping); "Print" uses the browser's Save as PDF for selectable text.
- **Password-protected PDFs** can be opened by the render-based tools (to images, to Word,
  compress) after entering the password; editing tools need an unprotected file.
- Camera scanning requires HTTPS (or `localhost`).

## Credits

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and the **Settings → About** page.
