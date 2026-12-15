import { useEffect, useRef, useState } from 'react'
import { Camera, Check, Loader2, SwitchCamera, Timer, X } from 'lucide-react'
import { useI18n } from '@/i18n'
import { errorMessage } from '@/lib/utils'
import { detectDocument, makeCanvas, type Quad } from '@/lib/imaging'
import { prefs } from '@/services/storage'

const STABLE_FRAMES = 6 // ~1.5 s at 4 checks per second
const moved = (a: Quad, b: Quad) => Math.max(...a.map((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y)))

export function CameraCapture({ onCapture, onClose }: { onCapture: (c: HTMLCanvasElement) => void; onClose: () => void }) {
  const { t } = useI18n()
  const video = useRef<HTMLVideoElement>(null)
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [count, setCount] = useState(0)
  const [flash, setFlash] = useState(false)
  const [quad, setQuad] = useState<Quad | null>(null)
  const [stable, setStable] = useState(0)
  const [waitingNext, setWaitingNext] = useState(false)
  const [auto, setAuto] = useState(() => prefs.get('scan.auto') !== '0')
  const snapRef = useRef<() => void>(() => {})
  const autoRef = useRef(auto)
  autoRef.current = auto

  useEffect(() => {
    let stream: MediaStream | null = null
    let alive = true
    setReady(false)
    setError(null)
    ;(async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('getUserMedia is not supported (HTTPS is required)')
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 2560 }, height: { ideal: 1440 } }, audio: false })
        if (!alive) { stream.getTracks().forEach((tr) => tr.stop()); return }
        if (video.current) {
          video.current.srcObject = stream
          await video.current.play()
          setReady(true)
        }
      } catch (e) {
        if (alive) setError(errorMessage(e))
      }
    })()
    return () => { alive = false; stream?.getTracks().forEach((tr) => tr.stop()) }
  }, [facing])

  // live document detection on a small copy of each frame
  useEffect(() => {
    if (!ready) return
    const small = makeCanvas(1, 1)
    let last: Quad | null = null
    let count = 0
    let cooldownUntil = 0
    // after a capture, wait for a new page: the document must leave the view or move clearly
    let captured: Quad | null = null
    let lostFrames = 0
    const timer = window.setInterval(() => {
      const v = video.current
      if (!v || !v.videoWidth || document.hidden) return
      const k = 360 / Math.max(v.videoWidth, v.videoHeight)
      small.width = Math.round(v.videoWidth * k)
      small.height = Math.round(v.videoHeight * k)
      small.getContext('2d')!.drawImage(v, 0, 0, small.width, small.height)
      const q = detectDocument(small)
      if (q && last && moved(q, last) < 0.025) count++
      else count = 0
      last = q
      lostFrames = q ? 0 : lostFrames + 1
      if (captured && (lostFrames >= 2 || (q && moved(q, captured) > 0.1))) captured = null
      setQuad(q)
      setStable(q ? Math.min(count, STABLE_FRAMES) : 0)
      setWaitingNext(!!captured)
      if (q && count >= STABLE_FRAMES && autoRef.current && !captured && Date.now() > cooldownUntil) {
        cooldownUntil = Date.now() + 1500
        captured = q
        count = 0
        snapRef.current()
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [ready])

  const snap = () => {
    const v = video.current
    if (!v || !v.videoWidth) return
    const c = makeCanvas(v.videoWidth, v.videoHeight)
    c.getContext('2d')!.drawImage(v, 0, 0)
    onCapture(c)
    setCount((n) => n + 1)
    setFlash(true)
    setTimeout(() => setFlash(false), 150)
  }
  snapRef.current = snap
  const toggleAuto = () => setAuto((a) => { prefs.set('scan.auto', a ? '0' : '1'); return !a })

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-black pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-white">
      <div className="flex items-center justify-between p-3">
        <button className="btn-icon text-white hover:bg-white/10" onClick={onClose} aria-label={t('common.close')}><X size={22} /></button>
        <span className="chip bg-white/15 text-white">{t('scan.captured', { n: count })}</span>
        <button className="btn-icon text-white hover:bg-white/10" onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))} title={t('scan.switchCam')}><SwitchCamera size={20} /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <div className="relative max-h-full max-w-full">
          <video ref={video} playsInline muted className="block max-h-[calc(100dvh-11rem)] max-w-full object-contain" />
          {ready && quad && (
            <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
              <polygon points={quad.map((p) => `${p.x},${p.y}`).join(' ')} vectorEffect="non-scaling-stroke"
                fill={stable >= STABLE_FRAMES ? 'rgba(6,196,176,0.28)' : 'rgba(6,196,176,0.12)'} stroke="#1fe0c8" strokeWidth={3} strokeLinejoin="round" />
            </svg>
          )}
        </div>
        {!ready && !error && <Loader2 className="absolute animate-spin" size={32} />}
        {error && <p className="absolute max-w-sm p-6 text-center text-sm">{t('scan.camError', { msg: error })}</p>}
        <div className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-150 ${flash ? 'opacity-70' : 'opacity-0'}`} />
        {ready && !quad && <div className="pointer-events-none absolute inset-[8%] rounded-2xl border-2 border-dashed border-white/40" />}
        {ready && (
          <span className="chip pointer-events-none absolute top-3 bg-black/60 text-white">
            {!quad ? t('scan.live.search') : auto && waitingNext ? t('scan.live.next') : auto ? (stable >= STABLE_FRAMES ? t('scan.live.capturing') : t('scan.live.hold')) : t('scan.live.found')}
          </span>
        )}
      </div>
      <div className="flex items-center justify-center gap-10 p-6">
        <button onClick={toggleAuto} className={`btn w-20 flex-col gap-0.5 px-1 py-1.5 text-[11px] ${auto ? 'bg-brand-500/30 text-brand-100' : 'bg-white/10 text-white/80'}`} aria-pressed={auto} title={t('scan.autoCapture.hint')}>
          <Timer size={18} />{auto ? t('scan.autoCapture.on') : t('scan.autoCapture.off')}
        </button>
        <button onClick={snap} disabled={!ready} aria-label={t('scan.capture')} className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-white bg-white/20 transition active:scale-95 disabled:opacity-40">
          <Camera size={28} />
        </button>
        <button className="btn w-20 bg-brand-500 text-white" onClick={onClose}><Check size={18} />{t('scan.finish')}</button>
      </div>
    </div>
  )
}
