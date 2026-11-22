import { Loader2 } from 'lucide-react'

export function Progress({ value, label }: { value: number | null; label?: string }) {
  const pct = value == null ? null : Math.round(Math.max(0, Math.min(1, value)) * 100)
  return (
    <div className="w-full">
      <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" />{label}</span>
        {pct != null && <span className="tabular-nums">{pct}%</span>}
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
        <div
          className={pct == null ? 'h-full w-1/3 animate-pulse rounded-full bg-brand-400' : 'h-full rounded-full bg-gradient-to-r from-brand-400 to-cyan-500 transition-all'}
          style={pct == null ? undefined : { width: `${pct}%` }}
        />
      </div>
    </div>
  )
}
