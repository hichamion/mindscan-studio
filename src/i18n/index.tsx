import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { en, type DictKey } from './en'
import { ar } from './ar'

export type Lang = 'en' | 'ar'
const dicts: Record<Lang, Record<DictKey, string>> = { en, ar }

type Vars = Record<string, string | number>
export type TFn = (key: DictKey, vars?: Vars) => string

interface I18nCtx {
  lang: Lang
  dir: 'ltr' | 'rtl'
  setLang: (l: Lang) => void
  t: TFn
}

const Ctx = createContext<I18nCtx | null>(null)

function readLang(): Lang {
  try {
    const l = localStorage.getItem('ms.lang')
    if (l === 'ar' || l === 'en') return l
  } catch { /* storage unavailable */ }
  return navigator.language?.startsWith('ar') ? 'ar' : 'en'
}

export function translate(lang: Lang, key: DictKey, vars?: Vars): string {
  let s = dicts[lang][key] ?? en[key] ?? key
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
  return s
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readLang)
  const dir = lang === 'ar' ? 'rtl' : 'ltr'

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = dir
    try { localStorage.setItem('ms.lang', lang) } catch { /* ignore */ }
  }, [lang, dir])

  const t = useCallback<TFn>((key, vars) => translate(lang, key, vars), [lang])
  const value = useMemo(() => ({ lang, dir: dir as 'ltr' | 'rtl', setLang: setLangState, t }), [lang, dir, t])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useI18n() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useI18n outside provider')
  return c
}
