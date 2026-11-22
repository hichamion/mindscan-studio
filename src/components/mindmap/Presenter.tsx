import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import MindElixir, { type MindElixirData, type NodeObj } from 'mind-elixir'
import { ChevronLeft, ChevronRight, Maximize, X } from 'lucide-react'
import { useI18n } from '@/i18n'
import { buildTheme, type MapThemeId } from './theme'
import { cn } from '@/lib/utils'

interface Slide { id: string | null; title: string; note?: string; depth: number }

function buildSlides(root: NodeObj, overview: string): Slide[] {
  const slides: Slide[] = [{ id: null, title: root.topic || overview, note: root.note, depth: 0 }]
  for (const main of root.children ?? []) {
    slides.push({ id: main.id, title: main.topic, note: main.note, depth: 1 })
    for (const sub of main.children ?? []) {
      if (sub.children?.length || sub.note) slides.push({ id: sub.id, title: sub.topic, note: sub.note, depth: 2 })
    }
  }
  return slides
}

function parseTranslate(tr: string) {
  const m = tr.match(/translate3d\(([-\d.e]+)px,\s*([-\d.e]+)px/)
  return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : { x: 0, y: 0 }
}

/** Smoothly fit `target` into the viewport by computing the final transform, then animating to it. */
function zoomTo(mind: MindElixir, target: HTMLElement) {
  const map = mind.map
  const from = map.style.transform
  map.style.transition = 'none'
  const C = mind.container.getBoundingClientRect()
  let R = target.getBoundingClientRect()
  const k = Math.min((C.width * 0.84) / Math.max(R.width, 1), (C.height * 0.78) / Math.max(R.height, 1))
  const next = Math.max(0.12, Math.min(2.4, mind.scaleVal * k))
  mind.scale(next, { x: R.left + R.width / 2, y: R.top + R.height / 2 })
  R = target.getBoundingClientRect()
  const { x, y } = parseTranslate(map.style.transform)
  const dx = C.left + C.width / 2 - (R.left + R.width / 2)
  const dy = C.top + C.height / 2 - (R.top + R.height / 2)
  const to = `translate3d(${x + dx}px, ${y + dy}px, 0) scale(${next})`
  map.style.transform = from
  void map.offsetWidth
  map.style.transition = 'transform 0.75s cubic-bezier(.2,.8,.2,1)'
  map.style.transform = to
}

export function Presenter({ data, dark, rtl, themeId, onClose }: { data: MindElixirData; dark: boolean; rtl: boolean; themeId?: MapThemeId; onClose: () => void }) {
  const { t, dir } = useI18n()
  const wrap = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const mindRef = useRef<MindElixir | null>(null)
  const [ready, setReady] = useState(false)
  const [i, setI] = useState(0)
  const [tick, setTick] = useState(0)
  const slides = useMemo(() => buildSlides(data.nodeData, t('mm.pres.overview')), [data, t])

  useEffect(() => {
    if (!host.current) return
    const mind = new MindElixir({
      el: host.current, direction: data.direction ?? MindElixir.SIDE, rtl, editable: false, contextMenu: false, toolBar: false,
      keypress: false, allowUndo: false, theme: buildTheme(themeId, dark), scaleMin: 0.1, scaleMax: 3,
    })
    mindRef.current = mind
    let alive = true
    // expand everything for the walkthrough
    const clone: MindElixirData = JSON.parse(JSON.stringify({ ...data, theme: undefined }))
    const expand = (n: NodeObj) => { n.expanded = true; n.children?.forEach(expand) }
    expand(clone.nodeData)
    void mind.init({ ...clone, theme: buildTheme(themeId, dark) }).then(() => { if (alive) { mind.scaleFit(); setReady(true) } })
    return () => { alive = false; try { mind.destroy() } catch { /* ignore */ } }
  }, [data, dark, rtl])

  useEffect(() => {
    const mind = mindRef.current
    if (!ready || !mind) return
    const s = slides[i]
    mind.nodes.querySelectorAll('.ms-present-focus').forEach((e) => e.classList.remove('ms-present-focus'))
    if (!s.id) { zoomTo(mind, mind.nodes); return }
    try {
      const tpc = mind.findEle(s.id)
      tpc.classList.add('ms-present-focus')
      const wrapper = (tpc.closest('.me-wrapper') as HTMLElement | null) ?? tpc
      zoomTo(mind, wrapper)
    } catch { zoomTo(mind, mind.nodes) }
  }, [i, ready, slides, tick])

  const next = useCallback(() => setI((x) => Math.min(slides.length - 1, x + 1)), [slides.length])
  const prev = useCallback(() => setI((x) => Math.max(0, x - 1)), [])
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void wrap.current?.requestFullscreen?.().catch(() => {})
  }

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const fwd = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight'
      const back = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft'
      if (e.key === 'Escape') { if (!document.fullscreenElement) onClose() }
      else if (e.key === fwd || e.key === ' ' || e.key === 'PageDown' || e.key === 'ArrowDown') { e.preventDefault(); next() }
      else if (e.key === back || e.key === 'PageUp' || e.key === 'ArrowUp') { e.preventDefault(); prev() }
      else if (e.key === 'Home') setI(0)
      else if (e.key === 'End') setI(slides.length - 1)
      else if (e.key === 'f') fullscreen()
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [dir, next, prev, onClose, slides.length])

  useEffect(() => {
    let timer = 0
    const on = () => { clearTimeout(timer); timer = window.setTimeout(() => setTick((x) => x + 1), 150) }
    window.addEventListener('resize', on)
    return () => { clearTimeout(timer); window.removeEventListener('resize', on) }
  }, [])

  const s = slides[i]
  const Prev = dir === 'rtl' ? ChevronRight : ChevronLeft
  const Next = dir === 'rtl' ? ChevronLeft : ChevronRight

  return (
    <div ref={wrap} className={cn('fixed inset-0 z-[70] flex flex-col', dark ? 'bg-slate-950 text-slate-100' : 'bg-gradient-to-br from-slate-50 to-cyan-50 text-slate-900')}>
      <div className="flex items-center gap-3 px-5 py-3">
        <span className="chip tabular-nums">{i + 1} / {slides.length}</span>
        <h2 className="flex-1 truncate text-lg font-semibold" dir="auto">{s.depth === 0 ? t('mm.pres.overview') : s.title}</h2>
        <button className="btn-icon btn-ghost" onClick={fullscreen} title={t('mm.pres.fullscreen')}><Maximize size={18} /></button>
        <button className="btn-icon btn-ghost" onClick={onClose} title={t('mm.pres.exit')}><X size={20} /></button>
      </div>
      <div className="relative min-h-0 flex-1">
        <div ref={host} className="mindscan-canvas absolute inset-0" onClick={next} />
      </div>
      {s.note && (
        <div className="mx-auto mb-3 max-w-3xl rounded-2xl bg-white/80 px-5 py-3 text-center text-sm shadow-glass backdrop-blur dark:bg-slate-900/80" dir="auto">{s.note}</div>
      )}
      <div className="flex items-center justify-center gap-4 pb-5">
        <button className="btn-outline" onClick={prev} disabled={i === 0}><Prev size={18} />{t('mm.pres.prev')}</button>
        <div className="hidden max-w-[50vw] gap-1.5 overflow-hidden sm:flex">
          {slides.map((sl, k) => (
            <button key={k} onClick={() => setI(k)} title={sl.title} className={cn('h-2 rounded-full transition-all', k === i ? 'w-6 bg-brand-500' : sl.depth === 1 ? 'w-2 bg-slate-400/60' : 'w-1.5 bg-slate-300/60')} />
          ))}
        </div>
        <button className="btn-primary" onClick={next} disabled={i === slides.length - 1}>{t('mm.pres.next')}<Next size={18} /></button>
      </div>
    </div>
  )
}
