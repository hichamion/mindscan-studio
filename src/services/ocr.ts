/**
 * Tesseract.js OCR (runs in a Web Worker in the browser). The worker, the
 * WebAssembly engine and the Arabic, English and French trained data are self-hosted
 * under /tesseract (copied by scripts/copy-assets.mjs), so no CDN is needed.
 */
import type { Worker } from 'tesseract.js'
import { enhanceForOcr } from '@/lib/imaging'

export type OcrLang = 'ara' | 'eng' | 'fra' | 'ara+eng' | 'ara+fra'
/** OCR language choices shown in the UI (labels are i18n keys). */
export const OCR_LANGS = [
  { value: 'ara+eng', label: 'p2w.lang.both' },
  { value: 'ara+fra', label: 'p2w.lang.araFra' },
  { value: 'ara', label: 'p2w.lang.ara' },
  { value: 'eng', label: 'p2w.lang.eng' },
  { value: 'fra', label: 'p2w.lang.fra' },
] as const satisfies ReadonlyArray<{ value: OcrLang; label: string }>
let current: { lang: OcrLang; worker: Promise<Worker> } | null = null
let progressCb: ((p: number, status: string) => void) | null = null

async function getWorker(lang: OcrLang): Promise<Worker> {
  if (current && current.lang === lang) return current.worker
  if (current) { const old = current.worker; current = null; void old.then((w) => w.terminate()).catch(() => {}) }
  const { createWorker } = await import('tesseract.js')
  const base = new URL('tesseract/', document.baseURI).href
  const worker = createWorker(lang, 1, {
    workerPath: `${base}worker.min.js`,
    corePath: `${base}core`,
    langPath: `${base}lang`,
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => progressCb?.(m.progress, m.status),
  })
  current = { lang, worker }
  worker.catch(() => { if (current?.worker === worker) current = null })
  return worker
}

const tidy = (s: string | null | undefined) => (s ?? '').replace(/\n{3,}/g, '\n\n').trim()

export async function ocrImage(image: HTMLCanvasElement | Blob, lang: OcrLang, onProgress?: (p: number, status: string) => void, enhance = false): Promise<string> {
  progressCb = onProgress ?? null
  try {
    const w = await getWorker(lang)
    const input = enhance && image instanceof HTMLCanvasElement ? enhanceForOcr(image) : image
    const { data } = await w.recognize(input)
    return tidy(data.text)
  } finally { progressCb = null }
}

/**
 * Recognises a page and returns an invisible, text-only PDF page (the same
 * aspect ratio as the image) that can be laid over the scanned picture to
 * make the PDF searchable and selectable.
 */
export async function ocrTextLayer(image: HTMLCanvasElement, lang: OcrLang, onProgress?: (p: number, status: string) => void): Promise<{ pdf: Uint8Array | null; text: string }> {
  progressCb = onProgress ?? null
  try {
    const w = await getWorker(lang)
    const { data } = await w.recognize(enhanceForOcr(image), { pdfTextOnly: true }, { pdf: true, text: true })
    return { pdf: data.pdf ? new Uint8Array(data.pdf) : null, text: tidy(data.text) }
  } finally { progressCb = null }
}

export async function terminateOcr() {
  if (current) { const w = current.worker; current = null; await (await w).terminate() }
}
