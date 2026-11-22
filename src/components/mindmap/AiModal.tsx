import { useEffect, useRef, useState } from 'react'
import type { NodeObj } from 'mind-elixir'
import { Cpu, KeyRound, Loader2, Sparkles, Wand2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Segmented } from '@/components/ui/Segmented'
import { Slider } from '@/components/ui/Slider'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { expandNode, GeminiError, generateMap, getGeminiKey } from '@/services/gemini'
import { errorMessage } from '@/lib/utils'
import { hasArabic, nodePath } from './model'
import { browserAiStatus, browserExpandNode, browserGenerateMap } from '@/services/browserAi'
import { frameworkChildren, textToMap, topicFramework } from './localGen'
import { prefs } from '@/services/storage'

type Engine = 'gemini' | 'browser' | 'local'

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
  const [browserAi, setBrowserAi] = useState<'ready' | 'download' | 'none'>('none')
  const [browserAr, setBrowserAr] = useState(false)
  const [engine, setEngine] = useState<Engine>(() => {
    const saved = prefs.get('ai.engine') as Engine | null
    if (saved === 'local' || (saved === 'gemini' && hasKey)) return saved
    return hasKey ? 'gemini' : 'local'
  })
  const [dl, setDl] = useState<number | null>(null)
  useEffect(() => {
    let alive = true
    void browserAiStatus().then(({ state, arabic }) => {
      if (!alive) return
      setBrowserAi(state)
      setBrowserAr(arabic)
      // only switch automatically when the on-device model is already there (no surprise downloads)
      if (state !== 'none' && (prefs.get('ai.engine') === 'browser' || (state === 'ready' && !hasKey && !prefs.get('ai.engine')))) setEngine('browser')
    })
    return () => { alive = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const pickEngine = (e: Engine) => { setEngine(e); prefs.set('ai.engine', e) }

  const close = () => { abort.current?.abort(); props.onClose() }

  const run = async () => {
    abort.current = new AbortController()
    setBusy(true)
    try {
      const onDl = (p: number) => setDl(p)
      if (props.mode === 'generate') {
        const o = { source: source.trim(), mode: srcMode, lang: outLang, depth, signal: abort.current.signal }
        const root = engine === 'gemini' ? await generateMap(o)
          : engine === 'browser' ? await browserGenerateMap(o, onDl)
          : srcMode === 'text' ? textToMap(o.source, { lang: outLang }) : topicFramework(o.source, outLang, depth)
        props.onGenerated(root)
        toast(t('mm.ai.done'), 'success')
      } else {
        const existing = (props.node.children ?? []).map((c) => c.topic)
        const o = { path: nodePath(props.node), existing, count, lang: outLang, signal: abort.current.signal }
        const kids = engine === 'gemini' ? await expandNode(o) : engine === 'browser' ? await browserExpandNode(o, onDl) : frameworkChildren(existing, count, outLang)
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
      setDl(null)
    }
  }

  const canRun = (engine !== 'gemini' || hasKey) && !busy && (props.mode === 'expand' || source.trim().length > 1)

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
            {busy ? (dl != null && dl < 1 ? t('mm.ai.downloading', { p: Math.round(dl * 100) }) : engine === 'gemini' ? t('mm.ai.generating') : t('mm.ai.working')) : engine === 'local' ? t('mm.ai.build') : t('mm.ai.generate')}
          </button>
        </>
      }
    >
      <div className="mb-4">
        <span className="label">{t('mm.ai.engine')}</span>
        <div className="grid gap-2 sm:grid-cols-3">
          {([
            ['local', Wand2, t('mm.ai.engine.local'), t('mm.ai.engine.localSub')],
            ['browser', Cpu, t('mm.ai.engine.browser'), browserAi === 'none' ? t('mm.ai.engine.browserNone') : (browserAi === 'download' ? t('mm.ai.engine.browserDl') : t('mm.ai.engine.browserSub')) + (browserAr ? '' : ` ${t('mm.ai.engine.browserEn')}`)],
            ['gemini', Sparkles, 'Gemini', hasKey ? t('mm.ai.engine.geminiSub') : t('mm.ai.engine.geminiNoKey')],
          ] as const).map(([id, Icon, name, sub]) => (
            <button key={id} type="button" disabled={id === 'browser' && browserAi === 'none'} onClick={() => pickEngine(id)}
              className={`rounded-xl border p-2.5 text-start transition disabled:cursor-not-allowed disabled:opacity-50 ${engine === id ? 'border-brand-400 bg-brand-500/10' : 'border-slate-200 hover:bg-slate-900/5 dark:border-slate-700 dark:hover:bg-white/5'}`}>
              <span className="flex items-center gap-1.5 text-sm font-semibold"><Icon size={15} className="text-brand-500" />{name}</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-slate-500 dark:text-slate-400">{sub}</span>
            </button>
          ))}
        </div>
        {engine === 'local' && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{props.mode === 'expand' ? t('mm.ai.localExpandNote') : srcMode === 'text' ? t('mm.ai.localTextNote') : t('mm.ai.localTopicNote')}</p>}
      </div>
      {engine === 'gemini' && !hasKey && (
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
