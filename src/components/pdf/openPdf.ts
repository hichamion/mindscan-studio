import type { PDFDocumentProxy } from 'pdfjs-dist'
import { loadPdf, PdfPasswordError } from '@/services/pdf'
import { translate, type Lang } from '@/i18n'

export interface OpenedPdf { name: string; bytes: Uint8Array; doc: PDFDocumentProxy; encrypted: boolean }

/** Opens a PDF with PDF.js, asking for a password when needed (render-only tools can then read it). */
export async function openPdfFile(file: File, lang: Lang): Promise<OpenedPdf> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  try {
    return { name: file.name, bytes, doc: await loadPdf(bytes), encrypted: false }
  } catch (e) {
    if (!(e instanceof PdfPasswordError)) throw e
    for (let tries = 0; tries < 3; tries++) {
      const pw = window.prompt(`${file.name}\n${translate(lang, 'pdf.password')}`)
      if (pw == null) break
      try { return { name: file.name, bytes, doc: await loadPdf(bytes, pw), encrypted: true } } catch { /* retry */ }
    }
    throw e
  }
}
