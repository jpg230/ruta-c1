// Sincronización del progreso con la cuenta. No sabe nada de Firebase: habla con un `Remote`,
// y así se prueba igual con el emulador, con dos dispositivos simulados o con un doble en memoria.
//
// Cada fila local lleva una marca de tiempo. `synced` recuerda la última que la nube y este dispositivo
// tienen en común; una fila está pendiente de subir cuando su marca es otra. No hay cola que se pueda perder.
import type { Table } from 'dexie'
import type { RutaDB } from './db.ts'
import type { Attempt, WritingEntry } from './types.ts'

export type SyncTable = 'attempts' | 'cards' | 'flags' | 'writings' | 'topics'
/** Los ejercicios a medias no se suben: el encargo pide guardar al terminar, no en cada respuesta. */
export const SYNC_TABLES: SyncTable[] = ['attempts', 'cards', 'flags', 'writings', 'topics']
export const RESET = '_reset'
export type Row = { table: SyncTable | typeof RESET; id: string; stamp: number; json: string }
export type Remote = {
  /** Lo cambiado desde el cursor y el cursor siguiente. Puede repetir filas ya vistas. */
  pull(since: number): Promise<{ rows: Row[]; cursor: number }>
  push(rows: Row[]): Promise<void>
  /** Sube la fila solo si en la nube sigue estando la versión esperada. */
  pushIf(row: Row, expected: number | undefined): Promise<boolean>
  /** Borra todo y deja una señal para los demás dispositivos. */
  wipe(stamp: number): Promise<void>
}
type Any = { id: string; updatedAt: number }

const stampOf = (table: SyncTable, row: unknown) => (table === 'attempts' ? (row as Attempt).finishedAt : (row as Any).updatedAt)
const keyOf = (table: string, id: string) => `${table}/${id}`

export async function pending(db: RutaDB): Promise<Row[]> {
  const synced = new Map((await db.synced.toArray()).map((s) => [s.key, s.stamp]))
  const out: Row[] = []
  for (const table of SYNC_TABLES) for (const row of await (db[table] as Table<Any, string>).toArray()) {
    const stamp = stampOf(table, row)
    if (synced.get(keyOf(table, row.id)) !== stamp) out.push({ table, id: row.id, stamp, json: JSON.stringify(row) })
  }
  return out
}

/** Dos textos distintos escritos sin conexión: se queda el más reciente y el otro pasa a ser una versión más. */
const clash = (loser: WritingEntry, winner: WritingEntry) => !!loser.text.trim() && !winner.text.startsWith(loser.text)
/** Mismo id en los dos dispositivos, para que la copia no se duplique. */
const spare = (w: WritingEntry): WritingEntry => ({ ...w, id: `${w.id}~${w.updatedAt}` })

async function apply(db: RutaDB, rows: Row[]) {
  await db.transaction('rw', [db.synced, db.meta, ...SYNC_TABLES.map((t) => db[t] as Table)], async () => {
    const reset = rows.find((r) => r.table === RESET)
    const known = ((await db.meta.get('reset'))?.value as number | undefined) ?? 0
    if (reset && reset.stamp > known) {
      for (const t of SYNC_TABLES) await (db[t] as Table).filter((r) => stampOf(t, r) <= reset.stamp).delete()
      await db.synced.clear()
      await db.meta.put({ key: 'reset', value: reset.stamp })
    }
    for (const r of rows) {
      if (r.table === RESET) continue
      const key = keyOf(r.table, r.id), before = (await db.synced.get(key))?.stamp
      if (before === r.stamp) continue
      let remote: Any
      try { remote = JSON.parse(r.json) } catch { continue }
      const table = db[r.table] as Table<Any, string>
      const local = await table.get(r.id)
      const mine = local && stampOf(r.table, local)
      const wins = mine === undefined || r.stamp > mine
      if (r.table === 'writings' && local && mine !== before && mine !== r.stamp) {
        const [a, b] = [local, remote] as unknown as WritingEntry[]
        const [loser, winner] = wins ? [a, b] : [b, a]
        if (clash(loser, winner)) await db.writings.put(spare(loser))
      }
      if (wins) await table.put(remote)
      await db.synced.put({ key, stamp: r.stamp })
    }
  })
}

async function pull(db: RutaDB, remote: Remote) {
  const since = ((await db.meta.get('cursor'))?.value as number | undefined) ?? 0
  const { rows, cursor } = await remote.pull(since)
  await apply(db, rows)
  if (cursor > since) await db.meta.put({ key: 'cursor', value: cursor })
}
const done = (db: RutaDB, rows: Row[]) => db.synced.bulkPut(rows.map((r) => ({ key: keyOf(r.table, r.id), stamp: r.stamp })))

/** Baja lo nuevo y sube lo pendiente. Siempre en ese orden, para no pisar nada. */
export async function sync(db: RutaDB, remote: Remote) {
  await pull(db, remote)
  for (let round = 0; round < 3; round++) {
    const todo = await pending(db)
    const plain = todo.filter((r) => r.table !== 'writings'), texts = todo.filter((r) => r.table === 'writings')
    for (let i = 0; i < plain.length; i += 400) {
      const part = plain.slice(i, i + 400)
      await remote.push(part)
      await done(db, part)
    }
    let late = false
    for (const r of texts) {
      if (await remote.pushIf(r, (await db.synced.get(keyOf(r.table, r.id)))?.stamp)) await done(db, [r])
      else late = true
    }
    if (!late) return
    await pull(db, remote)
  }
}

/** A quién pertenece el progreso de este dispositivo. */
export async function claim(db: RutaDB, uid: string): Promise<'ok' | 'other'> {
  const owner = (await db.meta.get('owner'))?.value
  if (owner && owner !== uid) return 'other'
  await db.meta.put({ key: 'owner', value: uid })
  return 'ok'
}
/** Vacía el dispositivo para que entre otra cuenta. */
export async function handOver(db: RutaDB, uid: string) {
  const all = [db.synced, db.meta, db.drafts, ...SYNC_TABLES.map((t) => db[t] as Table)]
  await db.transaction('rw', all, async () => { for (const t of all) await (t as Table).clear(); await db.meta.put({ key: 'owner', value: uid }) })
}
