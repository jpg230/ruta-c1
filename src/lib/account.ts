// Estado de la cuenta para las pantallas, y cuándo se sincroniza.
import Dexie from 'dexie'
import { useSyncExternalStore } from 'react'
import { firebaseConfig } from '../firebase.config.ts'
import { db } from './db.ts'
import { claim, handOver, pending, sync, SYNC_TABLES, type Remote } from './sync.ts'

export const accounts = firebaseConfig !== null
/** Recuerda que hay sesión, para no cargar Firebase a quien no usa cuenta. */
const FLAG = 'cuenta'
export type Account = {
  status: 'loading' | 'out' | 'in' | 'other'
  email?: string
  /** Última sincronización completa. */
  at?: number
  busy?: boolean
  problem?: 'conexion' | 'permiso' | 'otro'
}
let state: Account = { status: localStorage.getItem(FLAG) ? 'loading' : 'out' }
const listeners = new Set<() => void>()
const set = (p: Partial<Account>) => { state = { ...state, ...p }; listeners.forEach((f) => f()) }
export const useAccount = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f) }, () => state)

type Cloud = typeof import('./cloud.ts')
let cloud: Promise<Cloud> | undefined
let uid = '', remote: Remote | null = null, timer = 0, due = 0

/** Carga Firebase y se queda pendiente de la sesión. */
export function prepareAccount(): Promise<Cloud> {
  return (cloud ??= import('./cloud.ts').then((c) => {
    c.watchUser((u) => void (async () => {
      if (!u) { uid = ''; remote = null; localStorage.removeItem(FLAG); return set({ status: 'out', email: undefined, at: undefined, problem: undefined }) }
      uid = u.uid
      localStorage.setItem(FLAG, '1')
      if ((await claim(db, uid)) === 'other') { remote = null; return set({ status: 'other', email: u.email ?? '' }) }
      remote = c.remoteFor(uid)
      set({ status: 'in', email: u.email ?? '' })
      void syncNow()
    })())
    return c
  }).catch((e) => { cloud = undefined; throw e }))
}
export async function enterAccount() { await (await prepareAccount()).enter() }
export async function leaveAccount() { await syncNow(); await (await prepareAccount()).leave() }
/** Hay progreso de otra cuenta en el dispositivo: lo retira y carga el de quien acaba de entrar. */
export async function switchAccount() { await handOver(db, uid); location.reload() }
export const unsynced = async () => (await pending(db)).length
/** Borra también lo guardado en la cuenta. */
export async function wipeAccount() { if (remote) await remote.wipe(Date.now()) }

const kind = (e: unknown): Account['problem'] => { const c = String((e as { code?: string }).code ?? ''); return !navigator.onLine || /unavailable|network|deadline/.test(c) ? 'conexion' : /permission|unauthenticated/.test(c) ? 'permiso' : 'otro' }
let running: Promise<void> | undefined
export function syncNow(): Promise<void> {
  clearTimeout(timer); timer = 0
  const r = remote
  if (!r) return Promise.resolve()
  const go = async () => {
    set({ busy: true })
    // Con dos pestañas abiertas, solo una sincroniza cada vez.
    const work = () => sync(db, r)
    try { await (navigator.locks ? navigator.locks.request('ruta-sync', work) : work()); set({ at: Date.now(), problem: undefined }) } catch (e) { console.warn('sincronización', e); set({ problem: kind(e) }) } finally { set({ busy: false }) }
  }
  return (running = (running ?? Promise.resolve()).then(go))
}
function later(ms: number) {
  const at = Date.now() + ms
  if (timer && due <= at) return
  clearTimeout(timer); due = at
  timer = window.setTimeout(() => void unsynced().then((n) => { timer = 0; if (n) return syncNow() }), ms)
}

/** Al terminar algo, a los pocos segundos; los textos, cada minuto; y al salir, volver o recuperar la conexión. */
export function startAccount() {
  if (!accounts) return
  if (localStorage.getItem(FLAG)) prepareAccount().catch(() => set({ problem: 'conexion' }))
  const path = (t: string) => `idb://${db.name}/${t}/`
  Dexie.on('storagemutated', (parts) => {
    if (!remote) return
    const hit = SYNC_TABLES.filter((t) => Object.keys(parts).some((k) => k.startsWith(path(t))))
    if (hit.length) later(hit.every((t) => t === 'writings') ? 60_000 : 8_000)
  })
  const wake = () => { if (localStorage.getItem(FLAG) && !cloud) void prepareAccount().catch(() => {}); else void syncNow() }
  addEventListener('online', wake)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (Date.now() - (state.at ?? 0) > 60_000) wake() } else void unsynced().then((n) => { if (n) void syncNow() }) })
  setInterval(() => { if (document.visibilityState === 'visible' && remote) void syncNow() }, 10 * 60_000)
}
