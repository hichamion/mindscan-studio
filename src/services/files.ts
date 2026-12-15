/**
 * "My files": a private on-device library (IndexedDB) for documents the app
 * creates, such as scanned PDFs. Blobs never leave the device.
 */
export interface FileDoc {
  id: string
  name: string
  type: string
  size: number
  blob: Blob
  /** small JPEG data URL of the first page */
  thumb?: string
  pages?: number
  /** recognized text (OCR), when available */
  text?: string
  source?: 'scan' | 'other'
  createdAt: number
  updatedAt: number
}

export type FileMeta = Omit<FileDoc, 'blob'>

const DB_NAME = 'mindscan-files'
const STORE = 'files'
let dbPromise: Promise<IDBDatabase> | null = null
const memory = new Map<string, FileDoc>() // fallback when IndexedDB is unavailable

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
export function onFilesChanged(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
function emit() { listeners.forEach((f) => f()) }

export async function listFiles(): Promise<FileDoc[]> {
  let all: FileDoc[]
  try { all = await tx<FileDoc[]>('readonly', (s) => s.getAll() as IDBRequest<FileDoc[]>) } catch { all = [...memory.values()] }
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getFile(id: string): Promise<FileDoc | undefined> {
  try { return await tx<FileDoc | undefined>('readonly', (s) => s.get(id) as IDBRequest<FileDoc | undefined>) } catch { return memory.get(id) }
}

export async function putFile(doc: FileDoc): Promise<void> {
  try { await tx('readwrite', (s) => s.put(doc)) } catch { memory.set(doc.id, doc) }
  emit()
}

export async function renameFile(id: string, name: string): Promise<void> {
  const f = await getFile(id)
  if (!f) return
  await putFile({ ...f, name, updatedAt: Date.now() })
}

export async function deleteFile(id: string): Promise<void> {
  try { await tx('readwrite', (s) => s.delete(id)) } catch { memory.delete(id) }
  emit()
}

/** Asks the browser not to evict the library under storage pressure (best effort). */
export function requestPersistence() {
  try { void navigator.storage?.persist?.() } catch { /* ignore */ }
}

/** Shares a file with the system share sheet (mobile). Returns false when unsupported. */
export async function shareBlob(blob: Blob, name: string): Promise<boolean> {
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (!nav.share || !nav.canShare?.({ files: [file] })) return false
  try { await nav.share({ files: [file], title: name }) } catch (e) { if ((e as DOMException)?.name !== 'AbortError') throw e }
  return true
}
