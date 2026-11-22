/**
 * Tesseract.js OCR (runs in a Web Worker in the browser). The worker, the
 * WebAssembly engine and the Arabic + English trained data are self-hosted
 * under /tesseract (copied by scripts/copy-assets.mjs), so no CDN is needed.
 */
import type { Worker } from 'tesseract.js'

export type OcrLang = 'ara' | 'eng' | 'ara+eng'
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

export async function ocrImage(image: HTMLCanvasElement | Blob, lang: OcrLang, onProgress?: (p: number, status: string) => void): Promise<string> {
  progressCb = onProgress ?? null
  const w = await getWorker(lang)
  const { data } = await w.recognize(image)
  progressCb = null
  return (data.text ?? '').replace(/\n{3,}/g, '\n\n').trim()
}

export async function terminateOcr() {
  if (current) { const w = current.worker; current = null; await (await w).terminate() }
}
