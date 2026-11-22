import { useEffect, useState } from 'react'
import { FileDown, Loader2, RotateCw, X } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { Dropzone } from '@/components/ui/Dropzone'
import { Progress } from '@/components/ui/Progress'
import { imagesToPdf, canvasToImageInput, type ImageInput } from '@/lib/pdfBuild'
import { imageToCanvas, rotateCanvas } from '@/lib/imaging'
import { downloadBlob, errorMessage, loadImage, moveItem, uid } from '@/lib/utils'
import { PageLayoutOptions, ResultCard, SortableGrid, type LayoutOpts, type ResultFile } from '../shared'

interface Img { key: string; file: File; url: string; rotate: number }

async function toInput(im: Img): Promise<ImageInput> {
  const isJpg = /jpe?g$/i.test(im.file.type) || /\.jpe?g$/i.test(im.file.name)
  const isPng = /png$/i.test(im.file.type)
  const img = await loadImage(im.url)
  // embed original bytes when possible (lossless & fast); otherwise re-encode
  if (!im.rotate && (isJpg || isPng) && img.naturalWidth <= 6000 && img.naturalHeight <= 6000) {
    return { bytes: new Uint8Array(await im.file.arrayBuffer()), kind: isJpg ? 'jpg' : 'png', width: img.naturalWidth, height: img.naturalHeight }
  }
  const c = rotateCanvas(imageToCanvas(img, 5000), im.rotate)
  return canvasToImageInput(c, 0.92, isPng ? 'png' : 'jpg')
}

export default function ImagesToPdf() {
  const { t } = useI18n()
  const { toast } = useApp()
  const [imgs, setImgs] = useState<Img[]>([])
  const [layout, setLayout] = useState<LayoutOpts>({ pageSize: 'a4', orientation: 'auto', margin: 'small' })
  const [name, setName] = useState('images')
  const [busy, setBusy] = useState<number | null>(null)
  const [result, setResult] = useState<ResultFile | null>(null)

  useEffect(() => () => imgs.forEach((i) => URL.revokeObjectURL(i.url)), []) // eslint-disable-line react-hooks/exhaustive-deps

  const add = (files: File[]) => { setImgs((x) => [...x, ...files.map((file) => ({ key: uid(), file, url: URL.createObjectURL(file), rotate: 0 }))]); setResult(null) }

  const run = async () => {
    setBusy(0)
    try {
      const inputs: ImageInput[] = []
      for (let i = 0; i < imgs.length; i++) { inputs.push(await toInput(imgs[i])); setBusy((i + 1) / (imgs.length + 1)) }
      const bytes = await imagesToPdf(inputs, { ...layout, title: name })
      const file = { name: `${name || 'images'}.pdf`, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }) }
      setResult(file)
      downloadBlob(file.blob, file.name)
    } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') } finally { setBusy(null) }
  }

  return (
    <div className="space-y-4">
      <Dropzone accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onFiles={add} hint={t('pdf.imgHint')} compact={imgs.length > 0} />
      {imgs.length > 0 && (
        <>
          <SortableGrid items={imgs} getKey={(i) => i.key} onReorder={(a, b) => { setImgs((x) => moveItem(x, a, b)); setResult(null) }}
            render={(im, i) => (
              <div className="card p-2">
                <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-900">
                  <img src={im.url} alt="" draggable={false} className="max-h-full max-w-full transition-transform" style={{ transform: `rotate(${im.rotate}deg)` }} />
                </div>
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-xs text-slate-500">{i + 1}</span>
                  <div className="flex">
                    <button className="rounded p-1 hover:bg-slate-900/5 dark:hover:bg-white/10" title={t('common.rotate')} onClick={() => setImgs((x) => x.map((y) => (y.key === im.key ? { ...y, rotate: (y.rotate + 90) % 360 } : y)))}><RotateCw size={14} /></button>
                    <button className="rounded p-1 text-rose-500 hover:bg-rose-500/10" title={t('common.remove')} onClick={() => { URL.revokeObjectURL(im.url); setImgs((x) => x.filter((y) => y.key !== im.key)) }}><X size={14} /></button>
                  </div>
                </div>
              </div>
            )} />
          <div className="card grid gap-5 p-5 md:grid-cols-[1fr_1fr_auto] md:items-end">
            <PageLayoutOptions value={layout} onChange={setLayout} />
            <label className="block"><span className="label">{t('common.filename')}</span><input className="input" dir="auto" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <button className="btn-primary px-6 py-3" disabled={busy != null} onClick={() => void run()}>{busy != null ? <Loader2 size={18} className="animate-spin" /> : <FileDown size={18} />}{t('pdf.create')}</button>
          </div>
          {busy != null && <Progress value={busy} label={t('pdf.creating')} />}
          {result && <ResultCard files={[result]} onDownload={(f) => downloadBlob(f.blob, f.name)} />}
        </>
      )}
    </div>
  )
}
