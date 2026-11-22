/** Service-worker registration, install prompt and offline-download helpers. */
import { useEffect, useState } from 'react'

interface InstallPromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function initPwa() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallPromptEvent; emit() })
  window.addEventListener('appinstalled', () => { deferred = null; emit() })
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('service worker', e)) })
}

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function useInstall() {
  const [, force] = useState(0)
  useEffect(() => { const l = () => force((n) => n + 1); listeners.add(l); return () => { listeners.delete(l) } }, [])
  return {
    canInstall: !!deferred && !isStandalone(),
    installed: isStandalone(),
    async install() {
      if (!deferred) return false
      await deferred.prompt()
      const { outcome } = await deferred.userChoice
      deferred = null
      emit()
      return outcome === 'accepted'
    },
  }
}

async function sw(): Promise<ServiceWorker | null> {
  if (!('serviceWorker' in navigator)) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return reg?.active ?? null
}

function ask<T>(worker: ServiceWorker, msg: string, onMessage: (d: Record<string, unknown>) => T | undefined): Promise<T> {
  return new Promise((resolve) => {
    const ch = new MessageChannel()
    ch.port1.onmessage = (e) => { const r = onMessage(e.data); if (r !== undefined) { ch.port1.close(); resolve(r) } }
    worker.postMessage(msg, [ch.port2])
  })
}

export async function offlineToolsStatus(): Promise<{ have: number; total: number } | null> {
  const w = await sw()
  if (!w) return null
  return ask(w, 'extra-status', (d) => (d.type === 'extra-status' ? { have: d.have as number, total: d.total as number } : undefined))
}

export async function downloadOfflineTools(onProgress: (done: number, total: number) => void): Promise<{ failed: number }> {
  const w = await sw()
  if (!w) throw new Error('offline support is not active yet; reload the page once')
  return ask(w, 'cache-extra', (d) => {
    if (d.type === 'extra-progress') onProgress(d.done as number, d.total as number)
    if (d.type === 'extra-done') return { failed: d.failed as number }
    return undefined
  })
}
