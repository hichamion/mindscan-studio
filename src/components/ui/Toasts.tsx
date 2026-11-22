import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { useApp } from '@/store/app'
import { cn } from '@/lib/utils'

export function Toasts() {
  const { toasts, dismiss } = useApp()
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => {
        const Icon = t.kind === 'success' ? CheckCircle2 : t.kind === 'error' ? XCircle : Info
        return (
          <div key={t.id} className="card pointer-events-auto flex w-full max-w-md animate-fade-in items-start gap-3 bg-white/95 px-4 py-3 text-sm dark:bg-slate-900/95">
            <Icon size={18} className={cn('mt-0.5 shrink-0', t.kind === 'success' ? 'text-emerald-500' : t.kind === 'error' ? 'text-rose-500' : 'text-brand-500')} />
            <div className="flex-1 break-words">{t.text}</div>
            <button className="text-slate-400 hover:text-slate-600" onClick={() => dismiss(t.id)} aria-label="Dismiss"><X size={16} /></button>
          </div>
        )
      })}
    </div>
  )
}
