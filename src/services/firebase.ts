/**
 * Optional cloud sync. Firebase modules are imported lazily, so nothing is
 * downloaded when the app runs in Local Mode (no VITE_FIREBASE_* keys).
 * Only lightweight mind map JSON is stored in Firestore, never binary files.
 */
import type { FirebaseApp } from 'firebase/app'
import type { Auth, User } from 'firebase/auth'
import type { Firestore } from 'firebase/firestore'
import { getMap, isMapDoc, listMaps, notifyMapsChanged, putMap, type MapDoc } from './storage'

const env = import.meta.env
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

export const firebaseEnabled = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId)

export interface CloudUser { uid: string; name: string; email: string | null; photo: string | null }

let app: FirebaseApp | null = null
let auth: Auth | null = null
let db: Firestore | null = null

async function init() {
  if (!firebaseEnabled) throw new Error('Firebase is not configured')
  if (app && auth && db) return { auth, db }
  const [{ initializeApp }, { getAuth }, { getFirestore }] = await Promise.all([
    import('firebase/app'), import('firebase/auth'), import('firebase/firestore'),
  ])
  app = initializeApp(config)
  auth = getAuth(app)
  db = getFirestore(app)
  return { auth, db }
}

const toCloudUser = (u: User): CloudUser => ({ uid: u.uid, name: u.displayName || u.email || 'User', email: u.email, photo: u.photoURL })

export async function watchAuth(cb: (u: CloudUser | null) => void): Promise<() => void> {
  if (!firebaseEnabled) { cb(null); return () => {} }
  const { auth } = await init()
  const { onAuthStateChanged } = await import('firebase/auth')
  return onAuthStateChanged(auth, (u) => cb(u ? toCloudUser(u) : null))
}

export async function signInWithGoogle() {
  const { auth } = await init()
  const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth')
  await signInWithPopup(auth, new GoogleAuthProvider())
}

export async function signOutCloud() {
  const { auth } = await init()
  const { signOut } = await import('firebase/auth')
  await signOut(auth)
}

function currentUid(): string | null {
  return auth?.currentUser?.uid ?? null
}

interface CloudMap { title: string; json: string; createdAt: number; updatedAt: number }

export async function pushMap(doc: MapDoc) {
  const uid = currentUid()
  if (!firebaseEnabled || !uid) return
  const { db } = await init()
  const { doc: fsDoc, setDoc } = await import('firebase/firestore')
  const payload: CloudMap = { title: doc.title, json: JSON.stringify(doc.data), createdAt: doc.createdAt, updatedAt: doc.updatedAt }
  await setDoc(fsDoc(db, 'users', uid, 'maps', doc.id), payload)
}

export async function removeCloudMap(id: string) {
  const uid = currentUid()
  if (!firebaseEnabled || !uid) return
  const { db } = await init()
  const { doc: fsDoc, deleteDoc } = await import('firebase/firestore')
  await deleteDoc(fsDoc(db, 'users', uid, 'maps', id))
}

/** Two-way merge: newest `updatedAt` wins on each side. Returns counts. */
export async function syncAll(): Promise<{ pulled: number; pushed: number }> {
  const uid = currentUid()
  if (!firebaseEnabled || !uid) return { pulled: 0, pushed: 0 }
  const { db } = await init()
  const { collection, getDocs } = await import('firebase/firestore')
  const snap = await getDocs(collection(db, 'users', uid, 'maps'))
  const remote = new Map<string, MapDoc>()
  snap.forEach((d) => {
    const v = d.data() as CloudMap
    try {
      const m: MapDoc = { id: d.id, title: v.title, data: JSON.parse(v.json), createdAt: v.createdAt, updatedAt: v.updatedAt }
      if (isMapDoc(m)) remote.set(d.id, m)
    } catch { /* skip corrupt doc */ }
  })
  let pulled = 0
  let pushed = 0
  for (const r of remote.values()) {
    const l = await getMap(r.id)
    if (!l || l.updatedAt < r.updatedAt) { await putMap(r, true); pulled++ }
  }
  for (const l of await listMaps()) {
    const r = remote.get(l.id)
    if (!r || r.updatedAt < l.updatedAt) { await pushMap(l); pushed++ }
  }
  if (pulled) notifyMapsChanged()
  return { pulled, pushed }
}
