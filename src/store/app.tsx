import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

export type Theme = 'light' | 'dark'
export type ToastKind = 'info' | 'success' | 'error'
export interface Toast { id: number; kind: ToastKind; text: string }

interface AppCtx {
  theme: Theme
  toggleTheme: () => void
  toasts: Toast[]
  toast: (text: string, kind?: ToastKind) => void
  dismiss: (id: number) => void
}

const Ctx = createContext<AppCtx | null>(null)

function readTheme(): Theme {
  try {
    const t = localStorage.getItem('ms.theme')
    if (t === 'dark' || t === 'light') return t
  } catch { /* ignore */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(readTheme)
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    try { localStorage.setItem('ms.theme', theme) } catch { /* ignore */ }
  }, [theme])

  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), [])
  const toast = useCallback((text: string, kind: ToastKind = 'info') => {
    const id = ++seq.current
    setToasts((ts) => [...ts.slice(-3), { id, kind, text }])
    window.setTimeout(() => dismiss(id), kind === 'error' ? 7000 : 4000)
  }, [dismiss])
  const toggleTheme = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), [])

  const value = useMemo(() => ({ theme, toggleTheme, toasts, toast, dismiss }), [theme, toggleTheme, toasts, toast, dismiss])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useApp outside provider')
  return c
}
