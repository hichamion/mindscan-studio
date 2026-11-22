# Third-party notices

MindScan Studio is built on the following open-source projects. Each is used
as an unmodified npm dependency under its own license; their license texts are
included in their packages under `node_modules/<package>/LICENSE`.

| Project | License | Used for |
| --- | --- | --- |
| [Mind Elixir](https://github.com/SSShooter/mind-elixir-core) | MIT | Mind map engine (canvas, layouts, editing, undo/redo, focus mode) |
| [PDF.js](https://github.com/mozilla/pdf.js) (`pdfjs-dist`) | Apache-2.0 | Rendering PDF pages, text extraction |
| [pdf-lib](https://github.com/Hopding/pdf-lib) | MIT | Creating and editing PDFs (merge, split, rotate, annotate, sign) |
| [Tesseract.js](https://github.com/naptha/tesseract.js) + `tesseract.js-core` | Apache-2.0 | Arabic & English OCR in the browser |
| [tessdata (`@tesseract.js-data/ara`, `/eng`)](https://github.com/tesseract-ocr/tessdata_best) | Apache-2.0 | Trained OCR language models |
| [docx](https://github.com/dolanmiu/docx) | MIT | Generating Word (.docx) files |
| [mammoth.js](https://github.com/mwilliamson/mammoth.js) | BSD-2-Clause | Reading Word (.docx) files |
| [JSZip](https://github.com/Stuk/jszip) | MIT (dual MIT/GPLv3) | ZIP downloads |
| [snapDOM](https://github.com/zumerlab/snapdom) | MIT | Exporting mind maps and documents as images |
| [marked](https://github.com/markedjs/marked) | MIT | Markdown to HTML |
| [DOMPurify](https://github.com/cure53/DOMPurify) | Apache-2.0 / MPL-2.0 | Sanitizing imported HTML |
| [Firebase JS SDK](https://github.com/firebase/firebase-js-sdk) | Apache-2.0 | Optional Google sign-in and Firestore sync |
| [Lucide](https://github.com/lucide-icons/lucide) | ISC | Icons |
| [React](https://github.com/facebook/react), [Vite](https://github.com/vitejs/vite), [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) | MIT | UI framework and tooling |
| [Cairo](https://fonts.google.com/specimen/Cairo), [Tajawal](https://fonts.google.com/specimen/Tajawal), [Inter](https://fonts.google.com/specimen/Inter) | SIL OFL 1.1 | Fonts (loaded from Google Fonts) |

MindScan Studio's own design, names and icons are original and are not
affiliated with XMind, Adobe, iLovePDF or any other product.
