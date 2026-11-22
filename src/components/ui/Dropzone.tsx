import { useRef, useState, type ReactNode } from 'react'
import { UploadCloud } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/i18n'

interface Props {
  accept: string
  multiple?: boolean
  onFiles: (files: File[]) => void
  hint?: ReactNode
  compact?: boolean
  className?: string
}

function matches(file: File, accept: string) {
  const parts = accept.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
  if (!parts.length) return true
  const name = file.name.toLowerCase()
  const type = file.type.toLowerCase()
  return parts.some((p) => (p.startsWith('.') ? name.endsWith(p) : p.endsWith('/*') ? type.startsWith(p.slice(0, -1)) : type === p))
}

export function Dropzone({ accept, multiple = true, onFiles, hint, compact, className }: Props) {
  const { t } = useI18n()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  const handle = (list: FileList | null) => {
    if (!list) return
    const files = Array.from(list).filter((f) => matches(f, accept))
    if (files.length) onFiles(multiple ? files : files.slice(0, 1))
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') input.current?.click() }}
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); handle(e.dataTransfer.files) }}
      className={cn(
        'group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-center transition',
        compact ? 'px-4 py-5' : 'px-6 py-12',
        over ? 'border-brand-400 bg-brand-50/70 dark:bg-brand-950/40' : 'border-slate-300/80 bg-white/40 hover:border-brand-300 hover:bg-white/70 dark:border-slate-700 dark:bg-slate-900/30 dark:hover:border-brand-700',
        className,
      )}
    >
      <div className="rounded-2xl bg-brand-500/10 p-3 text-brand-600 transition group-hover:scale-105 dark:text-brand-300">
        <UploadCloud size={compact ? 22 : 30} />
      </div>
      <div className="text-sm font-medium">{t('dz.title')}</div>
      <div className="text-xs text-slate-500 dark:text-slate-400">{hint ?? t('dz.hint')}</div>
      <input ref={input} type="file" accept={accept} multiple={multiple} hidden onChange={(e) => { handle(e.target.files); e.target.value = '' }} />
    </div>
  )
}
