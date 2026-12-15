import { useState } from 'react'
import { Copy, FileText, FileType2, Loader2, ScanText } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { Dropzone } from '@/components/ui/Dropzone'
import { Progress } from '@/components/ui/Progress'
import { Segmented } from '@/components/ui/Segmented'
import { extractPageText, renderPage } from '@/services/pdf'
import { OCR_LANGS, ocrImage, type OcrLang } from '@/services/ocr'
import { textToDocx } from '@/lib/docxBuild'
import { baseName, downloadBlob, errorMessage } from '@/lib/utils'
import { openPdfFile, type OpenedPdf } from '../openPdf'

type OcrMode = 'auto' | 'always' | 'never'
interface PageText { text: string; src: 'text' | 'ocr' }

export default function PdfToWord() {
  const { t, lang } = useI18n()
  const { toast } = useApp()
  const [pdf, setPdf] = useState<OpenedPdf | null>(null)
  const [mode, setMode] = useState<OcrMode>('auto')
  const [ocrLang, setOcrLang] = useState<OcrLang>('ara+eng')
  const [busy, setBusy] = useState<{ v: number; label: string } | null>(null)
  const [pages, setPages] = useState<PageText[] | null>(null)
  const [edited, setEdited] = useState('')

  const open = async (files: File[]) => {
    const f = files[0]
    if (!f) return
    try { setPdf(await openPdfFile(f, lang)); setPages(null) } catch { toast(t('pdf.invalid', { name: f.name }), 'error') }
  }

  const SEP = '\n\n──────\n\n'
  const run = async () => {
    if (!pdf) return
    const n = pdf.doc.numPages
    const out: PageText[] = []
    try {
      for (let i = 1; i <= n; i++) {
        setBusy({ v: (i - 1) / n, label: t('p2w.reading', { i, n }) })
        const page = await pdf.doc.getPage(i)
        let text = mode === 'always' ? '' : await extractPageText(page)
        let src: PageText['src'] = 'text'
        const meaningful = text.replace(/\s/g, '').length
        if (mode === 'always' || (mode === 'auto' && meaningful < 3)) {
          const canvas = await renderPage(page, { scale: 2.5 })
          text = await ocrImage(canvas, ocrLang, (p, status) => setBusy({ v: (i - 1 + p) / n, label: t('p2w.ocring', { i, n, status }) }), true)
          canvas.width = canvas.height = 0
          src = 'ocr'
        }
        page.cleanup()
        out.push({ text, src })
      }
      setPages(out)
      setEdited(out.map((p) => p.text).join(SEP))
    } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') } finally { setBusy(null) }
  }

  const currentPages = () => edited.split(SEP)
  const downloadDocx = async () => {
    if (!pdf) return
    try { downloadBlob(await textToDocx(currentPages(), baseName(pdf.name)), `${baseName(pdf.name)}.docx`) } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') }
  }

  if (!pdf) return <Dropzone accept=".pdf,application/pdf" multiple={false} onFiles={(f) => void open(f)} hint={t('pdf.pdfHint')} />
  return (
    <div className="space-y-4">
      <div className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="min-w-0 flex-1 truncate font-medium" dir="auto">{pdf.name}</span>
          <span className="chip">{t('common.pages', { n: pdf.doc.numPages })}</span>
          <button className="btn-ghost" onClick={() => { setPdf(null); setPages(null) }}>{t('common.startOver')}</button>
        </div>
        <div className="flex flex-wrap items-end gap-5">
          <div><span className="label">{t('p2w.ocrMode')}</span><Segmented value={mode} onChange={setMode} options={[{ value: 'auto', label: t('p2w.ocr.auto') }, { value: 'always', label: t('p2w.ocr.always') }, { value: 'never', label: t('p2w.ocr.never') }]} /></div>
          {mode !== 'never' && <div><span className="label">{t('p2w.lang')}</span><select className="input py-2" value={ocrLang} onChange={(e) => setOcrLang(e.target.value as OcrLang)}>{OCR_LANGS.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}</select></div>}
          <button className="btn-primary ms-auto px-6" disabled={!!busy} onClick={() => void run()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <ScanText size={16} />}{t('p2w.extract')}</button>
        </div>
        {mode !== 'never' && <p className="text-xs text-slate-500">{t('p2w.ocrNote')}</p>}
      </div>
      {busy && <Progress value={busy.v} label={busy.label} />}
      {pages && (
        <div className="card space-y-3 p-5">
          <div className="flex flex-wrap gap-1.5">
            {pages.map((p, i) => <span key={i} className={p.src === 'ocr' ? 'chip bg-violet-500/15 text-violet-700 dark:text-violet-300' : 'chip'}>{t('p2w.pageSource', { n: i + 1, src: t(p.src === 'ocr' ? 'p2w.src.ocr' : 'p2w.src.text') })}</span>)}
          </div>
          <label className="block">
            <span className="label">{t('p2w.preview')}</span>
            <textarea className="input min-h-[360px] font-[inherit] leading-relaxed" dir="auto" value={edited} onChange={(e) => setEdited(e.target.value)} placeholder={t('p2w.empty')} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => void downloadDocx()}><FileType2 size={16} />{t('p2w.docx')}</button>
            <button className="btn-outline" onClick={() => downloadBlob(currentPages().join('\n\n\f'), `${baseName(pdf.name)}.txt`, 'text/plain;charset=utf-8')}><FileText size={16} />{t('p2w.txt')}</button>
            <button className="btn-ghost" onClick={() => { void navigator.clipboard?.writeText(currentPages().join('\n\n')); toast(t('common.copied'), 'success') }}><Copy size={16} />{t('common.copy')}</button>
          </div>
        </div>
      )}
    </div>
  )
}
