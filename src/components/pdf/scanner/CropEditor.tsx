import { useEffect, useRef, useState } from 'react'
import type { Pt, Quad } from '@/lib/imaging'

/** Shows the source image with a draggable 4-corner quad (normalized coords). */
export function CropEditor({ source, quad, onChange }: { source: HTMLCanvasElement; quad: Quad; onChange: (q: Quad) => void }) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [active, setActive] = useState<number | null>(null)
  const quadRef = useRef(quad)
  quadRef.current = quad

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const fit = () => {
      const W = el.clientWidth, H = el.clientHeight
      const k = Math.min(W / source.width, H / source.height)
      setBox({ w: Math.floor(source.width * k), h: Math.floor(source.height * k) })
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [source])

  useEffect(() => {
    const c = canvas.current
    if (!c || !box.w) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = box.w * dpr
    c.height = box.h * dpr
    c.getContext('2d')!.drawImage(source, 0, 0, c.width, c.height)
  }, [source, box])

  const toNorm = (e: React.PointerEvent): Pt => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }
  }
  const move = (e: React.PointerEvent) => {
    if (active == null) return
    const q = [...quadRef.current] as Quad
    q[active] = toNorm(e)
    onChange(q)
  }

  const pts = quad.map((p) => `${p.x * box.w},${p.y * box.h}`).join(' ')
  const active1 = active != null ? quad[active] : null

  return (
    <div ref={wrap} className="checker relative flex h-full min-h-[280px] w-full items-center justify-center overflow-hidden rounded-2xl">
      <div className="relative touch-none select-none" style={{ width: box.w, height: box.h }} onPointerMove={move} onPointerUp={() => setActive(null)} onPointerCancel={() => setActive(null)}>
        <canvas ref={canvas} style={{ width: box.w, height: box.h }} className="block" />
        <svg className="absolute inset-0" width={box.w} height={box.h}>
          <defs>
            <mask id="crop-mask">
              <rect width="100%" height="100%" fill="white" />
              <polygon points={pts} fill="black" />
            </mask>
          </defs>
          <rect width="100%" height="100%" fill="rgba(2,6,23,0.45)" mask="url(#crop-mask)" />
          <polygon points={pts} fill="rgba(6,196,176,0.08)" stroke="#1fe0c8" strokeWidth={2} />
        </svg>
        {quad.map((p, i) => (
          <div
            key={i}
            role="slider"
            aria-label={`corner ${i + 1}`}
            aria-valuenow={Math.round(p.x * 100)}
            tabIndex={0}
            onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); setActive(i) }}
            onKeyDown={(e) => {
              const d = e.shiftKey ? 0.01 : 0.003
              const q = [...quad] as Quad
              const c = { ...q[i] }
              if (e.key === 'ArrowLeft') c.x -= d; else if (e.key === 'ArrowRight') c.x += d; else if (e.key === 'ArrowUp') c.y -= d; else if (e.key === 'ArrowDown') c.y += d; else return
              e.preventDefault()
              q[i] = { x: Math.min(1, Math.max(0, c.x)), y: Math.min(1, Math.max(0, c.y)) }
              onChange(q)
            }}
            className="absolute -ms-4 -mt-4 h-8 w-8 cursor-grab rounded-full border-[3px] border-white bg-brand-500/80 shadow-lg active:cursor-grabbing"
            style={{ left: p.x * box.w, top: p.y * box.h }}
          />
        ))}
        {active1 && (
          // magnifier loupe for precise placement
          <div className="pointer-events-none absolute h-24 w-24 overflow-hidden rounded-full border-2 border-white shadow-xl"
            style={{ left: Math.min(box.w - 96, Math.max(0, active1.x * box.w - 48)), top: active1.y * box.h > 120 ? active1.y * box.h - 120 : active1.y * box.h + 30 }}>
            <canvas
              ref={(c) => {
                if (!c) return
                c.width = 96; c.height = 96
                const ctx = c.getContext('2d')!
                const sx = active1.x * source.width, sy = active1.y * source.height, s = Math.max(20, source.width / 25)
                ctx.drawImage(source, sx - s / 2, sy - s / 2, s, s, 0, 0, 96, 96)
                ctx.strokeStyle = '#1fe0c8'; ctx.lineWidth = 1.5
                ctx.beginPath(); ctx.moveTo(48, 36); ctx.lineTo(48, 60); ctx.moveTo(36, 48); ctx.lineTo(60, 48); ctx.stroke()
              }}
            />
          </div>
        )}
      </div>
    </div>
  )
}
