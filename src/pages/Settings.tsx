import { useEffect, useRef, useState } from 'react'
import { Check, RefreshCw, Smartphone, WifiOff, Cloud, Database, Download, ExternalLink, KeyRound, Loader2, Upload } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { useCloud } from '@/store/cloud'
import { DEFAULT_GEMINI_MODEL, GEMINI_MODELS, getGeminiKey, getGeminiModel, listGeminiModels, setGeminiKey, setGeminiModel, testGeminiKey } from '@/services/gemini'
import { exportBackup, importBackup } from '@/services/storage'
import { downloadBlob, errorMessage } from '@/lib/utils'
import { downloadOfflineTools, isIos, offlineToolsStatus, useInstall } from '@/services/pwa'
import { Progress } from '@/components/ui/Progress'

const CREDITS: { name: string; license: string; url: string; use: string }[] = [
  { name: 'Mind Elixir', license: 'MIT', url: 'https://github.com/SSShooter/mind-elixir-core', use: 'Mind map engine' },
  { name: 'PDF.js (Mozilla)', license: 'Apache-2.0', url: 'https://github.com/mozilla/pdf.js', use: 'PDF rendering & text extraction' },
  { name: 'pdf-lib', license: 'MIT', url: 'https://github.com/Hopding/pdf-lib', use: 'PDF creation & editing' },
  { name: 'Tesseract.js', license: 'Apache-2.0', url: 'https://github.com/naptha/tesseract.js', use: 'Arabic & English OCR' },
  { name: 'docx', license: 'MIT', url: 'https://github.com/dolanmiu/docx', use: 'Word document generation' },
  { name: 'mammoth.js', license: 'BSD-2-Clause', url: 'https://github.com/mwilliamson/mammoth.js', use: 'Word to HTML' },
  { name: 'JSZip', license: 'MIT', url: 'https://github.com/Stuk/jszip', use: 'ZIP archives' },
  { name: 'snapDOM', license: 'MIT', url: 'https://github.com/zumerlab/snapdom', use: 'DOM to image export' },
  { name: 'marked', license: 'MIT', url: 'https://github.com/markedjs/marked', use: 'Markdown parsing' },
  { name: 'DOMPurify', license: 'Apache-2.0 / MPL-2.0', url: 'https://github.com/cure53/DOMPurify', use: 'HTML sanitizing' },
  { name: 'Firebase JS SDK', license: 'Apache-2.0', url: 'https://github.com/firebase/firebase-js-sdk', use: 'Optional sign-in & sync' },
  { name: 'Lucide', license: 'ISC', url: 'https://github.com/lucide-icons/lucide', use: 'Icons' },
  { name: 'React, Vite, Tailwind CSS', license: 'MIT', url: 'https://react.dev', use: 'UI framework & tooling' },
]

export default function Settings() {
  const { t } = useI18n()
  const { toast } = useApp()
  const cloud = useCloud()
  const [key, setKey] = useState(getGeminiKey)
  const [model, setModel] = useState(getGeminiModel)
  const [testing, setTesting] = useState(false)
  const [models, setModels] = useState<string[]>(GEMINI_MODELS)
  const [loadingModels, setLoadingModels] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const pwa = useInstall()
  const [offline, setOffline] = useState<{ have: number; total: number } | null>(null)
  const [offlineBusy, setOfflineBusy] = useState<number | null>(null)
  useEffect(() => { void navigator.serviceWorker?.ready.then(() => offlineToolsStatus()).then((s) => setOffline(s ?? null)).catch(() => {}) }, [])
  const getOffline = async () => {
    setOfflineBusy(0)
    try {
      const { failed } = await downloadOfflineTools((d, n) => setOfflineBusy(d / n))
      setOffline(await offlineToolsStatus())
      toast(failed ? t('pwa.offline.partial', { n: failed }) : t('pwa.offline.done'), failed ? 'error' : 'success')
    } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') } finally { setOfflineBusy(null) }
  }
  const offlineReady = !!offline && offline.total > 0 && offline.have >= offline.total

  const loadModels = async () => {
    setLoadingModels(true)
    try {
      const list = await listGeminiModels(key.trim())
      if (list.length) { setModels(list); toast(t('settings.ai.modelsLoaded', { n: list.length }), 'success') }
    } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') } finally { setLoadingModels(false) }
  }
  const save = () => {
    setGeminiKey(key)
    setGeminiModel(model.trim() || DEFAULT_GEMINI_MODEL)
    toast(key.trim() ? t('settings.ai.saved') : t('settings.ai.removed'), 'success')
  }
  const test = async () => {
    setTesting(true)
    try { setGeminiModel(model.trim() || DEFAULT_GEMINI_MODEL); await testGeminiKey(key.trim()); setModel(getGeminiModel()); toast(t('settings.ai.ok'), 'success') } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') } finally { setTesting(false) }
  }
  const doExport = async () => {
    const b = await exportBackup()
    downloadBlob(JSON.stringify(b, null, 2), `mindscan-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json')
  }
  const doImport = async (f: File | undefined) => {
    if (!f) return
    try {
      const n = await importBackup(JSON.parse(await f.text()))
      toast(t('settings.backup.imported', { n }), 'success')
    } catch { toast(t('settings.backup.invalid'), 'error') }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <h1 className="text-2xl font-bold">{t('settings.title')}</h1>

      <section className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold"><KeyRound size={18} className="text-brand-500" />{t('settings.ai')}</h2>
        <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
          {t('settings.ai.desc')}{' '}
          <a className="inline-flex items-center gap-1 text-brand-600 underline dark:text-brand-300" href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer">Google AI Studio <ExternalLink size={12} /></a>
        </p>
        <div className="grid gap-3 sm:grid-cols-[1fr_260px]">
          <label><span className="label">{t('settings.ai.key')}</span><input className="input font-mono" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="AIza…" dir="ltr" /></label>
          <label><span className="label">{t('settings.ai.model')}</span>
            <div className="flex gap-1">
              <input className="input font-mono" list="gemini-models" value={model} onChange={(e) => setModel(e.target.value)} placeholder={DEFAULT_GEMINI_MODEL} dir="ltr" />
              <button type="button" className="btn-icon btn-outline shrink-0" title={t('settings.ai.loadModels')} disabled={!key.trim() || loadingModels} onClick={() => void loadModels()}>
                {loadingModels ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
              </button>
            </div>
            <datalist id="gemini-models">{models.map((m) => <option key={m} value={m} />)}</datalist>
          </label>
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t('settings.ai.modelHint')}</p>
        <div className="mt-3 flex gap-2">
          <button className="btn-primary" onClick={save}><Check size={16} />{t('common.save')}</button>
          <button className="btn-outline" onClick={test} disabled={!key.trim() || testing}>{testing && <Loader2 size={16} className="animate-spin" />}{t('settings.ai.test')}</button>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold"><Cloud size={18} className="text-brand-500" />{t('settings.cloud')}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">{cloud.enabled ? t('settings.cloud.on') : t('settings.cloud.off')}</p>
        {cloud.enabled && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {cloud.user ? (
              <>
                <span className="chip">{t('settings.cloud.signedIn', { name: cloud.user.name })}</span>
                <button className="btn-outline" onClick={cloud.sync} disabled={cloud.syncing}>{cloud.syncing && <Loader2 size={16} className="animate-spin" />}Sync</button>
                <button className="btn-ghost" onClick={cloud.signOut}>{t('nav.signout')}</button>
              </>
            ) : (
              <button className="btn-primary" onClick={cloud.signIn}>{t('nav.signin')} (Google)</button>
            )}
          </div>
        )}
      </section>

      <section className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold"><Database size={18} className="text-brand-500" />{t('settings.backup')}</h2>
        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{t('settings.backup.desc')}</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-outline" onClick={doExport}><Download size={16} />{t('settings.backup.export')}</button>
          <button className="btn-outline" onClick={() => fileRef.current?.click()}><Upload size={16} />{t('settings.backup.import')}</button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { void doImport(e.target.files?.[0]); e.target.value = '' }} />
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold"><Smartphone size={18} className="text-brand-500" />{t('pwa.title')}</h2>
        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{t('pwa.desc')}</p>
        <div className="flex flex-wrap items-center gap-2">
          {pwa.installed ? <span className="chip bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"><Check size={13} />{t('pwa.installed')}</span>
            : pwa.canInstall ? <button className="btn-primary" onClick={() => void pwa.install()}><Download size={16} />{t('pwa.install')}</button>
            : <p className="text-sm text-slate-600 dark:text-slate-300">{isIos() ? t('pwa.ios') : t('pwa.manual')}</p>}
        </div>
        <div className="mt-4 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
          <div className="flex flex-wrap items-center gap-3">
            <WifiOff size={18} className="text-brand-500" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{t('pwa.offline.title')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{offlineReady ? t('pwa.offline.ready') : t('pwa.offline.desc')}</p>
            </div>
            {offlineReady ? <span className="chip bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"><Check size={13} />{t('pwa.offline.readyChip')}</span>
              : <button className="btn-outline" disabled={offlineBusy != null || !offline} onClick={() => void getOffline()}>{offlineBusy != null ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}{t('pwa.offline.get')}</button>}
          </div>
          {offlineBusy != null && <div className="mt-3"><Progress value={offlineBusy} label={t('pwa.offline.downloading')} /></div>}
          {!offline && <p className="mt-2 text-xs text-slate-400">{t('pwa.offline.notYet')}</p>}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-1 font-semibold">{t('settings.about')}</h2>
        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{t('settings.about.desc')}</p>
        <ul className="divide-y divide-slate-200/70 text-sm dark:divide-slate-700/60" dir="ltr">
          {CREDITS.map((c) => (
            <li key={c.name} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2">
              <a href={c.url} target="_blank" rel="noreferrer" className="font-medium text-brand-700 hover:underline dark:text-brand-300">{c.name}</a>
              <span className="chip">{c.license}</span>
              <span className="text-slate-500 dark:text-slate-400">{c.use}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
