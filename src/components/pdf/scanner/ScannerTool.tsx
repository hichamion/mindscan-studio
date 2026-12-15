import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, Copy, FileText, FolderOpen, ImagePlus, Loader2, Plus, RotateCcw, RotateCw, ScanSearch, ScanText, Share2, Trash2, Maximize, Save, Wand2 } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { Dropzone } from '@/components/ui/Dropzone'
import { Progress } from '@/components/ui/Progress'
import { Segmented } from '@/components/ui/Segmented'
import { Slider } from '@/components/ui/Slider'
import { SortableGrid, PageLayoutOptions, ResultCard, type LayoutOpts, type ResultFile } from '../shared'
import { CameraCapture } from './CameraCapture'
import { CropEditor } from './CropEditor'
import { FULL_QUAD, detectDocument, imageToCanvas, processScan, type Quad, type ScanFilter } from '@/lib/imaging'
import { canvasToImageInput, imagesToPdf } from '@/lib/pdfBuild'
import { OCR_LANGS, ocrTextLayer, type OcrLang } from '@/services/ocr'
import { putFile, requestPersistence, shareBlob } from '@/services/files'
import { prefs } from '@/services/storage'
import { cn, downloadBlob, errorMessage, loadImage, moveItem, safeFileName, baseName, uid } from '@/lib/utils'

interface ScanPage {
  id: string
  source: HTMLCanvasElement
  quad: Quad
  filter: ScanFilter
  brightness: number
  contrast: number
  rotation: number
  thumb?: string
}

const QUALITY = { low: { side: 1400, q: 0.6 }, medium: { side: 2000, q: 0.78 }, high: { side: 2800, q: 0.9 } }
const INSET: Quad = [{ x: 0.03, y: 0.03 }, { x: 0.97, y: 0.03 }, { x: 0.97, y: 0.97 }, { x: 0.03, y: 0.97 }]

function makePage(src: HTMLCanvasElement): ScanPage {
  const source = imageToCanvas(src, 3000)
  return { id: uid(), source, quad: detectDocument(source) ?? INSET, filter: 'magic', brightness: 0, contrast: 0, rotation: 0 }
}

export default function ScannerTool() {
  const { t } = useI18n()
  const { toast } = useApp()
  const [pages, setPages] = useState<ScanPage[]>([])
  const [sel, setSel] = useState<string | null>(null)
  const [camera, setCamera] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const [layout, setLayout] = useState<LayoutOpts>({ pageSize: 'a4', orientation: 'auto', margin: 'none' })
  const [quality, setQuality] = useState<'low' | 'medium' | 'high'>('medium')
  const [name, setName] = useState(() => `Scan ${new Date().toISOString().slice(0, 10)}`)
  const [busy, setBusy] = useState<number | null>(null)
  const [busyLabel, setBusyLabel] = useState('')
  const [searchable, setSearchable] = useState(() => prefs.get('scan.ocr') === '1')
  const [ocrLang, setOcrLang] = useState<OcrLang>(() => OCR_LANGS.find((o) => o.value === prefs.get('scan.ocrLang'))?.value ?? 'ara+eng')
  const [scanText, setScanText] = useState<string | null>(null)
  const [result, setResult] = useState<ResultFile | null>(null)
  const uploadRef = useRef<HTMLInputElement>(null)

  const page = pages.find((p) => p.id === sel) ?? null
  const update = useCallback((id: string, patch: Partial<ScanPage>) => {
    setPages((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch, thumb: patch.thumb ?? (Object.keys(patch).some((k) => k !== 'thumb') ? undefined : p.thumb) } : p)))
    setResult(null)
  }, [])

  const addCanvases = useCallback((cs: HTMLCanvasElement[]) => {
    const np = cs.map(makePage)
    setPages((ps) => [...ps, ...np])
    setSel((s) => s ?? np[0]?.id ?? null)
    setResult(null)
  }, [])

  const addFiles = async (files: File[]) => {
    const cs: HTMLCanvasElement[] = []
    for (const f of files) {
      try {
        const url = URL.createObjectURL(f)
        const img = await loadImage(url)
        cs.push(imageToCanvas(img, 3000))
        URL.revokeObjectURL(url)
      } catch { toast(t('common.error', { msg: f.name }), 'error') }
    }
    addCanvases(cs)
  }

  // regenerate thumbnails lazily
  useEffect(() => {
    const todo = pages.find((p) => !p.thumb)
    if (!todo) return
    const h = window.setTimeout(() => {
      const c = processScan(todo.source, todo.quad, todo, todo.rotation, 360)
      update(todo.id, { thumb: c.toDataURL('image/jpeg', 0.7) })
    }, 60)
    return () => window.clearTimeout(h)
  }, [pages, update])

  // live preview of the selected page
  useEffect(() => {
    if (!page) { setPreview(null); return }
    const h = window.setTimeout(() => {
      setPreview(processScan(page.source, page.quad, page, page.rotation, 1000).toDataURL('image/jpeg', 0.85))
    }, 180)
    return () => window.clearTimeout(h)
  }, [page])

  const exportPdf = async () => {
    setBusy(0)
    setBusyLabel(t('pdf.creating'))
    setResult(null)
    setScanText(null)
    try {
      const q = QUALITY[quality]
      const imgs = []
      const texts: string[] = []
      const n = pages.length
      for (let i = 0; i < n; i++) {
        const p = pages[i]
        const c = processScan(p.source, p.quad, p, p.rotation, q.side)
        const input = await canvasToImageInput(c, q.q, 'jpg')
        if (searchable) {
          // OCR a straightened, unfiltered copy so the text layer matches the page exactly
          const forOcr = processScan(p.source, p.quad, { filter: 'original', brightness: 0, contrast: 0 }, p.rotation, 2400)
          const layer = await ocrTextLayer(forOcr, ocrLang, (v, status) => { setBusy((i + v) / (n + 1)); setBusyLabel(t('scan.ocrPage', { i: i + 1, n, status })) })
          input.textLayer = layer.pdf
          texts.push(layer.text)
        }
        imgs.push(input)
        setBusy((i + 1) / (n + 1))
        await new Promise((r) => setTimeout(r, 0))
      }
      if (searchable) setScanText(texts.join('\n\n──────\n\n'))
      const bytes = await imagesToPdf(imgs, { ...layout, title: name })
      const file = { name: `${safeFileName(name || 'scan')}.pdf`, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }) }
      // keep a copy in "My files" (on this device) so the scan is never lost
      const first = pages[0]
      const thumb = processScan(first.source, first.quad, first, first.rotation, 320).toDataURL('image/jpeg', 0.7)
      const now = Date.now()
      requestPersistence()
      await putFile({ id: uid(), name: file.name, type: 'application/pdf', size: file.blob.size, blob: file.blob, thumb, pages: n, text: searchable ? texts.join('\n\n') : undefined, source: 'scan', createdAt: now, updatedAt: now })
      setResult(file)
      toast(t('files.saved'), 'success')
    } catch (e) {
      toast(t('common.error', { msg: errorMessage(e) }), 'error')
    } finally { setBusy(null) }
  }

  const filters: { value: ScanFilter; label: string }[] = [
    { value: 'original', label: t('scan.filter.original') },
    { value: 'magic', label: t('scan.filter.magic') },
    { value: 'bw', label: t('scan.filter.bw') },
    { value: 'gray', label: t('scan.filter.gray') },
  ]

  const actions = (
    <div className="flex flex-wrap gap-2">
      <button className="btn-primary" onClick={() => setCamera(true)}><Camera size={17} />{t('scan.camera')}</button>
      <button className="btn-outline" onClick={() => uploadRef.current?.click()}><ImagePlus size={17} />{t('scan.upload')}</button>
      <input ref={uploadRef} type="file" accept="image/*" multiple hidden onChange={(e) => { void addFiles(Array.from(e.target.files ?? [])); e.target.value = '' }} />
    </div>
  )

  // the camera stays mounted while pages are added (it lives outside the two layouts below)
  const cameraEl = camera && <CameraCapture onCapture={(c) => addCanvases([c])} onClose={() => setCamera(false)} />

  if (!pages.length) {
    return (
      <><div className="space-y-5">
        <div className="card flex flex-col items-center gap-4 p-8 text-center">
          <p className="max-w-md text-slate-500 dark:text-slate-400">{t('scan.empty')}</p>
          {actions}
        </div>
        <Dropzone accept="image/*" onFiles={(f) => void addFiles(f)} hint={t('pdf.imgHint')} />
      </div>{cameraEl}</>
    )
  }

  return (
    <><div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">{actions}<span className="chip">{t('common.pages', { n: pages.length })}</span></div>

      {page && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_280px]">
          <div className="card flex h-[56vh] min-h-[320px] flex-col p-3">
            <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">{t('scan.cropHint')}</p>
            <div className="min-h-0 flex-1"><CropEditor source={page.source} quad={page.quad} onChange={(q) => update(page.id, { quad: q })} /></div>
          </div>
          <div className="card flex h-[56vh] min-h-[320px] flex-col p-3">
            <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">{t('scan.result')}</p>
            <div className="checker flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl">
              {preview ? <img src={preview} alt="" className="max-h-full max-w-full object-contain shadow-lg" /> : <Loader2 className="animate-spin text-slate-400" />}
            </div>
          </div>
          <div className="card space-y-4 p-4">
            <div className="flex flex-wrap gap-2">
              <button className="btn-outline flex-1 text-xs" onClick={() => { const q = detectDocument(page.source); if (q) update(page.id, { quad: q }); else toast(t('scan.autoFail')) }}><ScanSearch size={15} />{t('scan.auto')}</button>
              <button className="btn-outline flex-1 text-xs" onClick={() => update(page.id, { quad: FULL_QUAD })}><Maximize size={15} />{t('scan.full')}</button>
            </div>
            <div>
              <span className="label">{t('scan.filter')}</span>
              <div className="grid grid-cols-2 gap-1.5">
                {filters.map((f) => (
                  <button key={f.value} onClick={() => update(page.id, { filter: f.value })}
                    className={cn('rounded-xl border px-2 py-2 text-xs font-medium transition', page.filter === f.value ? 'border-brand-400 bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'border-slate-200 hover:bg-slate-900/5 dark:border-slate-700 dark:hover:bg-white/5')}>
                    {f.label}
                  </button>
                ))}
              </div>
              <button className="mt-2 flex items-center gap-1 text-xs text-brand-600 hover:underline dark:text-brand-300" onClick={() => { setPages((ps) => ps.map((p) => ({ ...p, filter: page.filter, brightness: page.brightness, contrast: page.contrast, thumb: undefined }))); setResult(null) }}>
                <Wand2 size={13} />{t('scan.applyAll')}
              </button>
            </div>
            <Slider label={t('scan.brightness')} value={page.brightness} min={-60} max={60} onChange={(v) => update(page.id, { brightness: v })} />
            <Slider label={t('scan.contrast')} value={page.contrast} min={-60} max={60} onChange={(v) => update(page.id, { contrast: v })} />
            <div className="flex gap-2">
              <button className="btn-outline flex-1" title={t('common.rotateLeft')} onClick={() => update(page.id, { rotation: (page.rotation + 270) % 360 })}><RotateCcw size={16} /></button>
              <button className="btn-outline flex-1" title={t('common.rotateRight')} onClick={() => update(page.id, { rotation: (page.rotation + 90) % 360 })}><RotateCw size={16} /></button>
              <button className="btn-outline flex-1 text-rose-500" title={t('common.delete')} onClick={() => { const i = pages.findIndex((p) => p.id === page.id); const rest = pages.filter((p) => p.id !== page.id); setPages(rest); setSel(rest[Math.min(i, rest.length - 1)]?.id ?? null); setResult(null) }}><Trash2 size={16} /></button>
            </div>
          </div>
        </div>
      )}

      <div className="card p-4">
        <h3 className="mb-3 text-sm font-semibold">{t('scan.pages')} <span className="font-normal text-slate-400">· {t('pdf.dragHint')}</span></h3>
        <SortableGrid
          items={pages}
          getKey={(p) => p.id}
          onReorder={(a, b) => { setPages((ps) => moveItem(ps, a, b)); setResult(null) }}
          className="sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8"
          render={(p, i) => (
            <button onClick={() => setSel(p.id)} className={cn('block w-full overflow-hidden rounded-2xl border-2 bg-white p-1 text-start transition dark:bg-slate-800', sel === p.id ? 'border-brand-500' : 'border-transparent hover:border-slate-300 dark:hover:border-slate-600')}>
              <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-900">
                {p.thumb ? <img src={p.thumb} alt="" className="max-h-full max-w-full object-contain" draggable={false} /> : <Loader2 size={18} className="animate-spin text-slate-400" />}
              </div>
              <div className="py-1 text-center text-xs text-slate-500">{i + 1}</div>
            </button>
          )}
        />
      </div>

      <div className="card grid gap-5 p-5 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <PageLayoutOptions value={layout} onChange={setLayout} />
        <div className="space-y-3">
          <label className="block"><span className="label">{t('common.filename')}</span><input className="input" dir="auto" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <div>
            <span className="label">{t('common.quality')}</span>
            <Segmented value={quality} onChange={setQuality} options={[{ value: 'low', label: t('common.low') }, { value: 'medium', label: t('common.medium') }, { value: 'high', label: t('common.high') }]} />
          </div>
        </div>
        <div className="space-y-3 md:col-span-3">
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-brand-500" checked={searchable} onChange={(e) => { setSearchable(e.target.checked); prefs.set('scan.ocr', e.target.checked ? '1' : '0') }} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-sm font-medium"><ScanText size={15} className="text-brand-500" />{t('scan.searchable')}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{t('scan.searchable.hint')}</span>
            </span>
          </label>
          {searchable && (
            <div><span className="label">{t('p2w.lang')}</span>
              <select className="input max-w-xs py-2" value={ocrLang} onChange={(e) => { const v = e.target.value as OcrLang; setOcrLang(v); prefs.set('scan.ocrLang', v) }}>
                {OCR_LANGS.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
              </select>
            </div>
          )}
        </div>
        <button className="btn-primary px-6 py-3 md:col-start-3" disabled={busy != null} onClick={exportPdf}>
          {busy != null ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}{t('scan.save')}
        </button>
      </div>
      {busy != null && <Progress value={busy} label={busyLabel} />}
      {result && (
        <ResultCard files={[result]} onDownload={(f) => downloadBlob(f.blob, f.name)} extra={
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-outline py-1.5" onClick={() => { void shareBlob(result.blob, result.name).then((ok) => { if (!ok) downloadBlob(result.blob, result.name) }).catch((e) => toast(t('common.error', { msg: errorMessage(e) }), 'error')) }}><Share2 size={15} />{t('files.share')}</button>
            {scanText && <button className="btn-outline py-1.5" onClick={() => downloadBlob(new Blob([scanText], { type: 'text/plain;charset=utf-8' }), `${baseName(result.name)}.txt`)}><FileText size={15} />{t('files.saveText')}</button>}
            <a href="#/files" className="btn-outline py-1.5"><FolderOpen size={15} />{t('files.open')}</a>
            <button className="btn-ghost py-1.5" onClick={() => { setPages([]); setSel(null); setResult(null); setScanText(null); setName(`Scan ${new Date().toISOString().slice(0, 10)}`) }}><Plus size={15} />{t('files.newScan')}</button>
          </div>
        } />
      )}
      {scanText != null && (
        <div className="card space-y-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{t('scan.textTitle')}</h3>
            <button className="btn-outline px-3 py-1.5 text-xs" onClick={() => { void navigator.clipboard.writeText(scanText).then(() => toast(t('common.copied'), 'success')) }}><Copy size={14} />{t('common.copy')}</button>
          </div>
          <textarea className="input h-48 font-[inherit]" dir="auto" readOnly value={scanText || t('scan.noText')} />
        </div>
      )}
    </div>{cameraEl}</>
  )
}
