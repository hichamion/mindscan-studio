import { LayoutTemplate } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useI18n } from '@/i18n'
import { TEMPLATES, type MapTemplate } from './templates'
import { themeSwatch } from './theme'

export function TemplateGallery({ onPick, onClose }: { onPick: (tpl: MapTemplate) => void; onClose: () => void }) {
  const { t, lang } = useI18n()
  const i = lang === 'ar' ? 1 : 0
  return (
    <Modal open onClose={onClose} size="xl" title={<span className="flex items-center gap-2"><LayoutTemplate size={18} className="text-brand-500" />{t('tpl.title')}</span>}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TEMPLATES.map((tpl) => {
          const sw = themeSwatch(tpl.theme)
          return (
            <button key={tpl.id} onClick={() => onPick(tpl)} className="group rounded-2xl border border-slate-200 p-3 text-start transition hover:border-brand-400 hover:bg-brand-500/5 dark:border-slate-700">
              <div className="mb-2 flex h-16 items-center justify-center gap-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <span className="flex flex-col gap-1">{sw.colors.slice(0, 2).map((c) => <span key={c} className="h-1.5 w-6 rounded-full" style={{ background: c }} />)}</span>
                <span className="rounded-lg px-2 py-1 text-lg text-white shadow-sm" style={{ background: sw.root }}>{tpl.icon}</span>
                <span className="flex flex-col gap-1">{sw.colors.slice(2, 4).map((c) => <span key={c} className="h-1.5 w-6 rounded-full" style={{ background: c }} />)}</span>
              </div>
              <span className="block text-sm font-semibold group-hover:text-brand-700 dark:group-hover:text-brand-300">{tpl.name[i]}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{tpl.desc[i]}</span>
            </button>
          )
        })}
      </div>
    </Modal>
  )
}
