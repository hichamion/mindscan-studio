import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

interface Opt<T extends string> { value: T; label: ReactNode }

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: Opt<T>[]; className?: string }) {
  return (
    <div className={cn('inline-flex flex-wrap gap-1 rounded-xl bg-slate-900/5 p-1 dark:bg-white/5', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-lg px-3 py-1.5 text-xs font-medium transition',
            value === o.value ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-800 dark:text-brand-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
