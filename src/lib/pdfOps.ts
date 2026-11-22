import { degrees, PDFDocument } from 'pdf-lib'

export interface PageRef { src: number; index: number; rotate: number }

/** Builds a new PDF from page references across one or more source PDFs. */
export async function assemblePdf(sources: Uint8Array[], refs: PageRef[], title?: string): Promise<Uint8Array> {
  const out = await PDFDocument.create()
  const loaded = new Map<number, PDFDocument>()
  for (const r of refs) {
    let src = loaded.get(r.src)
    if (!src) { src = await PDFDocument.load(sources[r.src], { ignoreEncryption: true }); loaded.set(r.src, src) }
    const [p] = await out.copyPages(src, [r.index])
    if (r.rotate) p.setRotation(degrees((((p.getRotation().angle + r.rotate) % 360) + 360) % 360))
    out.addPage(p)
  }
  if (title) out.setTitle(title)
  out.setCreator('MindScan Studio')
  return out.save()
}

/** Parses "1-3, 5, 8-" into 0-based inclusive ranges. Returns null when invalid. */
export function parseRanges(input: string, total: number): [number, number][] | null {
  const parts = input.replace(/[،؛;]/g, ',').split(',').map((s) => s.trim()).filter(Boolean)
  if (!parts.length) return null
  const out: [number, number][] = []
  for (const p of parts) {
    const m = p.match(/^(\d+)?\s*[-–]\s*(\d+)?$/) ?? p.match(/^(\d+)$/)
    if (!m) return null
    const a = m[1] ? parseInt(m[1], 10) : 1
    const b = p.includes('-') || p.includes('–') ? (m[2] ? parseInt(m[2], 10) : total) : a
    if (a < 1 || b < a || b > total) return null
    out.push([a - 1, b - 1])
  }
  return out
}
