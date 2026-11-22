import { useEffect, useRef, useState } from 'react'
import { FileDown, Loader2, Printer, Eye } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { Dropzone } from '@/components/ui/Dropzone'
import { Progress } from '@/components/ui/Progress'
import { PDFDocument } from 'pdf-lib'
import { baseName, canvasToBlob, downloadBlob, errorMessage } from '@/lib/utils'
import { makeCanvas } from '@/lib/imaging'
import { ResultCard, type ResultFile } from '../shared'

const AR = /[؀-ۿ]/g
const LAT = /[A-Za-z]/g

const PAPER_CSS = `
.ms-paper { width: 650px; color: #0f172a; background: #fff; font-family: Inter, Cairo, Tajawal, Arial, sans-serif; font-size: 15px; line-height: 1.7; word-wrap: break-word; }
.ms-paper[dir=rtl] { font-family: Cairo, Tajawal, Inter, Arial, sans-serif; }
.ms-paper h1 { font-size: 28px; line-height: 1.3; margin: 0 0 14px; font-weight: 700; }
.ms-paper h2 { font-size: 22px; line-height: 1.35; margin: 22px 0 10px; font-weight: 700; }
.ms-paper h3 { font-size: 18px; margin: 18px 0 8px; font-weight: 600; }
.ms-paper h4, .ms-paper h5, .ms-paper h6 { font-size: 16px; margin: 14px 0 6px; font-weight: 600; }
.ms-paper p { margin: 0 0 12px; }
.ms-paper ul, .ms-paper ol { margin: 0 0 12px; padding-inline-start: 26px; }
.ms-paper li { margin: 2px 0; }
.ms-paper blockquote { margin: 0 0 12px; padding: 6px 14px; border-inline-start: 4px solid #5eead4; background: #f0fdfa; color: #334155; }
.ms-paper code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 13px; background: #f1f5f9; padding: 1px 4px; border-radius: 4px; }
.ms-paper pre { background: #0f172a; color: #e2e8f0; padding: 12px 14px; border-radius: 8px; overflow: hidden; white-space: pre-wrap; direction: ltr; text-align: left; }
.ms-paper pre code { background: none; color: inherit; padding: 0; }
.ms-paper table { border-collapse: collapse; width: 100%; margin: 0 0 14px; font-size: 14px; }
.ms-paper th, .ms-paper td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: top; text-align: start; }
.ms-paper th { background: #f1f5f9; }
.ms-paper img { max-width: 100%; height: auto; }
.ms-paper a { color: #0e7490; }
.ms-paper hr { border: 0; border-top: 1px solid #cbd5e1; margin: 18px 0; }
`

async function toHtml(file: File): Promise<{ html: string; warnings: number }> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.docx')) {
    const mammoth = await import('mammoth')
    const r = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })
    return { html: r.value, warnings: r.messages.filter((m) => m.type === 'warning').length }
  }
  const text = await file.text()
  if (name.endsWith('.html') || name.endsWith('.htm')) {
    const body = text.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? text
    return { html: body, warnings: 0 }
  }
  return { html: await mdToHtml(text), warnings: 0 }
}

async function mdToHtml(md: string) {
  const { marked } = await import('marked')
  return marked.parse(md, { gfm: true, breaks: false }) as string
}

async function sanitize(html: string) {
  const { default: DOMPurify } = await import('dompurify')
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true }, FORBID_TAGS: ['style', 'script', 'iframe', 'form', 'input'] })
}

/** Adds dir="auto" to text blocks so mixed Arabic/English paragraphs each get the right direction. */
function directionalize(root: HTMLElement) {
  root.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, td, th, blockquote, dd, dt, figcaption').forEach((el) => { if (!el.getAttribute('dir')) el.setAttribute('dir', 'auto') })
  const text = root.textContent ?? ''
  const ar = text.match(AR)?.length ?? 0
  const la = text.match(LAT)?.length ?? 0
  root.setAttribute('dir', ar > la ? 'rtl' : 'ltr')
  root.querySelectorAll('a').forEach((a) => { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noreferrer') })
}

/** Finds a whitespace row close above `y` so lines of text are not cut in half. */
function findBreak(ctx: CanvasRenderingContext2D, width: number, y: number, maxBack: number) {
  const h = Math.min(maxBack, y)
  const data = ctx.getImageData(0, y - h, width, h).data
  for (let row = h - 1; row >= 0; row--) {
    let blank = true
    for (let x = 0; x < width; x += 2) {
      const i = (row * width + x) * 4
      if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) { blank = false; break }
    }
    if (blank) return y - h + row
  }
  return y
}

export default function DocToPdf() {
  const { t } = useI18n()
  const { toast } = useApp()
  const [html, setHtml] = useState<string | null>(null)
  const [name, setName] = useState('document')
  const [paste, setPaste] = useState('')
  const [busy, setBusy] = useState<number | null>(null)
  const [result, setResult] = useState<ResultFile | null>(null)
  const paper = useRef<HTMLDivElement>(null)

  useEffect(() => { if (paper.current && html != null) directionalize(paper.current) }, [html])

  const load = async (files: File[]) => {
    const f = files[0]
    if (!f) return
    try {
      const r = await toHtml(f)
      setHtml(await sanitize(r.html)); setName(baseName(f.name)); setResult(null)
      if (r.warnings) toast(t('w2p.warnings', { n: r.warnings }))
    } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') }
  }

  const fromPaste = async () => { setHtml(await sanitize(await mdToHtml(paste))); setName('document'); setResult(null) }

  const makePdf = async () => {
    const el = paper.current
    if (!el) return
    setBusy(0)
    try {
      const { snapdom } = await import('@zumer/snapdom')
      await document.fonts?.ready
      const SCALE = 2.4
      const snap = await snapdom(el, { scale: SCALE, backgroundColor: '#ffffff', embedFonts: true })
      const full = await snap.toCanvas()
      setBusy(0.3)
      const ctx = full.getContext('2d', { willReadFrequently: true })!
      // A4 with 20mm margins => content box 170 x 257 mm; paper is 650 CSS px wide
      const pageH = Math.round(full.width * (257 / 170))
      const pdf = await PDFDocument.create()
      pdf.setTitle(name); pdf.setCreator('MindScan Studio')
      const MM = 72 / 25.4
      let y = 0
      while (y < full.height - 4) {
        let end = Math.min(full.height, y + pageH)
        if (end < full.height) end = findBreak(ctx, full.width, end, Math.round(pageH * 0.15))
        if (end <= y + 10) end = Math.min(full.height, y + pageH)
        const slice = makeCanvas(full.width, end - y)
        const sctx = slice.getContext('2d')!
        sctx.fillStyle = '#fff'; sctx.fillRect(0, 0, slice.width, slice.height)
        sctx.drawImage(full, 0, y, full.width, end - y, 0, 0, full.width, end - y)
        const jpg = await pdf.embedJpg(await (await canvasToBlob(slice, 'image/jpeg', 0.9)).arrayBuffer())
        const page = pdf.addPage([595.28, 841.89])
        const w = 170 * MM, h = (slice.height / slice.width) * w
        page.drawImage(jpg, { x: 20 * MM, y: 841.89 - 20 * MM - h, width: w, height: h })
        y = end
        setBusy(Math.min(0.95, 0.3 + (y / full.height) * 0.65))
      }
      const bytes = await pdf.save()
      const file = { name: `${name}.pdf`, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }) }
      setResult(file)
      downloadBlob(file.blob, file.name)
    } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') } finally { setBusy(null) }
  }

  const print = () => {
    const el = paper.current
    if (!el) return
    const iframe = document.createElement('iframe')
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
    document.body.appendChild(iframe)
    const d = iframe.contentDocument!
    d.open()
    d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${name.replace(/[<>&"]/g, '')}</title>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&family=Inter:wght@400;600;700&display=swap">
      <style>@page { size: A4; margin: 20mm; } body { margin: 0; } ${PAPER_CSS} .ms-paper { width: auto; }</style></head>
      <body><div class="ms-paper" dir="${el.getAttribute('dir') ?? 'auto'}">${el.innerHTML}</div></body></html>`)
    d.close()
    const go = () => { iframe.contentWindow?.focus(); iframe.contentWindow?.print(); setTimeout(() => iframe.remove(), 60_000) }
    const fonts = (d as Document & { fonts?: FontFaceSet }).fonts
    setTimeout(() => { if (fonts) void fonts.ready.then(go); else go() }, 400)
  }

  return (
    <div className="space-y-4">
      <style>{PAPER_CSS}</style>
      <div className="grid gap-4 md:grid-cols-2">
        <Dropzone accept=".docx,.md,.markdown,.html,.htm,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/html,text/plain" multiple={false} onFiles={(f) => void load(f)} hint={t('w2p.hint')} compact={html != null} />
        <div className="card flex flex-col gap-2 p-3">
          <textarea className="input min-h-[110px] flex-1 font-mono text-xs" dir="auto" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={t('w2p.paste')} />
          <button className="btn-outline self-end" disabled={!paste.trim()} onClick={() => void fromPaste()}><Eye size={15} />{t('w2p.render')}</button>
        </div>
      </div>
      {html != null && (
        <>
          <div className="card flex flex-wrap items-end gap-3 p-4">
            <label className="min-w-[200px] flex-1"><span className="label">{t('common.filename')}</span><input className="input" dir="auto" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <button className="btn-outline" onClick={print}><Printer size={16} />{t('w2p.print')}</button>
            <button className="btn-primary px-6" disabled={busy != null} onClick={() => void makePdf()}>{busy != null ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />}{t('w2p.pdf')}</button>
          </div>
          <p className="text-xs text-slate-500">{t('w2p.note')}</p>
          {busy != null && <Progress value={busy} label={t('pdf.creating')} />}
          {result && <ResultCard files={[result]} onDownload={(f) => downloadBlob(f.blob, f.name)} />}
          <div className="overflow-x-auto rounded-2xl bg-slate-200/60 p-4 dark:bg-slate-900/60 sm:p-8">
            <div className="mx-auto w-fit bg-white p-[60px] shadow-xl">
              <div ref={paper} className="ms-paper" dangerouslySetInnerHTML={{ __html: html }} />
            </div>
          </div>
        </>
      )}
    </div>
  )
}
