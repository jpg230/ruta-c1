// Lo único que conoce Firebase. Se carga aparte y solo si hay configuración.
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import { collection, connectFirestoreEmulator, doc, getDocs, getFirestore, limit, orderBy, query, runTransaction, serverTimestamp, startAfter, Timestamp, where, writeBatch, type Firestore, type QueryDocumentSnapshot } from 'firebase/firestore/lite'
import { emulator, firebaseConfig } from '../firebase.config.ts'
import { RESET, type Remote, type Row } from './sync.ts'

const PAGE = 500
/** Dos escrituras casi simultáneas pueden confirmarse en otro orden: se vuelve a mirar un poco hacia atrás. */
const OVERLAP = 10_000

/** Una petición que no responde no puede dejar la sincronización parada para siempre. */
const LIMIT = 45_000
function soon<T>(p: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout>
  return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(Object.assign(new Error('sin respuesta'), { code: 'unavailable' })), LIMIT) })]).finally(() => clearTimeout(t))
}

/** `users/{uid}/data/{tabla:id}` con la fila en JSON. */
export function firestoreRemote(fs: Firestore, uid: string): Remote {
  const col = collection(fs, 'users', uid, 'data')
  const at = (r: Pick<Row, 'table' | 'id'>) => doc(col, encodeURIComponent(`${r.table}:${r.id}`))
  const data = (r: Row) => ({ table: r.table, id: r.id, stamp: r.stamp, json: r.json, at: serverTimestamp() })
  return {
    async pull(since) {
      const rows: Row[] = []
      let cursor = since, last: QueryDocumentSnapshot | undefined
      for (;;) {
        const page = await soon(getDocs(query(col, where('at', '>', Timestamp.fromMillis(Math.max(0, since - OVERLAP))), orderBy('at'), ...(last ? [startAfter(last)] : []), limit(PAGE))))
        for (const d of page.docs) {
          const x = d.data() as Row & { at: Timestamp }
          rows.push({ table: x.table, id: x.id, stamp: x.stamp, json: x.json })
          cursor = Math.max(cursor, x.at.toMillis())
        }
        if (page.docs.length < PAGE) return { rows, cursor }
        last = page.docs.at(-1)
      }
    },
    async push(rows) {
      const b = writeBatch(fs)
      for (const r of rows) b.set(at(r), data(r))
      await soon(b.commit())
    },
    pushIf: (r, expected) => soon(runTransaction(fs, async (t) => {
      const now = await t.get(at(r))
      if (now.exists() && (now.data() as Row).stamp !== expected) return false
      t.set(at(r), data(r))
      return true
    })),
    async wipe(stamp) {
      const signal: Row = { table: RESET, id: 'todo', stamp, json: '{}' }
      await this.push([signal])
      for (;;) {
        const page = await soon(getDocs(query(col, where('table', '!=', RESET), limit(400))))
        if (!page.docs.length) return
        const b = writeBatch(fs)
        for (const d of page.docs) b.delete(d.ref)
        await soon(b.commit())
      }
    },
  }
}

const app = initializeApp(firebaseConfig!)
const auth = getAuth(app), fs = getFirestore(app)
if (emulator) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(fs, '127.0.0.1', 8080) }

export type { User }
export const remoteFor = (uid: string) => firestoreRemote(fs, uid)
export const watchUser = (f: (u: User | null) => void) => onAuthStateChanged(auth, f)
export const enter = () => { const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return signInWithPopup(auth, p) }
export const leave = () => signOut(auth)
