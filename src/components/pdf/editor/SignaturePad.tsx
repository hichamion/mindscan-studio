import { useEffect, useRef, useState } from 'react'
import { Eraser, ImagePlus } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useI18n } from '@/i18n'
import { cn, loadImage, readAsDataURL } from '@/lib/utils'

/** Returns a tightly-cropped transparent PNG data URL of the drawing. */
function trim(c: HTMLCanvasElement): string | null {
  const ctx = c.getContext('2d')!
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height)
  let x0 = width, y0 = height, x1 = -1, y1 = -1
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  }
  if (x1 < 0) return null
  const pad = 6
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(width - 1, x1 + pad); y1 = Math.min(height - 1, y1 + pad)
  const out = document.createElement('canvas')
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1
  out.getContext('2d')!.drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height)
  return out.toDataURL('image/png')
}

export function SignaturePad({ onDone, onClose }: { onDone: (dataUrl: string, w: number, h: number) => void; onClose: () => void }) {
  const { t } = useI18n()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [color, setColor] = useState('#0f172a')
  const [width, setWidth] = useState(3)
  const [empty, setEmpty] = useState(true)
  const drawing = useRef<{ x: number; y: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const c = canvas.current!
    const r = c.getBoundingClientRect()
    c.width = r.width * 2; c.height = r.height * 2
  }, [])

  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) * 2, y: (e.clientY - r.top) * 2 }
  }
  const down = (e: React.PointerEvent) => { canvas.current!.setPointerCapture(e.pointerId); drawing.current = pos(e) }
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return
    const p = pos(e)
    const ctx = canvas.current!.getContext('2d')!
    ctx.strokeStyle = color; ctx.lineWidth = width * 2 * (e.pressure && e.pointerType === 'pen' ? 0.5 + e.pressure : 1); ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.beginPath(); ctx.moveTo(drawing.current.x, drawing.current.y); ctx.lineTo(p.x, p.y); ctx.stroke()
    drawing.current = p
    setEmpty(false)
  }
  const clear = () => { const c = canvas.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setEmpty(true) }
  const done = async () => {
    const url = trim(canvas.current!)
    if (!url) return
    const img = await loadImage(url)
    const k = Math.min(0.5, 180 / img.width)
    onDone(url, img.width * k, img.height * k)
  }
  const upload = async (f?: File) => {
    if (!f) return
    const url = await readAsDataURL(f)
    const img = await loadImage(url)
    const k = Math.min(1, 220 / Math.max(img.width, img.height))
    onDone(url, img.width * k, img.height * k)
  }

  return (
    <Modal open onClose={onClose} title={t('ed.signature')} size="lg"
      footer={<>
        <button className="btn-ghost me-auto" onClick={() => fileRef.current?.click()}><ImagePlus size={16} />{t('ed.uploadImage')}</button>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => void upload(e.target.files?.[0])} />
        <button className="btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
        <button className="btn-primary" disabled={empty} onClick={() => void done()}>{t('ed.useSignature')}</button>
      </>}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        {['#0f172a', '#1d4ed8', '#be123c'].map((c) => (
          <button key={c} onClick={() => setColor(c)} className={cn('h-7 w-7 rounded-full border-2', color === c ? 'border-brand-500' : 'border-transparent')} style={{ background: c }} />
        ))}
        <input type="range" min={1} max={8} value={width} onChange={(e) => setWidth(Number(e.target.value))} className="w-32 accent-brand-500" />
        <button className="btn-ghost ms-auto" onClick={clear}><Eraser size={16} />{t('common.clear')}</button>
      </div>
      <canvas ref={canvas} onPointerDown={down} onPointerMove={move} onPointerUp={() => (drawing.current = null)} onPointerCancel={() => (drawing.current = null)}
        className="h-56 w-full touch-none rounded-2xl border-2 border-dashed border-slate-300 bg-white dark:border-slate-600" />
      <p className="mt-2 text-center text-xs text-slate-400">{t('ed.signHint')}</p>
    </Modal>
  )
}
