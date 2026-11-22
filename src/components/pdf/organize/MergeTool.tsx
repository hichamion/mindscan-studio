import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Combine, FileText, Loader2, X } from 'lucide-react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { Dropzone } from '@/components/ui/Dropzone'
import { Progress } from '@/components/ui/Progress'
import { assemblePdf } from '@/lib/pdfOps'
import { downloadBlob, errorMessage, formatBytes, moveItem, uid } from '@/lib/utils'
import { openPdfFile } from '../openPdf'
import { DragHandle, ResultCard, SortableGrid, type ResultFile } from '../shared'
import { useThumbnails } from '../useThumbnails'

interface Entry { key: string; name: string; size: number; bytes: Uint8Array; doc: PDFDocumentProxy }

export default function MergeTool() {
  const { t, lang } = useI18n()
  const { toast } = useApp()
  const [files, setFiles] = useState<Entry[]>([])
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ResultFile | null>(null)
  const [name, setName] = useState('merged')

  const wanted = useMemo(() => files.map((f) => ({ id: f.key, doc: f.doc, page: 0 })), [files])
  const thumbs = useThumbnails(wanted, 180)
  const thumbOf = (key: string) => thumbs[`${key}:0`]

  const add = async (fs: File[]) => {
    const add: Entry[] = []
    for (const f of fs) {
      try {
        const o = await openPdfFile(f, lang)
        if (o.encrypted) throw new Error('encrypted')
        add.push({ key: uid(), name: f.name, size: f.size, bytes: o.bytes, doc: o.doc })
      } catch { toast(t('pdf.invalid', { name: f.name }), 'error') }
    }
    setFiles((x) => [...x, ...add]); setResult(null)
  }

  const merge = async () => {
    if (files.length < 2) { toast(t('merge.need2')); return }
    setBusy(true)
    try {
      const refs = files.flatMap((f, src) => Array.from({ length: f.doc.numPages }, (_, index) => ({ src, index, rotate: 0 })))
      const out = await assemblePdf(files.map((f) => f.bytes), refs, name)
      const file = { name: `${name || 'merged'}.pdf`, blob: new Blob([out as BlobPart], { type: 'application/pdf' }) }
      setResult(file)
      downloadBlob(file.blob, file.name)
    } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') } finally { setBusy(false) }
  }

  const reorder = (a: number, b: number) => { setFiles((x) => moveItem(x, a, b)); setResult(null) }

  return (
    <div className="space-y-4">
      {!files.length && <p className="text-sm text-slate-500 dark:text-slate-400">{t('merge.empty')}</p>}
      <Dropzone accept=".pdf,application/pdf" onFiles={(f) => void add(f)} hint={t('pdf.pdfHint')} compact={files.length > 0} />
      {files.length > 0 && (
        <>
          <SortableGrid
            items={files}
            getKey={(f) => f.key}
            onReorder={reorder}
            className="lg:grid-cols-4 xl:grid-cols-5"
            render={(f, i) => (
              <div className="card p-3">
                <div className="mb-2 flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-900">
                  {thumbOf(f.key) ? <img src={thumbOf(f.key)} alt="" draggable={false} className="max-h-full max-w-full shadow" /> : <FileText className="text-slate-300" size={36} />}
                </div>
                <div className="flex items-start gap-1.5">
                  <DragHandle />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium" dir="auto" title={f.name}>{i + 1}. {f.name}</div>
                    <div className="text-xs text-slate-400">{t('common.pages', { n: f.doc.numPages })} · {formatBytes(f.size)}</div>
                  </div>
                </div>
                <div className="mt-2 flex justify-end gap-1">
                  <button className="rounded p-1 hover:bg-slate-900/5 disabled:opacity-30 dark:hover:bg-white/10" disabled={i === 0} title={t('common.moveUp')} onClick={() => reorder(i, i - 1)}><ArrowUp size={14} /></button>
                  <button className="rounded p-1 hover:bg-slate-900/5 disabled:opacity-30 dark:hover:bg-white/10" disabled={i === files.length - 1} title={t('common.moveDown')} onClick={() => reorder(i, i + 1)}><ArrowDown size={14} /></button>
                  <button className="rounded p-1 text-rose-500 hover:bg-rose-500/10" title={t('common.remove')} onClick={() => setFiles((x) => x.filter((y) => y.key !== f.key))}><X size={14} /></button>
                </div>
              </div>
            )}
          />
          <div className="card flex flex-wrap items-end gap-3 p-4">
            <label className="min-w-[200px] flex-1"><span className="label">{t('common.filename')}</span><input className="input" dir="auto" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <span className="chip">{t('common.pages', { n: files.reduce((s, f) => s + f.doc.numPages, 0) })}</span>
            <button className="btn-primary px-6 py-2.5" disabled={busy || files.length < 2} onClick={() => void merge()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Combine size={16} />}{t('merge.run')}</button>
          </div>
          {busy && <Progress value={null} label={t('merge.merging')} />}
          {result && <ResultCard files={[result]} onDownload={(x) => downloadBlob(x.blob, x.name)} />}
        </>
      )}
    </div>
  )
}
