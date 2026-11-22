import { useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, Download, GripVertical } from 'lucide-react'
import { useI18n } from '@/i18n'
import { Segmented } from '@/components/ui/Segmented'
import { cn, formatBytes } from '@/lib/utils'
import type { Margin, Orientation, PageSize } from '@/lib/pdfBuild'

/** Grid with HTML5 drag-and-drop reordering (desktop) – items also expose move buttons for touch. */
export function SortableGrid<T>({ items, getKey, onReorder, render, className }: {
  items: T[]
  getKey: (t: T) => string
  onReorder: (from: number, to: number) => void
  render: (item: T, index: number, dragging: boolean) => ReactNode
  className?: string
}) {
  const [drag, setDrag] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const dragRef = useRef<number | null>(null)
  return (
    <div className={cn('grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6', className)}>
      {items.map((it, i) => (
        <div
          key={getKey(it)}
          draggable
          onDragStart={(e) => { dragRef.current = i; setDrag(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)) }}
          onDragEnd={() => { setDrag(null); setOver(null); dragRef.current = null }}
          onDragOver={(e) => { e.preventDefault(); if (over !== i) setOver(i) }}
          onDrop={(e) => { e.preventDefault(); const from = dragRef.current; if (from != null && from !== i) onReorder(from, i); setDrag(null); setOver(null) }}
          className={cn('relative rounded-2xl transition', over === i && drag !== i && 'ring-2 ring-brand-400 ring-offset-2 ring-offset-transparent', drag === i && 'opacity-40')}
        >
          {render(it, i, drag === i)}
        </div>
      ))}
    </div>
  )
}

export function DragHandle() {
  const { t } = useI18n()
  return <span title={t('pdf.dragHint')} className="cursor-grab text-slate-400 active:cursor-grabbing"><GripVertical size={14} /></span>
}

export interface LayoutOpts { pageSize: PageSize; orientation: Orientation; margin: Margin }

export function PageLayoutOptions({ value, onChange }: { value: LayoutOpts; onChange: (v: LayoutOpts) => void }) {
  const { t } = useI18n()
  return (
    <div className="space-y-3">
      <div>
        <span className="label">{t('pdf.pageSize')}</span>
        <Segmented value={value.pageSize} onChange={(pageSize) => onChange({ ...value, pageSize })}
          options={[{ value: 'fit', label: t('pdf.size.fit') }, { value: 'a4', label: t('pdf.size.a4') }, { value: 'letter', label: t('pdf.size.letter') }]} />
      </div>
      {value.pageSize !== 'fit' && (
        <div>
          <span className="label">{t('pdf.orientation')}</span>
          <Segmented value={value.orientation} onChange={(orientation) => onChange({ ...value, orientation })}
            options={[{ value: 'auto', label: t('pdf.orient.auto') }, { value: 'portrait', label: t('pdf.orient.portrait') }, { value: 'landscape', label: t('pdf.orient.landscape') }]} />
        </div>
      )}
      <div>
        <span className="label">{t('pdf.margin')}</span>
        <Segmented value={value.margin} onChange={(margin) => onChange({ ...value, margin })}
          options={[{ value: 'none', label: t('pdf.margin.none') }, { value: 'small', label: t('pdf.margin.small') }, { value: 'large', label: t('pdf.margin.large') }]} />
      </div>
    </div>
  )
}

export interface ResultFile { name: string; blob: Blob }

export function ResultCard({ files, before, onDownload, extra }: { files: ResultFile[]; before?: number; onDownload: (f: ResultFile) => void; extra?: ReactNode }) {
  const { t } = useI18n()
  const total = files.reduce((s, f) => s + f.blob.size, 0)
  const pct = before ? Math.round((1 - total / before) * 100) : null
  return (
    <div className="card animate-fade-in border-emerald-300/60 p-5 dark:border-emerald-500/30">
      <div className="mb-3 flex items-center gap-2 font-semibold text-emerald-600 dark:text-emerald-400"><CheckCircle2 size={20} />{t('pdf.ready')}</div>
      {before != null && (
        <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
          <span className="chip">{t('pdf.sizeBefore')}: {formatBytes(before)}</span>
          <span className="chip">{t('pdf.sizeAfter')}: {formatBytes(total)}</span>
          {pct != null && <span className={cn('chip font-semibold', pct > 0 ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300')}>{pct > 0 ? `−${pct}%` : `+${Math.abs(pct)}%`}</span>}
        </div>
      )}
      <ul className="space-y-2">
        {files.map((f) => (
          <li key={f.name} className="flex items-center gap-3 rounded-xl bg-white/60 px-3 py-2 dark:bg-slate-800/50">
            <span className="min-w-0 flex-1 truncate text-sm font-medium" dir="auto">{f.name}</span>
            <span className="text-xs text-slate-400">{formatBytes(f.blob.size)}</span>
            <button className="btn-primary py-1.5" onClick={() => onDownload(f)}><Download size={15} />{t('common.download')}</button>
          </li>
        ))}
      </ul>
      {extra}
    </div>
  )
}
