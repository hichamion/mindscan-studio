// Copies runtime assets into public/ so the app works fully offline after the
// first visit and never depends on third-party CDNs:
//  - PDF.js CMaps, standard fonts, wasm decoders (Arabic/CJK PDFs)
//  - Tesseract.js worker, LSTM wasm cores and Arabic, English and French trained data
import { copyFileSync, cpSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const nm = join(root, 'node_modules')
const pub = join(root, 'public')

const pdfSrc = join(nm, 'pdfjs-dist')
const pdfDest = join(pub, 'pdfjs')
mkdirSync(pdfDest, { recursive: true })
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  if (existsSync(join(pdfSrc, dir))) cpSync(join(pdfSrc, dir), join(pdfDest, dir), { recursive: true })
}

const tDest = join(pub, 'tesseract')
mkdirSync(join(tDest, 'core'), { recursive: true })
mkdirSync(join(tDest, 'lang'), { recursive: true })
copyFileSync(join(nm, 'tesseract.js', 'dist', 'worker.min.js'), join(tDest, 'worker.min.js'))
for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) {
  copyFileSync(join(nm, 'tesseract.js-core', f), join(tDest, 'core', f))
}
for (const l of ['ara', 'eng', 'fra']) {
  copyFileSync(join(nm, '@tesseract.js-data', l, '4.0.0_best_int', `${l}.traineddata.gz`), join(tDest, 'lang', `${l}.traineddata.gz`))
}
console.log('Runtime assets copied to public/ (pdfjs, tesseract)')
