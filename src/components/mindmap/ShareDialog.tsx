import { useEffect, useState } from 'react'
import type { MindElixirData } from 'mind-elixir'
import { Check, Copy, Link2, Loader2, Share2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { errorMessage } from '@/lib/utils'
import { encodeShare, shareUrl } from './share'
import type { MapThemeId } from './theme'

export function ShareDialog({ data, theme, onClose }: { data: MindElixirData; theme?: MapThemeId; onClose: () => void }) {
  const { t } = useI18n()
  const { toast } = useApp()
  const [url, setUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let alive = true
    encodeShare({ data, theme }).then((c) => { if (alive) setUrl(shareUrl(c)) }, (e) => toast(t('common.error', { msg: errorMessage(e) }), 'error'))
    return () => { alive = false }
  }, [data, theme, t, toast])

  const copy = async () => {
    if (!url) return
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { toast(t('common.error', { msg: 'clipboard' }), 'error') }
  }
  const native = async () => {
    if (!url) return
    try { await navigator.share({ title: data.nodeData.topic, url }) } catch { /* cancelled */ }
  }
  const long = (url?.length ?? 0) > 8000

  return (
    <Modal open onClose={onClose} title={<span className="flex items-center gap-2"><Link2 size={18} className="text-brand-500" />{t('share.title')}</span>}>
      <div className="space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('share.desc')}</p>
        <div className="flex gap-2">
          <input className="input font-mono text-xs" dir="ltr" readOnly value={url ?? ''} onFocus={(e) => e.target.select()} aria-label={t('share.title')} />
          <button className="btn-primary shrink-0" disabled={!url} onClick={() => void copy()}>
            {!url ? <Loader2 size={16} className="animate-spin" /> : copied ? <Check size={16} /> : <Copy size={16} />}{copied ? t('share.copied') : t('common.copy')}
          </button>
        </div>
        {typeof navigator.share === 'function' && <button className="btn-outline w-full" disabled={!url} onClick={() => void native()}><Share2 size={16} />{t('share.native')}</button>}
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('share.privacy')}</p>
        {long && <p className="text-xs text-amber-600 dark:text-amber-400">{t('share.long')}</p>}
      </div>
    </Modal>
  )
}
