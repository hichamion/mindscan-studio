import type { MindElixirData } from 'mind-elixir'

export interface MapDoc {
  id: string
  title: string
  data: MindElixirData
  /** colour theme id of the map (see components/mindmap/theme.ts) */
  theme?: string
  createdAt: number
  updatedAt: number
}

const DB_NAME = 'mindscan-studio'
const STORE = 'maps'
let dbPromise: Promise<IDBDatabase> | null = null
const memory = new Map<string, MapDoc>() // fallback when IndexedDB is unavailable

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('IndexedDB unavailable'))
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  dbPromise.catch(() => { dbPromise = null })
  return dbPromise
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode)
    const r = fn(t.objectStore(STORE))
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

const listeners = new Set<() => void>()
export function onMapsChanged(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
function emit() { listeners.forEach((f) => f()) }
export const notifyMapsChanged = emit

export async function listMaps(): Promise<MapDoc[]> {
  let all: MapDoc[]
  try { all = await tx<MapDoc[]>('readonly', (s) => s.getAll() as IDBRequest<MapDoc[]>) } catch { all = [...memory.values()] }
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getMap(id: string): Promise<MapDoc | undefined> {
  try { return await tx<MapDoc | undefined>('readonly', (s) => s.get(id) as IDBRequest<MapDoc | undefined>) } catch { return memory.get(id) }
}

export async function putMap(doc: MapDoc, silent = false): Promise<void> {
  try { await tx('readwrite', (s) => s.put(doc)) } catch { memory.set(doc.id, doc) }
  if (!silent) emit()
}

export async function deleteMap(id: string): Promise<void> {
  try { await tx('readwrite', (s) => s.delete(id)) } catch { memory.delete(id) }
  emit()
}

// ---- JSON backup ----
export interface Backup { app: 'mindscan-studio'; version: 1; exportedAt: string; maps: MapDoc[] }

export async function exportBackup(): Promise<Backup> {
  return { app: 'mindscan-studio', version: 1, exportedAt: new Date().toISOString(), maps: await listMaps() }
}

export function isMapDoc(x: unknown): x is MapDoc {
  const m = x as MapDoc
  return !!m && typeof m.id === 'string' && typeof m.title === 'string' && !!m.data && typeof m.data === 'object' && !!(m.data as MindElixirData).nodeData
}

export async function importBackup(json: unknown): Promise<number> {
  const b = json as Partial<Backup>
  if (!b || b.app !== 'mindscan-studio' || !Array.isArray(b.maps)) throw new Error('invalid')
  let n = 0
  for (const m of b.maps) {
    if (!isMapDoc(m)) continue
    const existing = await getMap(m.id)
    if (!existing || existing.updatedAt < m.updatedAt) { await putMap(m, true); n++ }
  }
  emit()
  return n
}

// ---- small key/value prefs ----
export const prefs = {
  get(key: string): string | null {
    try { return localStorage.getItem(`ms.${key}`) } catch { return null }
  },
  set(key: string, value: string | null) {
    try {
      if (value == null) localStorage.removeItem(`ms.${key}`)
      else localStorage.setItem(`ms.${key}`, value)
    } catch { /* ignore */ }
  },
}
