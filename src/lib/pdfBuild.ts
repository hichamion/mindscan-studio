import { PDFDocument } from 'pdf-lib'

export type PageSize = 'fit' | 'a4' | 'letter'
export type Orientation = 'auto' | 'portrait' | 'landscape'
export type Margin = 'none' | 'small' | 'large'
export interface ImageInput {
  bytes: Uint8Array; kind: 'jpg' | 'png'; width: number; height: number
  /** Optional invisible text page (from OCR) drawn over the image so the PDF is searchable. */
  textLayer?: Uint8Array | null
}
export interface PageOpts { pageSize: PageSize; orientation: Orientation; margin: Margin; title?: string }

const SIZES = { a4: [595.28, 841.89], letter: [612, 792] } as const
const MARGINS = { none: 0, small: 20, large: 48 }

export async function imagesToPdf(images: ImageInput[], opts: PageOpts): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  if (opts.title) pdf.setTitle(opts.title)
  pdf.setCreator('MindScan Studio')
  pdf.setProducer('MindScan Studio (pdf-lib)')
  const m = MARGINS[opts.margin]
  for (const im of images) {
    const img = im.kind === 'png' ? await pdf.embedPng(im.bytes) : await pdf.embedJpg(im.bytes)
    const landscapeImg = im.width > im.height
    let pw: number, ph: number
    if (opts.pageSize === 'fit') {
      // normalise so the long side matches A4's long side, keeping the aspect ratio
      const k = 841.89 / Math.max(im.width, im.height)
      pw = im.width * k + m * 2
      ph = im.height * k + m * 2
    } else {
      const [a, b] = SIZES[opts.pageSize]
      const land = opts.orientation === 'landscape' || (opts.orientation === 'auto' && landscapeImg)
      pw = land ? b : a
      ph = land ? a : b
    }
    const page = pdf.addPage([pw, ph])
    const aw = pw - m * 2, ah = ph - m * 2
    const s = Math.min(aw / im.width, ah / im.height)
    const w = im.width * s, h = im.height * s
    page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h })
    if (im.textLayer) {
      const [layer] = await pdf.embedPdf(im.textLayer, [0])
      page.drawPage(layer, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h })
    }
  }
  return pdf.save()
}

export async function canvasToImageInput(c: HTMLCanvasElement, quality = 0.85, kind: 'jpg' | 'png' = 'jpg'): Promise<ImageInput> {
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), kind === 'png' ? 'image/png' : 'image/jpeg', quality))
  return { bytes: new Uint8Array(await blob.arrayBuffer()), kind, width: c.width, height: c.height }
}
