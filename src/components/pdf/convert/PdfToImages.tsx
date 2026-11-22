import { useState } from 'react'
import { FileArchive, Images, Loader2 } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { Dropzone } from '@/components/ui/Dropzone'
import { Progress } from '@/components/ui/Progress'
import { Segmented } from '@/components/ui/Segmented'
import { renderPageNo } from '@/services/pdf'
import { baseName, canvasToBlob, downloadBlob, errorMessage } from '@/lib/utils'
import { openPdfFile, type OpenedPdf } from '../openPdf'
import { ResultCard, type ResultFile } from '../shared'
import { zipFiles } from '@/lib/zip'

export default function PdfToImages() {
  const { t, lang } = useI18n()
  const { toast } = useApp()
  const [pdf, setPdf] = useState<OpenedPdf | null>(null)
  const [fmt, setFmt] = useState<'png' | 'jpg'>('png')
  const [dpi, setDpi] = useState<'96' | '150' | '300'>('150')
  const [busy, setBusy] = useState<{ v: number; i: number } | null>(null)
  const [results, setResults] = useState<ResultFile[]>([])

  const open = async (files: File[]) => {
    const f = files[0]
    if (!f) return
    try { setPdf(await openPdfFile(f, lang)); setResults([]) } catch { toast(t('pdf.invalid', { name: f.name }), 'error') }
  }

  const run = async () => {
    if (!pdf) return
    const n = pdf.doc.numPages
    const out: ResultFile[] = []
    setBusy({ v: 0, i: 1 })
    try {
      for (let i = 1; i <= n; i++) {
        setBusy({ v: (i - 1) / n, i })
        const c = await renderPageNo(pdf.doc, i, { scale: Number(dpi) / 72 })
        const blob = await canvasToBlob(c, fmt === 'png' ? 'image/png' : 'image/jpeg', 0.92)
        out.push({ name: `${baseName(pdf.name)}_page-${String(i).padStart(String(n).length, '0')}.${fmt}`, blob })
        c.width = c.height = 0
      }
      setResults(out)
      if (out.length === 1) downloadBlob(out[0].blob, out[0].name)
      else { const z = await zipFiles(out, `${baseName(pdf.name)}_images`); downloadBlob(z.blob, z.name) }
    } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') } finally { setBusy(null) }
  }

  if (!pdf) return <Dropzone accept=".pdf,application/pdf" multiple={false} onFiles={(f) => void open(f)} hint={t('pdf.pdfHint')} />
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-end gap-5 p-5">
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium" dir="auto">{pdf.name}</div>
          <div className="text-xs text-slate-400">{t('common.pages', { n: pdf.doc.numPages })}</div>
        </div>
        <div><span className="label">{t('conv.format')}</span><Segmented value={fmt} onChange={setFmt} options={[{ value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }]} /></div>
        <div><span className="label">{t('conv.dpi')}</span><Segmented value={dpi} onChange={setDpi} options={[{ value: '96', label: '96 DPI' }, { value: '150', label: '150 DPI' }, { value: '300', label: '300 DPI' }]} /></div>
        <button className="btn-primary px-6" disabled={!!busy} onClick={() => void run()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Images size={16} />}{t('conv.convert')}</button>
        <button className="btn-ghost" onClick={() => { setPdf(null); setResults([]) }}>{t('common.startOver')}</button>
      </div>
      {busy && <Progress value={busy.v} label={t('conv.converting', { i: busy.i, n: pdf.doc.numPages })} />}
      {results.length > 0 && (
        <ResultCard files={results} onDownload={(f) => downloadBlob(f.blob, f.name)}
          extra={results.length > 1 && <button className="btn-outline mt-3" onClick={async () => { const z = await zipFiles(results, `${baseName(pdf.name)}_images`); downloadBlob(z.blob, z.name) }}><FileArchive size={16} />{t('conv.downloadZip')}</button>} />
      )}
    </div>
  )
}
