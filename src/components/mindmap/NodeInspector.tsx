import { useEffect, useState } from 'react'
import type MindElixir from 'mind-elixir'
import type { NodeObj } from 'mind-elixir'
import { Bold, Eraser, Link2, MousePointerClick, Sparkles, StickyNote, Tags } from 'lucide-react'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'

const SWATCHES = ['', '#ffffff', '#f1f5f9', '#fde68a', '#fecaca', '#bbf7d0', '#bae6fd', '#ddd6fe', '#fbcfe8', '#0e7490', '#0f766e', '#7c3aed', '#be123c', '#1e293b']
const TEXT_SWATCHES = ['', '#0f172a', '#334155', '#ffffff', '#0e7490', '#047857', '#7c3aed', '#be123c', '#b45309']
const ICONS = ['⭐', '🎯', '✅', '❌', '⚠️', '💡', '📌', '🔥', '🚀', '📅', '💰', '📚', '🧠', '❓', '❗', '1️⃣', '2️⃣', '3️⃣', '👍', '👎', '❤️', '🔒', '🏁', '🧩']
const SIZES = ['', '12px', '14px', '16px', '18px', '22px', '28px', '36px']

interface Props {
  mind: MindElixir | null
  node: NodeObj | null
  version: number
  onAiExpand: () => void
}

function Swatches({ value, options, onPick, noneLabel }: { value?: string; options: string[]; onPick: (c: string) => void; noneLabel: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {options.map((c) => (
        <button
          key={c || 'none'}
          type="button"
          title={c || noneLabel}
          onClick={() => onPick(c)}
          className={cn('h-6 w-6 rounded-full border transition hover:scale-110', (value ?? '') === c ? 'ring-2 ring-brand-500 ring-offset-1 dark:ring-offset-slate-900' : 'border-slate-300 dark:border-slate-600')}
          style={c ? { background: c } : { background: 'linear-gradient(135deg, transparent 45%, #ef4444 45% 55%, transparent 55%)' }}
        />
      ))}
      <input type="color" className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0" value={value && value.startsWith('#') ? value : '#06c4b0'} onChange={(e) => onPick(e.target.value)} />
    </div>
  )
}

export function NodeInspector({ mind, node, version, onAiExpand }: Props) {
  const { t } = useI18n()
  const [topic, setTopic] = useState('')
  const [tags, setTags] = useState('')
  const [link, setLink] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    setTopic(node?.topic ?? '')
    setTags((node?.tags ?? []).map((x) => (typeof x === 'string' ? x : x.text)).join(', '))
    setLink(node?.hyperLink ?? '')
    setNote(node?.note ?? '')
  }, [node, version])

  if (!mind || !node) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
        <MousePointerClick size={28} className="text-brand-400" />
        {t('mm.insp.noSelection')}
      </div>
    )
  }

  const tpc = () => { try { return mind.findEle(node.id) } catch { return null } }
  const patch = (p: Partial<NodeObj>) => {
    const el = tpc()
    if (el) void mind.reshapeNode(el, p)
  }
  const style = node.style ?? {}

  return (
    <div className="scrollbar-thin h-full space-y-4 overflow-y-auto p-4 text-sm">
      <div>
        <span className="label">{t('mm.insp.topic')}</span>
        <textarea
          className="input min-h-[60px] resize-y"
          dir="auto"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          onBlur={() => { const el = tpc(); if (el && topic.trim() && topic !== node.topic) void mind.setNodeTopic(el, topic.trim()) }}
        />
      </div>

      <button className="btn w-full bg-gradient-to-r from-brand-500 to-cyan-600 text-white hover:opacity-95" onClick={onAiExpand}>
        <Sparkles size={16} />{t('mm.aiExpand')}
      </button>

      <div>
        <span className="label">{t('mm.insp.bg')}</span>
        <Swatches value={style.background} options={SWATCHES} noneLabel={t('mm.insp.none')} onPick={(c) => patch({ style: { background: c } })} />
      </div>
      <div>
        <span className="label">{t('mm.insp.text')}</span>
        <Swatches value={style.color} options={TEXT_SWATCHES} noneLabel={t('mm.insp.none')} onPick={(c) => patch({ style: { color: c } })} />
      </div>
      {node.parent && (
        <div>
          <span className="label">{t('mm.insp.branch')}</span>
          <Swatches value={node.branchColor} options={['', '#06b6d4', '#14b8a6', '#8b5cf6', '#f59e0b', '#ec4899', '#3b82f6', '#22c55e', '#ef4444']} noneLabel={t('mm.insp.none')} onPick={(c) => patch({ branchColor: c || undefined })} />
        </div>
      )}
      <div className="flex items-end gap-2">
        <label className="flex-1">
          <span className="label">{t('mm.insp.fontSize')}</span>
          <select className="input" value={style.fontSize ?? ''} onChange={(e) => patch({ style: { fontSize: e.target.value } })}>
            {SIZES.map((s) => <option key={s} value={s}>{s || '—'}</option>)}
          </select>
        </label>
        <button
          className={cn('btn-icon border', style.fontWeight === 'bold' ? 'border-brand-400 bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700')}
          title={t('mm.insp.bold')}
          onClick={() => patch({ style: { fontWeight: style.fontWeight === 'bold' ? '' : 'bold' } })}
        ><Bold size={16} /></button>
        <button className="btn-icon border border-slate-200 dark:border-slate-700" title={t('mm.insp.clearStyle')} onClick={() => patch({ style: { background: '', color: '', fontSize: '', fontWeight: '' }, branchColor: undefined })}><Eraser size={16} /></button>
      </div>

      <div>
        <span className="label">{t('mm.insp.icons')}</span>
        <div className="flex flex-wrap gap-1">
          {ICONS.map((ic) => {
            const on = node.icons?.includes(ic)
            return (
              <button key={ic} type="button" onClick={() => patch({ icons: on ? node.icons!.filter((x) => x !== ic) : [...(node.icons ?? []), ic] })}
                className={cn('h-8 w-8 rounded-lg text-base transition hover:bg-slate-900/5 dark:hover:bg-white/10', on && 'bg-brand-500/15 ring-1 ring-brand-400')}>{ic}</button>
            )
          })}
        </div>
      </div>

      <label className="block">
        <span className="label flex items-center gap-1"><Tags size={12} />{t('mm.insp.tags')} <span className="text-slate-400">· {t('mm.insp.tagsHint')}</span></span>
        <input className="input" dir="auto" value={tags} onChange={(e) => setTags(e.target.value)}
          onBlur={() => patch({ tags: tags.split(/[,،]/).map((s) => s.trim()).filter(Boolean) })} />
      </label>
      <label className="block">
        <span className="label flex items-center gap-1"><Link2 size={12} />{t('mm.insp.link')}</span>
        <input className="input" dir="ltr" type="url" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)}
          onBlur={() => {
            const v = link.trim()
            if (v && !/^(https?:|mailto:)/i.test(v)) { setLink(`https://${v}`); patch({ hyperLink: `https://${v}` }) } else patch({ hyperLink: v || undefined })
          }} />
      </label>
      <label className="block">
        <span className="label flex items-center gap-1"><StickyNote size={12} />{t('mm.insp.note')}</span>
        <textarea className="input min-h-[110px] resize-y" dir="auto" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note !== (node.note ?? '')) patch({ note: note || undefined }) }} />
      </label>
    </div>
  )
}
