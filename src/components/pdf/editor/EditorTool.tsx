import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Eraser, FileDown, Highlighter, Image as ImageIcon, Loader2, MousePointer2, PenLine, Redo2, Signature, Square, Trash2, Type, Undo2, Bold } from 'lucide-react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { Dropzone } from '@/components/ui/Dropzone'
import { Progress } from '@/components/ui/Progress'
import { renderPageNo } from '@/services/pdf'
import { baseName, cn, downloadBlob, errorMessage, loadImage, readAsDataURL, uid } from '@/lib/utils'
import { openPdfFile, type OpenedPdf } from '../openPdf'
import { ResultCard, type ResultFile } from '../shared'
import { SignaturePad } from './SignaturePad'
import { saveAnnotated } from './save'
import { annBounds, arrowHead, isRtlLine, LINE_HEIGHT, measureText, moveAnn, TEXT_FONT, type Ann, type TextAnn, type Tool } from './types'

const COLORS = ['#0f172a', '#e11d48', '#2563eb', '#059669', '#d97706', '#7c3aed', '#ffffff']
const HL_COLORS = ['#fde047', '#86efac', '#93c5fd', '#f9a8d4', '#fdba74']

interface Settings { color: string; hl: string; width: number; size: number; bold: boolean }
interface Stamp { src: string; w: number; h: number }
interface Editing { page: number; x: number; y: number; id?: string; text: string }

// ---------------- Page view ----------------
function PageView(props: {
  doc: PDFDocumentProxy; index: number; width: number; anns: Ann[]; tool: Tool; settings: Settings; selected: string | null; stamp: Stamp | null
  editing: Editing | null
  onAdd: (a: Ann) => void; onLive: (a: Ann) => void; onBeginChange: () => void; onSelect: (id: string | null) => void
  onEditText: (e: Editing | null) => void; onCommitText: (e: Editing) => void; onStamped: () => void
}) {
  const { doc, index, width, anns, tool, settings, selected, stamp, editing } = props
  const { t } = useI18n()
  const holder = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [img, setImg] = useState<string | null>(null)
  const [visible, setVisible] = useState(index < 2)
  const draft = useRef<Ann | null>(null)
  const [draftAnn, setDraftAnn] = useState<Ann | null>(null)
  const drag = useRef<{ id: string; mode: 'move' | 'resize'; start: { x: number; y: number }; orig: Ann } | null>(null)

  useEffect(() => {
    let alive = true
    void doc.getPage(index + 1).then((p) => { const vp = p.getViewport({ scale: 1 }); if (alive) setSize({ w: vp.width, h: vp.height }) })
    return () => { alive = false }
  }, [doc, index])

  useEffect(() => {
    const el = holder.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setVisible(true) }, { rootMargin: '600px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!visible || !size) return
    let alive = true
    const scale = (width / size.w) * Math.min(2, window.devicePixelRatio || 1)
    void renderPageNo(doc, index + 1, { scale }).then((c) => { if (alive) setImg(c.toDataURL('image/jpeg', 0.9)) })
    return () => { alive = false }
  }, [visible, size, width, doc, index])

  if (!size) return <div ref={holder} className="mx-auto aspect-[1/1.414] w-full max-w-full animate-pulse rounded-lg bg-white/60 dark:bg-slate-800/60" style={{ width }} />
  const k = width / size.w
  const height = size.h * k

  const pt = (e: React.PointerEvent) => {
    const r = holder.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h }
  }

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const p = pt(e)
    if (tool === 'select') { props.onSelect(null); return }
    if (tool === 'text') { e.preventDefault(); props.onEditText({ page: index, x: p.x, y: p.y - settings.size * LINE_HEIGHT * 0.5, text: '' }); return }
    if (tool === 'image') {
      if (!stamp) return
      const w = Math.min(stamp.w, size.w * 0.6), h = (stamp.h * w) / stamp.w
      props.onAdd({ id: uid(), page: index, type: 'image', x: p.x - w / 2, y: p.y - h / 2, w, h, src: stamp.src })
      props.onStamped()
      return
    }
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    const id = uid()
    let a: Ann
    if (tool === 'pen') a = { id, page: index, type: 'path', points: [p], color: settings.color, width: settings.width, opacity: 1 }
    else if (tool === 'highlight') a = { id, page: index, type: 'path', points: [p], color: settings.hl, width: Math.max(10, settings.width * 4), opacity: 0.4 }
    else if (tool === 'arrow') a = { id, page: index, type: 'arrow', x1: p.x, y1: p.y, x2: p.x, y2: p.y, color: settings.color, width: settings.width }
    else if (tool === 'redact') a = { id, page: index, type: 'redact', x: p.x, y: p.y, w: 0, h: 0 }
    else a = { id, page: index, type: 'rect', x: p.x, y: p.y, w: 0, h: 0, color: settings.color, width: settings.width }
    draft.current = a
    ;(draft.current as Ann & { ox?: number; oy?: number }).ox = p.x
    ;(draft.current as Ann & { ox?: number; oy?: number }).oy = p.y
    setDraftAnn(a)
  }

  const move = (e: React.PointerEvent) => {
    const p = pt(e)
    if (drag.current) {
      const d = drag.current
      const dx = p.x - d.start.x, dy = p.y - d.start.y
      if (d.mode === 'move') props.onLive(moveAnn(d.orig, dx, dy))
      else if ('w' in d.orig) {
        const o = d.orig
        let w = Math.max(8, o.w + dx), h = Math.max(8, o.h + dy)
        if (o.type === 'image') h = (w * o.h) / o.w
        if (o.type === 'text') { const s = Math.max(6, o.size * (w / o.w)); const m = measureText(o.text, s, o.bold); props.onLive({ ...o, size: s, w: m.w, h: m.h }); return }
        props.onLive({ ...o, w, h })
      }
      return
    }
    const a = draft.current as (Ann & { ox: number; oy: number }) | null
    if (!a) return
    let n: Ann
    if (a.type === 'path') n = { ...a, points: [...a.points, p] }
    else if (a.type === 'arrow') n = { ...a, x2: p.x, y2: p.y }
    else if (a.type === 'rect' || a.type === 'redact') n = { ...a, x: Math.min(a.ox, p.x), y: Math.min(a.oy, p.y), w: Math.abs(p.x - a.ox), h: Math.abs(p.y - a.oy) }
    else return
    draft.current = n
    setDraftAnn(n)
  }

  const up = () => {
    if (drag.current) { drag.current = null; return }
    const a = draft.current as (Ann & { ox?: number; oy?: number }) | null
    draft.current = null
    setDraftAnn(null)
    if (!a) return
    delete a.ox; delete a.oy
    if ((a.type === 'rect' || a.type === 'redact') && (a.w < 3 || a.h < 3)) return
    if (a.type === 'arrow' && Math.hypot(a.x2 - a.x1, a.y2 - a.y1) < 4) return
    props.onAdd(a)
  }

  const startDrag = (e: React.PointerEvent, a: Ann, mode: 'move' | 'resize') => {
    if (tool !== 'select') return
    e.stopPropagation()
    holder.current?.setPointerCapture(e.pointerId)
    props.onSelect(a.id)
    props.onBeginChange()
    drag.current = { id: a.id, mode, start: pt(e), orig: a }
  }

  const renderAnn = (a: Ann, isDraft = false) => {
    const sel = selected === a.id && !isDraft
    const common = { onPointerDown: (e: React.PointerEvent) => startDrag(e, a, 'move'), onDoubleClick: () => a.type === 'text' && props.onEditText({ page: index, x: a.x, y: a.y, id: a.id, text: a.text }), style: { cursor: tool === 'select' ? 'move' : undefined } }
    let el: React.ReactNode
    switch (a.type) {
      case 'path':
        el = <polyline points={a.points.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={a.color} strokeWidth={a.width} strokeOpacity={a.opacity} strokeLinecap="round" strokeLinejoin="round" style={{ mixBlendMode: a.opacity < 1 ? 'multiply' : undefined }} />
        break
      case 'arrow': {
        const h = arrowHead(a.x1, a.y1, a.x2, a.y2, a.width)
        el = <g stroke={a.color} strokeWidth={a.width} strokeLinecap="round" fill="none"><line x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} /><polyline points={h.map((p) => `${p.x},${p.y}`).join(' ')} /></g>
        break
      }
      case 'rect': el = <rect x={a.x} y={a.y} width={a.w} height={a.h} fill="none" stroke={a.color} strokeWidth={a.width} />; break
      case 'redact': el = <rect x={a.x} y={a.y} width={a.w} height={a.h} fill="#000" />; break
      case 'image': el = <image href={a.src} x={a.x} y={a.y} width={a.w} height={a.h} preserveAspectRatio="none" />; break
      case 'text':
        if (editing?.id === a.id) return null
        el = (
          <foreignObject x={a.x} y={a.y} width={a.w + 2} height={a.h + 2}>
            <div style={{ font: `${a.bold ? 700 : 400} ${a.size}px ${TEXT_FONT}`, color: a.color, lineHeight: LINE_HEIGHT, whiteSpace: 'pre', width: a.w }}>
              {a.text.split('\n').map((l, i) => <div key={i} dir={isRtlLine(l) ? 'rtl' : 'ltr'} style={{ textAlign: isRtlLine(l) ? 'right' : 'left' }}>{l || ' '}</div>)}
            </div>
          </foreignObject>
        )
        break
    }
    const b = annBounds(a)
    return (
      <g key={a.id} {...common} pointerEvents={tool === 'select' ? 'all' : 'none'}>
        {/* invisible hit area */}
        {tool === 'select' && <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="transparent" />}
        {el}
        {sel && <rect x={b.x - 3} y={b.y - 3} width={b.w + 6} height={b.h + 6} fill="none" stroke="#06c4b0" strokeWidth={1.5 / k} strokeDasharray={`${5 / k} ${4 / k}`} pointerEvents="none" />}
        {sel && 'w' in a && (
          <rect x={a.x + a.w - 6 / k} y={a.y + a.h - 6 / k} width={12 / k} height={12 / k} rx={3 / k} fill="#06c4b0" stroke="#fff" strokeWidth={1.5 / k} style={{ cursor: 'nwse-resize' }}
            onPointerDown={(e) => startDrag(e, a, 'resize')} />
        )}
      </g>
    )
  }

  const cursor = tool === 'select' ? 'default' : tool === 'text' ? 'text' : tool === 'image' ? (stamp ? 'copy' : 'not-allowed') : 'crosshair'

  return (
    <div className="mx-auto" style={{ width }}>
      <div ref={holder} className="relative overflow-hidden rounded-md bg-white shadow-lg ring-1 ring-slate-900/5" style={{ width, height, cursor }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {img ? <img src={img} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none" /> : <div className="absolute inset-0 flex items-center justify-center"><Loader2 className="animate-spin text-slate-300" /></div>}
        <svg className="absolute inset-0 touch-none" width={width} height={height} viewBox={`0 0 ${size.w} ${size.h}`}>
          {anns.map((a) => renderAnn(a))}
          {draftAnn && renderAnn(draftAnn, true)}
        </svg>
        {editing && editing.page === index && (
          <textarea
            autoFocus
            dir="auto"
            placeholder={t('ed.textPh')}
            value={editing.text}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => props.onEditText({ ...editing, text: e.target.value })}
            onBlur={() => props.onCommitText(editing)}
            onKeyDown={(e) => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) (e.target as HTMLTextAreaElement).blur() }}
            className="absolute z-10 resize rounded border border-dashed border-brand-500 bg-white/80 p-0 outline-none"
            style={{ left: editing.x * k, top: editing.y * k, font: `${settings.bold ? 700 : 400} ${settings.size * k}px ${TEXT_FONT}`, lineHeight: LINE_HEIGHT, color: settings.color, minWidth: 160, minHeight: settings.size * k * LINE_HEIGHT + 6 }}
            rows={Math.max(1, editing.text.split('\n').length)}
          />
        )}
      </div>
      <div className="py-2 text-center text-xs text-slate-400">{index + 1} / {doc.numPages}</div>
    </div>
  )
}

// ---------------- Editor ----------------
export default function EditorTool() {
  const { t, lang } = useI18n()
  const { toast } = useApp()
  const [pdf, setPdf] = useState<OpenedPdf | null>(null)
  const [anns, setAnns] = useState<Ann[]>([])
  const past = useRef<Ann[][]>([])
  const future = useRef<Ann[][]>([])
  const [, force] = useState(0)
  const [tool, setTool] = useState<Tool>('select')
  const [settings, setSettings] = useState<Settings>({ color: '#e11d48', hl: '#fde047', width: 2, size: 16, bold: false })
  const [selected, setSelected] = useState<string | null>(null)
  const [stamp, setStamp] = useState<Stamp | null>(null)
  const [sigOpen, setSigOpen] = useState(false)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [flatten, setFlatten] = useState(true)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ResultFile | null>(null)
  const [width, setWidth] = useState(800)
  const area = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const el = area.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(Math.min(900, el.clientWidth - 8)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [pdf])

  const snapshot = useCallback(() => { past.current.push(anns); future.current = []; force((x) => x + 1) }, [anns])
  const commit = useCallback((next: Ann[]) => { past.current.push(anns); future.current = []; setAnns(next); setResult(null) }, [anns])
  const undo = useCallback(() => { const p = past.current.pop(); if (p) { future.current.push(anns); setAnns(p); setSelected(null) } force((x) => x + 1) }, [anns])
  const redo = useCallback(() => { const f = future.current.pop(); if (f) { past.current.push(anns); setAnns(f) } force((x) => x + 1) }, [anns])
  const removeSelected = useCallback(() => { if (selected) { commit(anns.filter((a) => a.id !== selected)); setSelected(null) } }, [selected, anns, commit])

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo() }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) { e.preventDefault(); removeSelected() }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [undo, redo, removeSelected, selected])

  const open = async (files: File[]) => {
    const f = files[0]
    if (!f) return
    try {
      const o = await openPdfFile(f, lang)
      if (o.encrypted) { toast(t('common.error', { msg: 'Encrypted PDFs cannot be edited. Remove the password first.' }), 'error'); return }
      setPdf(o); setAnns([]); past.current = []; future.current = []; setResult(null)
    } catch { toast(t('pdf.invalid', { name: f.name }), 'error') }
  }

  const commitText = (e: Editing) => {
    setEditing(null)
    const text = e.text.replace(/\s+$/, '')
    const existing = e.id ? anns.find((a) => a.id === e.id) as TextAnn | undefined : undefined
    if (!text) { if (existing) commit(anns.filter((a) => a.id !== existing.id)); return }
    const size = existing?.size ?? settings.size
    const bold = existing?.bold ?? settings.bold
    const m = measureText(text, size, bold)
    if (existing) commit(anns.map((a) => (a.id === existing.id ? { ...existing, text, w: m.w, h: m.h } : a)))
    else commit([...anns, { id: uid(), page: e.page, type: 'text', x: e.x, y: e.y, w: m.w, h: m.h, text, size, color: settings.color, bold }])
  }

  const pickImage = async (f?: File) => {
    if (!f) return
    const src = await readAsDataURL(f)
    const img = await loadImage(src)
    const k = Math.min(1, 260 / Math.max(img.width, img.height))
    setStamp({ src, w: img.width * k, h: img.height * k })
    setTool('image')
    toast(t('ed.placeHint'))
  }

  const save = async () => {
    if (!pdf) return
    setBusy(true)
    try {
      const out = await saveAnnotated(pdf.bytes, pdf.doc, anns, flatten)
      const file = { name: `${baseName(pdf.name)}-edited.pdf`, blob: new Blob([out as BlobPart], { type: 'application/pdf' }) }
      setResult(file)
      downloadBlob(file.blob, file.name)
    } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') } finally { setBusy(false) }
  }

  // apply style changes to the selected annotation
  const sel = anns.find((a) => a.id === selected)
  const applyStyle = (patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }))
    if (!sel) return
    let n: Ann = sel
    if (patch.color && (sel.type === 'rect' || sel.type === 'arrow' || sel.type === 'text' || (sel.type === 'path' && sel.opacity === 1))) n = { ...n, color: patch.color } as Ann
    if (patch.hl && sel.type === 'path' && sel.opacity < 1) n = { ...sel, color: patch.hl }
    if (patch.width && (sel.type === 'rect' || sel.type === 'arrow' || (sel.type === 'path' && sel.opacity === 1))) n = { ...n, width: patch.width } as Ann
    if ((patch.size || patch.bold !== undefined) && sel.type === 'text') {
      const size = patch.size ?? sel.size, bold = patch.bold ?? sel.bold
      const m = measureText(sel.text, size, bold)
      n = { ...sel, size, bold, w: m.w, h: m.h }
    }
    if (n !== sel) commit(anns.map((a) => (a.id === sel.id ? n : a)))
  }

  if (!pdf) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('ed.empty')}</p>
        <Dropzone accept=".pdf,application/pdf" multiple={false} onFiles={(f) => void open(f)} hint={t('pdf.pdfHint')} />
      </div>
    )
  }

  const tools: { id: Tool; icon: typeof Type; label: string }[] = [
    { id: 'select', icon: MousePointer2, label: t('ed.tool.select') },
    { id: 'text', icon: Type, label: t('ed.tool.text') },
    { id: 'pen', icon: PenLine, label: t('ed.tool.pen') },
    { id: 'highlight', icon: Highlighter, label: t('ed.tool.highlight') },
    { id: 'rect', icon: Square, label: t('ed.tool.rect') },
    { id: 'arrow', icon: ArrowUpRight, label: t('ed.tool.arrow') },
    { id: 'redact', icon: Eraser, label: t('ed.tool.redact') },
  ]
  const showText = tool === 'text' || sel?.type === 'text'
  const showHl = tool === 'highlight' || (sel?.type === 'path' && sel.opacity < 1)

  return (
    <div className="space-y-4">
      <div className="card sticky top-16 z-20 flex flex-wrap items-center gap-1 bg-white/90 p-2 dark:bg-slate-900/90">
        {tools.map((x) => (
          <button key={x.id} title={x.label} aria-label={x.label} onClick={() => { setTool(x.id); setSelected(null) }}
            className={cn('btn h-9 px-2.5', tool === x.id ? 'bg-brand-500/15 text-brand-700 dark:text-brand-300' : 'text-slate-600 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:bg-white/10')}>
            <x.icon size={18} /><span className="hidden xl:inline">{x.label}</span>
          </button>
        ))}
        <button title={t('ed.tool.image')} onClick={() => imgRef.current?.click()} className={cn('btn h-9 px-2.5', tool === 'image' ? 'bg-brand-500/15 text-brand-700 dark:text-brand-300' : 'text-slate-600 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:bg-white/10')}>
          <ImageIcon size={18} /><span className="hidden xl:inline">{t('ed.tool.image')}</span>
        </button>
        <input ref={imgRef} type="file" accept="image/*" hidden onChange={(e) => { void pickImage(e.target.files?.[0]); e.target.value = '' }} />
        <button title={t('ed.signature')} onClick={() => setSigOpen(true)} className="btn h-9 px-2.5 text-slate-600 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:bg-white/10">
          <Signature size={18} /><span className="hidden xl:inline">{t('ed.signature')}</span>
        </button>
        <div className="mx-1 h-6 w-px bg-slate-200 dark:bg-slate-700" />
        <div className="flex items-center gap-1">
          {(showHl ? HL_COLORS : COLORS).map((c) => (
            <button key={c} onClick={() => applyStyle(showHl ? { hl: c } : { color: c })} className={cn('h-6 w-6 rounded-full border', (showHl ? settings.hl : settings.color) === c ? 'ring-2 ring-brand-500 ring-offset-1 dark:ring-offset-slate-900' : 'border-slate-300 dark:border-slate-600')} style={{ background: c }} />
          ))}
        </div>
        {showText ? (
          <>
            <select className="input h-9 w-20 py-0" title={t('ed.fontSize')} value={sel?.type === 'text' ? Math.round(sel.size) : settings.size} onChange={(e) => applyStyle({ size: Number(e.target.value) })}>
              {[10, 12, 14, 16, 18, 22, 28, 36, 48].map((s) => <option key={s} value={s}>{s}</option>)}
              {sel?.type === 'text' && ![10, 12, 14, 16, 18, 22, 28, 36, 48].includes(Math.round(sel.size)) && <option value={Math.round(sel.size)}>{Math.round(sel.size)}</option>}
            </select>
            <button className={cn('btn-icon', (sel?.type === 'text' ? sel.bold : settings.bold) ? 'bg-brand-500/15 text-brand-700' : 'btn-ghost')} onClick={() => applyStyle({ bold: !(sel?.type === 'text' ? sel.bold : settings.bold) })}><Bold size={16} /></button>
          </>
        ) : (
          <input type="range" min={1} max={10} value={settings.width} title={t('common.width')} onChange={(e) => applyStyle({ width: Number(e.target.value) })} className="w-24 accent-brand-500" />
        )}
        <div className="mx-1 h-6 w-px bg-slate-200 dark:bg-slate-700" />
        <button className="btn-icon btn-ghost" title={t('common.undo')} disabled={!past.current.length} onClick={undo}><Undo2 size={18} /></button>
        <button className="btn-icon btn-ghost" title={t('common.redo')} disabled={!future.current.length} onClick={redo}><Redo2 size={18} /></button>
        <button className="btn-icon btn-ghost text-rose-500" title={t('ed.deleteSel')} disabled={!selected} onClick={removeSelected}><Trash2 size={17} /></button>
        <span className="chip ms-auto hidden md:inline-flex">{t('ed.annCount', { n: anns.length })}</span>
        <button className="btn-primary" disabled={busy} onClick={() => void save()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />}{t('ed.save')}</button>
      </div>

      {(tool === 'text' || tool === 'image') && <p className="text-center text-xs text-slate-500">{tool === 'text' ? t('ed.textHint') : t('ed.placeHint')}</p>}
      {anns.some((a) => a.type === 'redact') && (
        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input type="checkbox" className="accent-brand-500" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} />{t('ed.flatten')}
        </label>
      )}
      {busy && <Progress value={null} label={t('pdf.saving')} />}
      {result && <ResultCard files={[result]} onDownload={(f) => downloadBlob(f.blob, f.name)} />}

      <div ref={area} className="space-y-4 rounded-2xl bg-slate-200/50 p-2 py-6 dark:bg-slate-900/50">
        {Array.from({ length: pdf.doc.numPages }, (_, i) => (
          <PageView
            key={i}
            doc={pdf.doc}
            index={i}
            width={width}
            anns={anns.filter((a) => a.page === i)}
            tool={tool}
            settings={settings}
            selected={selected}
            stamp={stamp}
            editing={editing}
            onAdd={(a) => { commit([...anns, a]); if (a.type === 'image') { setTool('select'); setSelected(a.id) } }}
            onLive={(a) => { setAnns((as) => as.map((x) => (x.id === a.id ? a : x))); setResult(null) }}
            onBeginChange={snapshot}
            onSelect={setSelected}
            onEditText={(e) => { if (e && e.id) setSelected(null); setEditing(e) }}
            onCommitText={commitText}
            onStamped={() => {}}
          />
        ))}
      </div>
      {sigOpen && <SignaturePad onClose={() => setSigOpen(false)} onDone={(src, w, h) => { setStamp({ src, w, h }); setTool('image'); setSigOpen(false); toast(t('ed.placeHint')) }} />}
    </div>
  )
}
