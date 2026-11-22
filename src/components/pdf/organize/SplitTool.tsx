import { useMemo, useState } from 'react'
import { FileArchive, Loader2, Scissors } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { Dropzone } from '@/components/ui/Dropzone'
import { Progress } from '@/components/ui/Progress'
import { Segmented } from '@/components/ui/Segmented'
import { assemblePdf, parseRanges } from '@/lib/pdfOps'
import { baseName, downloadBlob, errorMessage, formatBytes } from '@/lib/utils'
import { openPdfFile, type OpenedPdf } from '../openPdf'
import { ResultCard, type ResultFile } from '../shared'

type Mode = 'ranges' | 'every' | 'all'

export async function zipFiles(files: ResultFile[], name: string): Promise<ResultFile> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  for (const f of files) zip.file(f.name, f.blob)
  return { name: `${name}.zip`, blob: await zip.generateAsync({ type: 'blob', compression: 'STORE' }) }
}

export default function SplitTool() {
  const { t, lang } = useI18n()
  const { toast } = useApp()
  const [pdf, setPdf] = useState<OpenedPdf | null>(null)
  const [size, setSize] = useState(0)
  const [mode, setMode] = useState<Mode>('ranges')
  const [ranges, setRanges] = useState('')
  const [every, setEvery] = useState(1)
  const [busy, setBusy] = useState<number | null>(null)
  const [results, setResults] = useState<ResultFile[]>([])

  const total = pdf?.doc.numPages ?? 0
  const groups = useMemo<[number, number][] | null>(() => {
    if (!total) return null
    if (mode === 'all') return Array.from({ length: total }, (_, i) => [i, i])
    if (mode === 'every') {
      const n = Math.max(1, every)
      return Array.from({ length: Math.ceil(total / n) }, (_, i) => [i * n, Math.min(total - 1, i * n + n - 1)])
    }
    return parseRanges(ranges, total)
  }, [mode, ranges, every, total])

  const open = async (files: File[]) => {
    const f = files[0]
    if (!f) return
    try {
      const o = await openPdfFile(f, lang)
      if (o.encrypted) throw new Error('encrypted')
      setPdf(o); setSize(f.size); setResults([])
      setRanges(o.doc.numPages > 1 ? `1-${Math.ceil(o.doc.numPages / 2)}, ${Math.ceil(o.doc.numPages / 2) + 1}-${o.doc.numPages}` : '1')
    } catch { toast(t('pdf.invalid', { name: f.name }), 'error') }
  }

  const run = async () => {
    if (!pdf || !groups) return
    setBusy(0)
    try {
      const out: ResultFile[] = []
      const base = baseName(pdf.name)
      for (let g = 0; g < groups.length; g++) {
        const [a, b] = groups[g]
        const refs = Array.from({ length: b - a + 1 }, (_, i) => ({ src: 0, index: a + i, rotate: 0 }))
        const bytes = await assemblePdf([pdf.bytes], refs)
        out.push({ name: `${base}_${a === b ? `p${a + 1}` : `p${a + 1}-${b + 1}`}.pdf`, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }) })
        setBusy((g + 1) / groups.length)
      }
      setResults(out)
      if (out.length === 1) downloadBlob(out[0].blob, out[0].name)
      else { const z = await zipFiles(out, `${base}_split`); downloadBlob(z.blob, z.name) }
    } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') } finally { setBusy(null) }
  }

  if (!pdf) return <Dropzone accept=".pdf,application/pdf" multiple={false} onFiles={(f) => void open(f)} hint={t('pdf.pdfHint')} />

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <span className="min-w-0 flex-1 truncate font-medium" dir="auto">{pdf.name}</span>
        <span className="chip">{t('common.pages', { n: total })} · {formatBytes(size)}</span>
        <button className="btn-ghost" onClick={() => { setPdf(null); setResults([]) }}>{t('common.startOver')}</button>
      </div>
      <div className="card space-y-4 p-5">
        <div>
          <span className="label">{t('split.mode')}</span>
          <Segmented value={mode} onChange={setMode} options={[{ value: 'ranges', label: t('split.ranges') }, { value: 'every', label: t('split.every') }, { value: 'all', label: t('split.all') }]} />
        </div>
        {mode === 'ranges' && (
          <label className="block">
            <input className="input font-mono" dir="ltr" value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder={t('split.rangesPh')} />
            <span className="mt-1 block text-xs text-slate-500">{groups ? t('split.rangesHelp') : <span className="text-rose-500">{t('split.badRange')}</span>}</span>
          </label>
        )}
        {mode === 'every' && (
          <label className="block max-w-xs"><span className="label">{t('split.n')}</span><input className="input" type="number" min={1} max={total} value={every} onChange={(e) => setEvery(Math.max(1, Number(e.target.value) || 1))} /></label>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {groups && <span className="chip">{t('split.willCreate', { n: groups.length })}</span>}
          <button className="btn-primary ms-auto px-6" disabled={!groups || busy != null} onClick={() => void run()}>{busy != null ? <Loader2 size={16} className="animate-spin" /> : <Scissors size={16} />}{t('split.run')}</button>
        </div>
      </div>
      {busy != null && <Progress value={busy} label={t('common.processing')} />}
      {results.length > 0 && (
        <ResultCard files={results} onDownload={(f) => downloadBlob(f.blob, f.name)}
          extra={results.length > 1 && <button className="btn-outline mt-3" onClick={async () => { const z = await zipFiles(results, `${baseName(pdf.name)}_split`); downloadBlob(z.blob, z.name) }}><FileArchive size={16} />{t('split.zip')}</button>} />
      )}
    </div>
  )
}
