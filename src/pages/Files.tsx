import { useEffect, useMemo, useState } from 'react'
import { Copy, Download, ExternalLink, FileText, FolderOpen, Pencil, ScanLine, Search, Share2, Trash2 } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { Modal } from '@/components/ui/Modal'
import { deleteFile, listFiles, onFilesChanged, renameFile, shareBlob, type FileDoc } from '@/services/files'
import { baseName, downloadBlob, errorMessage, formatBytes } from '@/lib/utils'

export default function Files() {
  const { t, lang } = useI18n()
  const { toast } = useApp()
  const [files, setFiles] = useState<FileDoc[] | null>(null)
  const [q, setQ] = useState('')
  const [renaming, setRenaming] = useState<FileDoc | null>(null)
  const [newName, setNewName] = useState('')
  const [textOf, setTextOf] = useState<FileDoc | null>(null)
  const [confirmDel, setConfirmDel] = useState<FileDoc | null>(null)

  useEffect(() => {
    const load = () => listFiles().then(setFiles).catch(() => setFiles([]))
    load()
    return onFilesChanged(load)
  }, [])

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!files || !s) return files ?? []
    return files.filter((f) => f.name.toLowerCase().includes(s) || (f.text ?? '').toLowerCase().includes(s))
  }, [files, q])

  const fail = (e: unknown) => toast(t('common.error', { msg: errorMessage(e) }), 'error')
  const open = (f: FileDoc) => {
    const url = URL.createObjectURL(f.blob)
    const w = window.open(url, '_blank')
    if (!w) downloadBlob(f.blob, f.name)
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  const share = (f: FileDoc) => { void shareBlob(f.blob, f.name).then((ok) => { if (!ok) downloadBlob(f.blob, f.name) }).catch(fail) }
  const ext = (n: string) => (n.match(/\.[^.]+$/)?.[0] ?? '')

  return (
    <div className="mx-auto w-full max-w-6xl px-3 py-6 sm:px-5">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="rounded-xl bg-gradient-to-br from-brand-400 to-teal-600 p-2 text-white"><FolderOpen size={20} /></div>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold sm:text-2xl">{t('files.title')}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 sm:text-sm">{t('files.sub')}</p>
        </div>
        <a href="#/pdf/scan" className="btn-primary"><ScanLine size={17} />{t('files.newScan')}</a>
      </div>

      {files && files.length > 0 && (
        <div className="relative mb-4">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input ps-9" dir="auto" placeholder={t('files.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      )}

      {files && files.length === 0 && (
        <div className="card flex flex-col items-center gap-4 p-10 text-center">
          <FolderOpen size={40} className="text-slate-300 dark:text-slate-600" />
          <p className="max-w-md text-slate-500 dark:text-slate-400">{t('files.empty')}</p>
          <a href="#/pdf/scan" className="btn-primary"><ScanLine size={17} />{t('files.newScan')}</a>
        </div>
      )}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((f) => (
          <li key={f.id} className="card flex flex-col overflow-hidden p-2">
            <button onClick={() => open(f)} className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-900" title={t('common.open')}>
              {f.thumb ? <img src={f.thumb} alt="" className="max-h-full max-w-full object-contain" /> : <FileText size={36} className="text-slate-400" />}
            </button>
            <div className="px-1 pt-2">
              <p className="truncate text-sm font-medium" dir="auto" title={f.name}>{f.name}</p>
              <p className="text-[11px] text-slate-400">
                {new Date(f.updatedAt).toLocaleDateString(lang === 'ar' ? 'ar' : 'en')} · {formatBytes(f.size)}{f.pages ? ` · ${t('common.pages', { n: f.pages })}` : ''}
              </p>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              <button className="btn-icon btn-ghost" title={t('common.open')} onClick={() => open(f)}><ExternalLink size={16} /></button>
              <button className="btn-icon btn-ghost" title={t('common.download')} onClick={() => downloadBlob(f.blob, f.name)}><Download size={16} /></button>
              <button className="btn-icon btn-ghost" title={t('files.share')} onClick={() => share(f)}><Share2 size={16} /></button>
              {f.text && <button className="btn-icon btn-ghost" title={t('scan.textTitle')} onClick={() => setTextOf(f)}><FileText size={16} /></button>}
              <button className="btn-icon btn-ghost" title={t('common.rename')} onClick={() => { setRenaming(f); setNewName(baseName(f.name)) }}><Pencil size={16} /></button>
              <button className="btn-icon btn-ghost text-rose-500" title={t('common.delete')} onClick={() => setConfirmDel(f)}><Trash2 size={16} /></button>
            </div>
          </li>
        ))}
      </ul>
      {files && files.length > 0 && shown.length === 0 && <p className="py-8 text-center text-sm text-slate-500">{t('files.noMatch')}</p>}

      <Modal open={!!renaming} onClose={() => setRenaming(null)} title={t('common.rename')} size="sm"
        footer={<>
          <button className="btn-ghost" onClick={() => setRenaming(null)}>{t('common.cancel')}</button>
          <button className="btn-primary" onClick={() => { if (renaming) void renameFile(renaming.id, `${newName.trim() || baseName(renaming.name)}${ext(renaming.name)}`).catch(fail); setRenaming(null) }}>{t('common.save')}</button>
        </>}>
        <input className="input" dir="auto" autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && renaming) { void renameFile(renaming.id, `${newName.trim() || baseName(renaming.name)}${ext(renaming.name)}`).catch(fail); setRenaming(null) } }} />
      </Modal>

      <Modal open={!!confirmDel} onClose={() => setConfirmDel(null)} title={t('files.deleteTitle')} size="sm"
        footer={<>
          <button className="btn-ghost" onClick={() => setConfirmDel(null)}>{t('common.cancel')}</button>
          <button className="btn-primary bg-rose-500 hover:bg-rose-600" onClick={() => { if (confirmDel) void deleteFile(confirmDel.id).catch(fail); setConfirmDel(null) }}><Trash2 size={16} />{t('common.delete')}</button>
        </>}>
        <p className="text-sm" dir="auto">{confirmDel?.name}</p>
      </Modal>

      <Modal open={!!textOf} onClose={() => setTextOf(null)} title={t('scan.textTitle')} size="lg"
        footer={<>
          <button className="btn-outline" onClick={() => { if (textOf?.text) void navigator.clipboard.writeText(textOf.text).then(() => toast(t('common.copied'), 'success')) }}><Copy size={15} />{t('common.copy')}</button>
          <button className="btn-primary" onClick={() => { if (textOf?.text) downloadBlob(new Blob([textOf.text], { type: 'text/plain;charset=utf-8' }), `${baseName(textOf.name)}.txt`) }}><Download size={15} />{t('files.saveText')}</button>
        </>}>
        <textarea className="input h-[50vh] font-[inherit]" dir="auto" readOnly value={textOf?.text ?? ''} />
      </Modal>
    </div>
  )
}
