import { useCallback, useEffect, useState } from 'react'
import type MindElixir from 'mind-elixir'
import { Copy, Eye, Loader2, Maximize2, Presentation, TriangleAlert } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { putMap } from '@/services/storage'
import { navigate } from '@/store/route'
import { errorMessage } from '@/lib/utils'
import { MindCanvas } from './MindCanvas'
import { Presenter } from './Presenter'
import { decodeShare, type SharePayload } from './share'
import { hasArabic, newMapDoc } from './model'

const noop = () => {}

export default function SharedView({ code }: { code: string }) {
  const { t, lang } = useI18n()
  const { theme, toast } = useApp()
  const [payload, setPayload] = useState<SharePayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mind, setMind] = useState<MindElixir | null>(null)
  const [presenting, setPresenting] = useState(false)

  useEffect(() => {
    let alive = true
    setPayload(null); setError(null)
    decodeShare(code).then((p) => { if (alive) setPayload(p) }, (e) => { if (alive) setError(errorMessage(e)) })
    return () => { alive = false }
  }, [code])

  const getData = useCallback(() => payload!.data, [payload])
  const onReady = useCallback((m: MindElixir) => setMind(m), [])

  const saveCopy = async () => {
    if (!payload) return
    const d = newMapDoc('', JSON.parse(JSON.stringify(payload.data.nodeData)), payload.data.direction)
    d.data.arrows = payload.data.arrows ?? []
    d.data.summaries = payload.data.summaries ?? []
    d.theme = payload.theme
    await putMap(d)
    toast(t('share.saved'), 'success')
    navigate(`mindmap/${d.id}`)
  }

  if (error) {
    return (
      <div className="mx-auto mt-16 max-w-md p-6 text-center">
        <TriangleAlert className="mx-auto mb-3 text-amber-500" size={32} />
        <p className="font-semibold">{t('share.invalid')}</p>
        <a href="#/mindmap" className="btn-primary mt-5 inline-flex">{t('share.openStudio')}</a>
      </div>
    )
  }
  if (!payload) return <div className="flex h-[60vh] items-center justify-center text-slate-400"><Loader2 className="animate-spin" /></div>

  const rtl = lang === 'ar' || hasArabic(payload.data.nodeData.topic)
  return (
    <div className="flex h-[calc(100dvh-3.5rem)] min-h-0 flex-1 flex-col">
      <div className="glass flex flex-wrap items-center gap-2 border-x-0 border-t-0 px-3 py-2">
        <span className="chip bg-brand-500/10 text-brand-700 dark:text-brand-300"><Eye size={13} />{t('share.readOnly')}</span>
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold" dir="auto">{payload.data.nodeData.topic}</h1>
        <button className="btn-ghost px-2.5" title={t('mm.fit')} disabled={!mind} onClick={() => mind?.scaleFit()}><Maximize2 size={16} /></button>
        <button className="btn-outline px-3" disabled={!mind} onClick={() => setPresenting(true)}><Presentation size={16} /><span className="hidden sm:inline">{t('mm.present')}</span></button>
        <button className="btn-primary px-3" onClick={() => void saveCopy()}><Copy size={16} />{t('share.saveCopy')}</button>
      </div>
      <div className="relative min-h-0 flex-1">
        <MindCanvas
          key={code}
          getData={getData}
          dark={theme === 'dark'}
          rtl={rtl}
          themeId={payload.theme}
          readOnly
          aiLabel=""
          onReady={onReady}
          onChange={noop}
          onSelect={noop}
          onFocusChange={noop}
          onAiExpand={noop}
          onDispose={noop}
        />
      </div>
      {presenting && <Presenter data={payload.data} dark={theme === 'dark'} rtl={rtl} themeId={payload.theme} onClose={() => setPresenting(false)} />}
    </div>
  )
}
