import { useEffect, useRef, useState } from 'react'
import { Camera, Check, Loader2, SwitchCamera, X } from 'lucide-react'
import { useI18n } from '@/i18n'
import { errorMessage } from '@/lib/utils'
import { makeCanvas } from '@/lib/imaging'

export function CameraCapture({ onCapture, onClose }: { onCapture: (c: HTMLCanvasElement) => void; onClose: () => void }) {
  const { t } = useI18n()
  const video = useRef<HTMLVideoElement>(null)
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [count, setCount] = useState(0)
  const [flash, setFlash] = useState(false)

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

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-black text-white">
      <div className="flex items-center justify-between p-3">
        <button className="btn-icon text-white hover:bg-white/10" onClick={onClose} aria-label={t('common.close')}><X size={22} /></button>
        <span className="chip bg-white/15 text-white">{t('scan.captured', { n: count })}</span>
        <button className="btn-icon text-white hover:bg-white/10" onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))} title={t('scan.switchCam')}><SwitchCamera size={20} /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <video ref={video} playsInline muted className="max-h-full max-w-full object-contain" />
        {!ready && !error && <Loader2 className="absolute animate-spin" size={32} />}
        {error && <p className="absolute max-w-sm p-6 text-center text-sm">{t('scan.camError', { msg: error })}</p>}
        <div className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-150 ${flash ? 'opacity-70' : 'opacity-0'}`} />
        {ready && <div className="pointer-events-none absolute inset-[8%] rounded-2xl border-2 border-dashed border-white/40" />}
      </div>
      <div className="flex items-center justify-center gap-10 p-6">
        <div className="w-20" />
        <button onClick={snap} disabled={!ready} aria-label={t('scan.capture')} className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-white bg-white/20 transition active:scale-95 disabled:opacity-40">
          <Camera size={28} />
        </button>
        <button className="btn w-20 bg-brand-500 text-white" onClick={onClose}><Check size={18} />{t('scan.finish')}</button>
      </div>
    </div>
  )
}
