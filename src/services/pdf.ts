/**
 * Thin helpers around Mozilla PDF.js (rendering, text extraction).
 * PDF.js is imported lazily so it only loads when a PDF tool is opened.
 */
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

type Pdfjs = typeof import('pdfjs-dist')
let lib: Promise<Pdfjs> | null = null

export function pdfjs(): Promise<Pdfjs> {
  lib ??= import('pdfjs-dist').then((m) => {
    m.GlobalWorkerOptions.workerSrc = workerUrl
    return m
  })
  return lib
}

const assetBase = () => new URL('pdfjs/', document.baseURI).href

export class PdfPasswordError extends Error {}

/** Loads a PDF. The bytes are copied because PDF.js transfers the buffer to its worker. */
export async function loadPdf(bytes: ArrayBuffer | Uint8Array, password?: string): Promise<PDFDocumentProxy> {
  const m = await pdfjs()
  const data = bytes instanceof Uint8Array ? bytes.slice() : new Uint8Array(bytes.slice(0))
  try {
    return await m.getDocument({
      data,
      password,
      cMapUrl: `${assetBase()}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${assetBase()}standard_fonts/`,
      wasmUrl: `${assetBase()}wasm/`,
      iccUrl: `${assetBase()}iccs/`,
    }).promise
  } catch (e) {
    if ((e as { name?: string })?.name === 'PasswordException') throw new PdfPasswordError('This PDF is password protected')
    throw e
  }
}

export interface RenderOpts { scale?: number; maxWidth?: number; background?: string }

export async function renderPage(page: PDFPageProxy, opts: RenderOpts = {}): Promise<HTMLCanvasElement> {
  const base = page.getViewport({ scale: 1 })
  let scale = opts.scale ?? 1
  if (opts.maxWidth) scale = opts.maxWidth / base.width
  // keep canvases within browser limits (~16k px, ~120MP)
  const maxSide = 12000
  scale = Math.min(scale, maxSide / Math.max(base.width, base.height), Math.sqrt(100_000_000 / (base.width * base.height)))
  const vp = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(vp.width))
  canvas.height = Math.max(1, Math.floor(vp.height))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = opts.background ?? '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise
  return canvas
}

export async function renderPageNo(doc: PDFDocumentProxy, n: number, opts: RenderOpts = {}) {
  const page = await doc.getPage(n)
  try { return await renderPage(page, opts) } finally { page.cleanup() }
}

/** Extracts text of a page, grouping items into lines by their baseline. */
export async function extractPageText(page: PDFPageProxy): Promise<string> {
  const tc = await page.getTextContent()
  type It = { str: string; x: number; y: number; w: number; h: number; dir: string; eol: boolean }
  const items: It[] = []
  for (const raw of tc.items) {
    if (!('str' in raw)) continue
    const tr = raw.transform as number[]
    items.push({ str: raw.str, x: tr[4], y: tr[5], w: raw.width, h: Math.abs(tr[3]) || raw.height || 10, dir: raw.dir, eol: raw.hasEOL })
  }
  if (!items.length) return ''
  items.sort((a, b) => b.y - a.y || a.x - b.x)
  const lines: It[][] = []
  for (const it of items) {
    const last = lines[lines.length - 1]
    if (last && Math.abs(last[0].y - it.y) < Math.max(2, Math.min(last[0].h, it.h) * 0.5)) last.push(it)
    else lines.push([it])
  }
  const out: string[] = []
  let prevY: number | null = null
  let prevH = 10
  for (const line of lines) {
    const rtl = line.filter((i) => i.dir === 'rtl').length > line.length / 2
    line.sort((a, b) => (rtl ? b.x - a.x : a.x - b.x))
    let s = ''
    let edge: number | null = null
    for (const it of line) {
      if (edge != null) {
        const gap = rtl ? edge - (it.x + it.w) : it.x - edge
        if (gap > it.h * 0.15 && !s.endsWith(' ') && !it.str.startsWith(' ')) s += ' '
      }
      s += it.str
      edge = rtl ? it.x : it.x + it.w
    }
    const y = line[0].y
    if (prevY != null && prevY - y > prevH * 1.9) out.push('')
    out.push(s.replace(/\s+/g, ' ').trim())
    prevY = y
    prevH = line[0].h
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

export function isPdf(file: File) {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
}
