import { useRef, useState } from 'react'
import type { NodeObj } from 'mind-elixir'
import { KeyRound, Loader2, Sparkles } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Segmented } from '@/components/ui/Segmented'
import { Slider } from '@/components/ui/Slider'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { expandNode, GeminiError, generateMap, getGeminiKey } from '@/services/gemini'
import { errorMessage } from '@/lib/utils'
import { hasArabic, nodePath } from './model'

type OutLang = 'ar' | 'en'

interface GenProps {
  mode: 'generate'
  onClose: () => void
  onGenerated: (root: NodeObj) => void
}
interface ExpProps {
  mode: 'expand'
  node: NodeObj
  onClose: () => void
  onExpanded: (children: NodeObj[]) => void
}

export function AiModal(props: GenProps | ExpProps) {
  const { t, lang } = useI18n()
  const { toast } = useApp()
  const [source, setSource] = useState('')
  const [srcMode, setSrcMode] = useState<'topic' | 'text'>('topic')
  const [depth, setDepth] = useState(3)
  const [count, setCount] = useState(5)
  const initialLang: OutLang = props.mode === 'expand' ? (hasArabic(nodePath(props.node).join(' ')) ? 'ar' : 'en') : lang
  const [outLang, setOutLang] = useState<OutLang>(initialLang)
  const [busy, setBusy] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const hasKey = !!getGeminiKey()

  const close = () => { abort.current?.abort(); props.onClose() }

  const run = async () => {
    abort.current = new AbortController()
    setBusy(true)
    try {
      if (props.mode === 'generate') {
        const root = await generateMap({ source: source.trim(), mode: srcMode, lang: outLang, depth, signal: abort.current.signal })
        props.onGenerated(root)
        toast(t('mm.ai.done'), 'success')
      } else {
        const existing = (props.node.children ?? []).map((c) => c.topic)
        const kids = await expandNode({ path: nodePath(props.node), existing, count, lang: outLang, signal: abort.current.signal })
        props.onExpanded(kids)
        toast(t('mm.ai.expandDone', { n: kids.length }), 'success')
      }
      props.onClose()
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      if (e instanceof GeminiError && e.code === 'busy') toast(t('mm.ai.busy'), 'error')
      else toast(t('common.error', { msg: errorMessage(e) }), 'error')
    } finally {
      setBusy(false)
    }
  }

  const canRun = hasKey && !busy && (props.mode === 'expand' || source.trim().length > 1)

  return (
    <Modal
      open
      onClose={close}
      size="lg"
      title={<span className="flex items-center gap-2"><Sparkles size={18} className="text-brand-500" />{props.mode === 'generate' ? t('mm.ai.title') : t('mm.ai.expandTitle')}</span>}
      footer={
        <>
          <button className="btn-ghost" onClick={close}>{t('common.cancel')}</button>
          <button className="btn-primary" disabled={!canRun} onClick={run}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {busy ? t('mm.ai.generating') : t('mm.ai.generate')}
          </button>
        </>
      }
    >
      {!hasKey && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300/60 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <KeyRound size={18} />
          <span className="flex-1">{t('mm.ai.noKey')}</span>
          <a href="#/settings" className="btn-outline py-1.5" onClick={props.onClose}>{t('mm.ai.goSettings')}</a>
        </div>
      )}
      {props.mode === 'generate' ? (
        <div className="space-y-4">
          <Segmented value={srcMode} onChange={setSrcMode} options={[{ value: 'topic', label: t('mm.ai.mode.topic') }, { value: 'text', label: t('mm.ai.mode.text') }]} />
          {srcMode === 'topic' ? (
            <input className="input" dir="auto" autoFocus value={source} onChange={(e) => setSource(e.target.value)} placeholder={t('mm.ai.topicPh')} onKeyDown={(e) => { if (e.key === 'Enter' && canRun) void run() }} />
          ) : (
            <textarea className="input min-h-[220px]" dir="auto" autoFocus value={source} onChange={(e) => setSource(e.target.value)} placeholder={t('mm.ai.textPh')} />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Slider label={t('mm.ai.depth')} value={depth} min={2} max={4} onChange={setDepth} />
            <div>
              <span className="label">{t('mm.ai.outputLang')}</span>
              <Segmented value={outLang} onChange={setOutLang} options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('mm.ai.expandFor', { name: props.node.topic })}</p>
          <p className="text-xs text-slate-400" dir="auto">{nodePath(props.node).join(' › ')}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Slider label={t('mm.ai.count')} value={count} min={3} max={8} onChange={setCount} />
            <div>
              <span className="label">{t('mm.ai.outputLang')}</span>
              <Segmented value={outLang} onChange={setOutLang} options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
