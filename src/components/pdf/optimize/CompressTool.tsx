import { useState } from 'react'
import { FileArchive, Loader2, AlertTriangle } from 'lucide-react'
import { PDFDocument } from 'pdf-lib'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { Dropzone } from '@/components/ui/Dropzone'
import { Progress } from '@/components/ui/Progress'
import { renderPage } from '@/services/pdf'
import { baseName, canvasToBlob, cn, downloadBlob, errorMessage, formatBytes } from '@/lib/utils'
import { openPdfFile, type OpenedPdf } from '../openPdf'
import { ResultCard, type ResultFile } from '../shared'

type Level = 'lossless' | 'high' | 'medium' | 'low'
// dpi and JPEG quality for re-encoded page rasters
const PRESETS: Record<Exclude<Level, 'lossless'>, { dpi: number; q: number; gray?: boolean }> = {
  high: { dpi: 150, q: 0.8 },
  medium: { dpi: 110, q: 0.62 },
  low: { dpi: 80, q: 0.45 },
}

export default function CompressTool() {
  const { t, lang } = useI18n()
  const { toast } = useApp()
  const [pdf, setPdf] = useState<OpenedPdf | null>(null)
  const [size, setSize] = useState(0)
  const [level, setLevel] = useState<Level>('medium')
  const [busy, setBusy] = useState<{ v: number; i: number } | null>(null)
  const [result, setResult] = useState<ResultFile | null>(null)

  const open = async (files: File[]) => {
    const f = files[0]
    if (!f) return
    try { setPdf(await openPdfFile(f, lang)); setSize(f.size); setResult(null) } catch { toast(t('pdf.invalid', { name: f.name }), 'error') }
  }

  const run = async () => {
    if (!pdf) return
    const n = pdf.doc.numPages
    setBusy({ v: 0, i: 1 })
    setResult(null)
    try {
      let bytes: Uint8Array
      if (level === 'lossless') {
        if (pdf.encrypted) throw new Error('Encrypted PDFs can only be compressed with a lossy level')
        const doc = await PDFDocument.load(pdf.bytes, { ignoreEncryption: true, updateMetadata: false })
        bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false })
      } else {
        const p = PRESETS[level]
        const out = await PDFDocument.create()
        out.setCreator('MindScan Studio')
        for (let i = 1; i <= n; i++) {
          setBusy({ v: (i - 1) / n, i })
          const page = await pdf.doc.getPage(i)
          const vp = page.getViewport({ scale: 1 })
          const canvas = await renderPage(page, { scale: p.dpi / 72 })
          const blob = await canvasToBlob(canvas, 'image/jpeg', p.q)
          const img = await out.embedJpg(await blob.arrayBuffer())
          const np = out.addPage([vp.width, vp.height])
          np.drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height })
          canvas.width = canvas.height = 0
          page.cleanup()
        }
        bytes = await out.save({ useObjectStreams: true })
      }
      setResult({ name: `${baseName(pdf.name)}-compressed.pdf`, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }) })
    } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') } finally { setBusy(null) }
  }

  if (!pdf) return <Dropzone accept=".pdf,application/pdf" multiple={false} onFiles={(f) => void open(f)} hint={t('pdf.pdfHint')} />
  const levels: { id: Level; label: string; sub: string }[] = [
    { id: 'lossless', label: t('cmp.lossless'), sub: '' },
    { id: 'high', label: t('cmp.high'), sub: '150 DPI' },
    { id: 'medium', label: t('cmp.medium'), sub: '110 DPI' },
    { id: 'low', label: t('cmp.low'), sub: '80 DPI' },
  ]
  const bigger = result && result.blob.size >= size

  return (
    <div className="space-y-4">
      <div className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="min-w-0 flex-1 truncate font-medium" dir="auto">{pdf.name}</span>
          <span className="chip">{t('common.pages', { n: pdf.doc.numPages })} · {formatBytes(size)}</span>
          <button className="btn-ghost" onClick={() => { setPdf(null); setResult(null) }}>{t('common.startOver')}</button>
        </div>
        <div>
          <span className="label">{t('cmp.level')}</span>
          <div className="grid gap-2 sm:grid-cols-4">
            {levels.map((l) => (
              <button key={l.id} onClick={() => { setLevel(l.id); setResult(null) }}
                className={cn('rounded-2xl border-2 p-3 text-start transition', level === l.id ? 'border-brand-500 bg-brand-500/10' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700')}>
                <div className="text-sm font-semibold">{l.label}</div>
                {l.sub && <div className="text-xs text-slate-500">{l.sub}</div>}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">{t('cmp.note')}</p>
        </div>
        <button className="btn-primary px-6" disabled={!!busy} onClick={() => void run()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <FileArchive size={16} />}{t('cmp.run')}</button>
      </div>
      {busy && <Progress value={busy.v} label={t('conv.converting', { i: busy.i, n: pdf.doc.numPages })} />}
      {result && (
        <ResultCard files={[result]} before={size} onDownload={(f) => downloadBlob(f.blob, f.name)}
          extra={bigger && <p className="mt-3 flex items-center gap-2 text-sm text-amber-600 dark:text-amber-400"><AlertTriangle size={16} />{t('cmp.bigger')}</p>} />
      )}
    </div>
  )
}
