import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { firebaseEnabled, signInWithGoogle, signOutCloud, syncAll, watchAuth, type CloudUser } from '@/services/firebase'
import { useApp } from './app'
import { useI18n } from '@/i18n'
import { errorMessage } from '@/lib/utils'

interface CloudCtx {
  enabled: boolean
  user: CloudUser | null
  syncing: boolean
  signIn: () => Promise<void>
  signOut: () => Promise<void>
  sync: () => Promise<void>
}

const Ctx = createContext<CloudCtx | null>(null)

export function CloudProvider({ children }: { children: ReactNode }) {
  const { toast } = useApp()
  const { t } = useI18n()
  const [user, setUser] = useState<CloudUser | null>(null)
  const [syncing, setSyncing] = useState(false)

  const sync = useCallback(async () => {
    setSyncing(true)
    try { await syncAll() } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') } finally { setSyncing(false) }
  }, [toast, t])

  useEffect(() => {
    let off = () => {}
    let alive = true
    watchAuth((u) => {
      setUser(u)
      if (u) void sync()
    }).then((f) => { if (alive) off = f; else f() }).catch((e) => console.warn('Firebase init failed', e))
    return () => { alive = false; off() }
  }, [sync])

  const signIn = useCallback(async () => {
    try { await signInWithGoogle() } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') }
  }, [toast, t])
  const signOut = useCallback(async () => {
    try { await signOutCloud() } catch (e) { toast(t('common.error', { msg: errorMessage(e) }), 'error') }
  }, [toast, t])

  const value = useMemo(() => ({ enabled: firebaseEnabled, user, syncing, signIn, signOut, sync }), [user, syncing, signIn, signOut, sync])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useCloud() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useCloud outside provider')
  return c
}
