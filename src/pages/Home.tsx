import { useEffect, useState } from 'react'
import { ArrowRight, FileText, FolderOpen, Network, Share, X, ShieldCheck, Sparkles } from 'lucide-react'
import { useI18n } from '@/i18n'
import { listMaps, onMapsChanged, type MapDoc } from '@/services/storage'
import { PDF_TOOLS } from '@/components/pdf/tools'
import { isIos, isStandalone } from '@/services/pwa'
import { prefs } from '@/services/storage'

export default function Home() {
  const { t, lang, dir } = useI18n()
  const [maps, setMaps] = useState<MapDoc[]>([])
  useEffect(() => {
    const load = () => listMaps().then(setMaps).catch(() => setMaps([]))
    load()
    return onMapsChanged(load)
  }, [])
  const [iosHint, setIosHint] = useState(() => isIos() && !isStandalone() && prefs.get('iosHint') !== '0')
  const Arrow = () => <ArrowRight size={16} className={dir === 'rtl' ? 'rotate-180' : ''} />

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-14">
      {iosHint && (
        <div className="card mb-6 flex items-start gap-3 p-4 text-sm">
          <Share size={18} className="mt-0.5 shrink-0 text-brand-500" />
          <p className="flex-1">{t('pwa.ios')}</p>
          <button className="btn-icon btn-ghost h-7 w-7" title={t('common.close')} onClick={() => { setIosHint(false); prefs.set('iosHint', '0') }}><X size={15} /></button>
        </div>
      )}
      <section className="text-center">
        <span className="chip mb-4"><Sparkles size={13} className="text-brand-500" />{t('app.tagline')}</span>
        <h1 className="mx-auto max-w-3xl text-3xl font-bold leading-tight tracking-tight sm:text-5xl">{t('home.hero.title')}</h1>
        <p className="mx-auto mt-4 max-w-2xl text-slate-500 dark:text-slate-400 sm:text-lg">{t('home.hero.sub')}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <a href="#/mindmap" className="btn-primary px-5 py-2.5"><Network size={18} />{t('home.cta.map')}</a>
          <a href="#/pdf" className="btn-outline px-5 py-2.5"><FileText size={18} />{t('home.cta.pdf')}</a>
          <a href="#/files" className="btn-outline px-5 py-2.5"><FolderOpen size={18} />{t('nav.files')}</a>
        </div>
      </section>

      <section className="mt-12 grid gap-5 md:grid-cols-2">
        <a href="#/mindmap" className="card group p-6 transition hover:-translate-y-0.5">
          <div className="mb-4 inline-flex rounded-2xl bg-gradient-to-br from-brand-400 to-cyan-600 p-3 text-white"><Network size={26} /></div>
          <h2 className="text-xl font-semibold">{t('home.mod.map.title')}</h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('home.mod.map.desc')}</p>
          <div className="mt-4 flex items-center gap-1 text-sm font-medium text-brand-600 dark:text-brand-300">{t('common.open')} <Arrow /></div>
        </a>
        <a href="#/pdf" className="card group p-6 transition hover:-translate-y-0.5">
          <div className="mb-4 inline-flex rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 p-3 text-white"><FileText size={26} /></div>
          <h2 className="text-xl font-semibold">{t('home.mod.pdf.title')}</h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('home.mod.pdf.desc')}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {PDF_TOOLS.slice(0, 6).map((tool) => <span key={tool.id} className="chip">{t(tool.title)}</span>)}
          </div>
        </a>
      </section>

      <section className="mt-5 grid gap-5 md:grid-cols-3">
        <div className="card p-6 md:col-span-2">
          <h3 className="mb-3 font-semibold">{t('home.recent')}</h3>
          {maps.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('home.noRecent')}</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {maps.slice(0, 6).map((m) => (
                <li key={m.id}>
                  <a href={`#/mindmap/${m.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-slate-900/5 dark:hover:bg-white/5">
                    <Network size={16} className="text-brand-500" />
                    <span className="flex-1 truncate text-sm font-medium">{m.title}</span>
                    <span className="text-xs text-slate-400">{new Date(m.updatedAt).toLocaleDateString(lang === 'ar' ? 'ar' : 'en')}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card p-6">
          <ShieldCheck size={26} className="mb-3 text-emerald-500" />
          <h3 className="font-semibold">{t('home.privacy.title')}</h3>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('home.privacy.desc')}</p>
        </div>
      </section>
    </div>
  )
}
