import { useMemo, useRef, useState } from 'react'
import { CheckSquare, FileDown, FilePlus2, Loader2, RotateCcw, RotateCw, Scissors, Square, Trash2 } from 'lucide-react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { Dropzone } from '@/components/ui/Dropzone'
import { assemblePdf } from '@/lib/pdfOps'
import { baseName, cn, downloadBlob, errorMessage, moveItem, uid } from '@/lib/utils'
import { openPdfFile } from '../openPdf'
import { ResultCard, SortableGrid, type ResultFile } from '../shared'
import { useThumbnails } from '../useThumbnails'

interface Item { key: string; src: number; index: number; rotate: number }

export default function OrganizeTool() {
  const { t, lang } = useI18n()
  const { toast } = useApp()
  const [docs, setDocs] = useState<PDFDocumentProxy[]>([])
  const [bytes, setBytes] = useState<Uint8Array[]>([])
  const [name, setName] = useState('document')
  const [items, setItems] = useState<Item[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ResultFile | null>(null)
  const addRef = useRef<HTMLInputElement>(null)

  const wanted = useMemo(() => items.map((i) => ({ id: String(i.src), doc: docs[i.src], page: i.index })), [items, docs])
  const thumbs = useThumbnails(wanted, 200)

  const add = async (files: File[]) => {
    let d = docs, b = bytes, its = items
    for (const f of files) {
      try {
        const o = await openPdfFile(f, lang)
        if (o.encrypted) throw new Error('encrypted')
        const src = d.length
        d = [...d, o.doc]; b = [...b, o.bytes]
        its = [...its, ...Array.from({ length: o.doc.numPages }, (_, i) => ({ key: uid(), src, index: i, rotate: 0 }))]
        if (src === 0) setName(baseName(f.name))
      } catch { toast(t('pdf.invalid', { name: f.name }), 'error') }
    }
    setDocs(d); setBytes(b); setItems(its); setResult(null)
  }

  const toggle = (k: string) => setSelected((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const rotate = (keys: Set<string> | string[], deg: number) => { const ks = new Set(keys); setItems((its) => its.map((i) => (ks.has(i.key) ? { ...i, rotate: (i.rotate + deg + 360) % 360 } : i))); setResult(null) }
  const remove = (keys: Set<string> | string[]) => { const ks = new Set(keys); setItems((its) => its.filter((i) => !ks.has(i.key))); setSelected(new Set()); setResult(null) }

  const build = async (only?: Set<string>) => {
    const list = only ? items.filter((i) => only.has(i.key)) : items
    if (!list.length) { toast(t('org.noPages')); return }
    setBusy(true)
    try {
      const out = await assemblePdf(bytes, list.map((i) => ({ src: i.src, index: i.index, rotate: i.rotate })), name)
      const file = { name: `${name}${only ? '-extract' : '-organized'}.pdf`, blob: new Blob([out as BlobPart], { type: 'application/pdf' }) }
      setResult(file)
      downloadBlob(file.blob, file.name)
    } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') } finally { setBusy(false) }
  }

  if (!docs.length) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('org.empty')}</p>
        <Dropzone accept=".pdf,application/pdf" multiple onFiles={(f) => void add(f)} hint={t('pdf.pdfHint')} />
      </div>
    )
  }

  const nSel = selected.size
  return (
    <div className="space-y-4">
      <div className="card sticky top-16 z-20 flex flex-wrap items-center gap-2 bg-white/90 p-2 dark:bg-slate-900/90">
        <button className="btn-ghost" onClick={() => setSelected(nSel === items.length ? new Set() : new Set(items.map((i) => i.key)))}>
          {nSel === items.length ? <CheckSquare size={16} /> : <Square size={16} />}{nSel === items.length ? t('common.selectNone') : t('common.selectAll')}
        </button>
        <span className="chip">{t('org.selected', { n: nSel })}</span>
        <button className="btn-ghost" disabled={!nSel} onClick={() => rotate(selected, 90)}><RotateCw size={16} />{t('org.rotateSel')}</button>
        <button className="btn-ghost text-rose-500" disabled={!nSel} onClick={() => remove(selected)}><Trash2 size={16} />{t('org.deleteSel')}</button>
        <button className="btn-ghost" disabled={!nSel || busy} onClick={() => void build(selected)}><Scissors size={16} />{t('org.extract')}</button>
        <button className="btn-ghost" onClick={() => addRef.current?.click()}><FilePlus2 size={16} />{t('org.insert')}</button>
        <input ref={addRef} type="file" accept=".pdf,application/pdf" multiple hidden onChange={(e) => { void add(Array.from(e.target.files ?? [])); e.target.value = '' }} />
        <button className="btn-primary ms-auto" disabled={busy || !items.length} onClick={() => void build()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />}{t('org.save')}</button>
      </div>
      <p className="text-xs text-slate-500">{t('org.clickHint')} · {t('common.pages', { n: items.length })}</p>
      {result && <ResultCard files={[result]} onDownload={(f) => downloadBlob(f.blob, f.name)} />}

      <SortableGrid
        items={items}
        getKey={(i) => i.key}
        onReorder={(a, b) => { setItems((its) => moveItem(its, a, b)); setResult(null) }}
        render={(it, idx) => {
          const sel = selected.has(it.key)
          const th = thumbs[`${it.src}:${it.index}`]
          return (
            <div className={cn('group rounded-2xl border-2 bg-white/70 p-2 transition dark:bg-slate-800/60', sel ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/30' : 'border-transparent hover:border-slate-300 dark:hover:border-slate-600')}>
              <button className="block w-full" onClick={() => toggle(it.key)} aria-pressed={sel}>
                <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-900">
                  {th ? <img src={th} alt="" draggable={false} className="max-h-full max-w-full shadow transition-transform duration-300" style={{ transform: `rotate(${it.rotate}deg)` }} /> : <Loader2 size={18} className="animate-spin text-slate-300" />}
                </div>
              </button>
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <span className={cn('flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-[11px] font-semibold', sel ? 'bg-brand-500 text-white' : 'bg-slate-900/5 text-slate-500 dark:bg-white/10')}>{idx + 1}</span>
                {docs.length > 1 && <span className="text-[10px] text-slate-400">#{it.src + 1}·p{it.index + 1}</span>}
                <div className="flex opacity-70 transition group-hover:opacity-100">
                  <button className="rounded p-1 hover:bg-slate-900/5 dark:hover:bg-white/10" title={t('common.rotateLeft')} onClick={() => rotate([it.key], -90)}><RotateCcw size={14} /></button>
                  <button className="rounded p-1 hover:bg-slate-900/5 dark:hover:bg-white/10" title={t('common.rotateRight')} onClick={() => rotate([it.key], 90)}><RotateCw size={14} /></button>
                  <button className="rounded p-1 text-rose-500 hover:bg-rose-500/10" title={t('common.delete')} onClick={() => remove([it.key])}><Trash2 size={14} /></button>
                </div>
              </div>
            </div>
          )
        }}
      />
    </div>
  )
}
