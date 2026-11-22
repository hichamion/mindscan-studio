import { LineCapStyle, PDFDocument, BlendMode, rgb, type PDFPage } from 'pdf-lib'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { renderPage } from '@/services/pdf'
import { rotateCanvas } from '@/lib/imaging'
import { loadImage } from '@/lib/utils'
import { arrowHead, rasterizeText, type Ann } from './types'

const hex = (h: string) => {
  const m = h.replace('#', '')
  const n = parseInt(m.length === 3 ? m.split('').map((c) => c + c).join('') : m, 16)
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}

type Conv = (x: number, y: number) => { x: number; y: number }

async function canvasPng(pdf: PDFDocument, c: HTMLCanvasElement) {
  const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'))
  return pdf.embedPng(await blob.arrayBuffer())
}

function box(conv: Conv, x: number, y: number, w: number, h: number) {
  const a = conv(x, y), b = conv(x + w, y + h)
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) }
}

async function drawAnn(pdf: PDFDocument, page: PDFPage, a: Ann, conv: Conv, rotation: number) {
  switch (a.type) {
    case 'path': {
      if (a.points.length < 1) return
      const pts = a.points.length === 1 ? [a.points[0], { x: a.points[0].x + 0.1, y: a.points[0].y }] : a.points
      const d = pts.map((p, i) => { const q = conv(p.x, p.y); return `${i ? 'L' : 'M'}${q.x.toFixed(2)} ${(-q.y).toFixed(2)}` }).join(' ')
      page.drawSvgPath(d, { x: 0, y: 0, borderColor: hex(a.color), borderWidth: a.width, borderOpacity: a.opacity, borderLineCap: LineCapStyle.Round, blendMode: a.opacity < 1 ? BlendMode.Multiply : undefined })
      return
    }
    case 'arrow': {
      const head = arrowHead(a.x1, a.y1, a.x2, a.y2, a.width)
      const s = conv(a.x1, a.y1), e = conv(a.x2, a.y2)
      const hp = head.map((p) => conv(p.x, p.y))
      page.drawSvgPath(`M${s.x} ${-s.y} L${e.x} ${-e.y}`, { x: 0, y: 0, borderColor: hex(a.color), borderWidth: a.width, borderLineCap: LineCapStyle.Round })
      page.drawSvgPath(`M${hp[0].x} ${-hp[0].y} L${hp[1].x} ${-hp[1].y} L${hp[2].x} ${-hp[2].y}`, { x: 0, y: 0, borderColor: hex(a.color), borderWidth: a.width, borderLineCap: LineCapStyle.Round })
      return
    }
    case 'rect':
      page.drawRectangle({ ...box(conv, a.x, a.y, a.w, a.h), borderColor: hex(a.color), borderWidth: a.width })
      return
    case 'redact':
      page.drawRectangle({ ...box(conv, a.x, a.y, a.w, a.h), color: rgb(0, 0, 0) })
      return
    case 'text':
    case 'image': {
      let c: HTMLCanvasElement
      if (a.type === 'text') c = rasterizeText(a, 4)
      else {
        const img = await loadImage(a.src)
        c = document.createElement('canvas')
        const k = Math.min(4, Math.max(1, 1600 / Math.max(img.width, img.height)))
        c.width = Math.max(1, Math.round(Math.min(img.width * k, a.w * 4)))
        c.height = Math.max(1, Math.round(Math.min(img.height * k, a.h * 4)))
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      }
      // the raster is in display orientation; undo the page /Rotate so it lands upright
      const r = rotateCanvas(c, (360 - rotation) % 360)
      const emb = await canvasPng(pdf, r)
      page.drawImage(emb, box(conv, a.x, a.y, a.w, a.h))
      return
    }
  }
}

export async function saveAnnotated(bytes: Uint8Array, doc: PDFDocumentProxy, anns: Ann[], flattenRedactions: boolean): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true })
  const count = pdf.getPageCount()
  for (let i = 0; i < count; i++) {
    const list = anns.filter((a) => a.page === i)
    if (!list.length) continue
    const pj = await doc.getPage(i + 1)
    const vp = pj.getViewport({ scale: 1 })
    if (flattenRedactions && list.some((a) => a.type === 'redact')) {
      // Real redaction: rasterize the page with the boxes burned in, replacing the original content.
      const S = 2.5
      const canvas = await renderPage(pj, { scale: S })
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#000'
      for (const a of list) if (a.type === 'redact') ctx.fillRect(a.x * S, a.y * S, a.w * S, a.h * S)
      const jpg = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/jpeg', 0.92))
      const img = await pdf.embedJpg(await jpg.arrayBuffer())
      const np = pdf.insertPage(i, [vp.width, vp.height])
      np.drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height })
      pdf.removePage(i + 1)
      const conv: Conv = (x, y) => ({ x, y: vp.height - y })
      for (const a of list) if (a.type !== 'redact') await drawAnn(pdf, np, a, conv, 0)
    } else {
      const page = pdf.getPage(i)
      const conv: Conv = (x, y) => { const [px, py] = vp.convertToPdfPoint(x, y); return { x: px, y: py } }
      for (const a of list) await drawAnn(pdf, page, a, conv, vp.rotation)
    }
    pj.cleanup()
  }
  pdf.setModificationDate(new Date())
  return pdf.save()
}
