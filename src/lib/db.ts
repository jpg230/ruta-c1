import Dexie, { type Table } from 'dexie'
import { z } from 'zod'
import type { Attempt, Card, Draft, Flag, Progress, TopicState, WritingEntry } from './types.ts'
import { mergeProgress } from './merge.ts'
import { newCard, registerFailure, review, type Grade } from './srs.ts'

export class RutaDB extends Dexie {
  attempts!: Table<Attempt, string>
  cards!: Table<Card, string>
  drafts!: Table<Draft, string>
  flags!: Table<Flag, string>
  writings!: Table<WritingEntry, string>
  topics!: Table<TopicState, string>
  /** Solo para la cuenta: última versión que la nube y este dispositivo tienen en común. */
  synced!: Table<{ key: string; stamp: number }, string>
  meta!: Table<{ key: string; value: unknown }, string>
  constructor(name = 'ruta-c1') {
    super(name)
    this.version(1).stores({
      attempts: 'id, ref, kind, part, finishedAt',
      cards: 'id, memory.due, updatedAt',
      drafts: 'id, updatedAt',
      flags: 'id, ref',
      writings: 'id, taskId, updatedAt',
      topics: 'id, updatedAt',
    })
    this.version(2).stores({ synced: 'key', meta: 'key' })
  }
}
export const db = new RutaDB()
const tables = [db.attempts, db.cards, db.drafts, db.flags, db.writings, db.topics]

/** Guarda el intento, borra el borrador y manda los fallos al repaso, todo o nada. */
export async function saveAttempt(attempt: Attempt, failures: string[]) {
  await db.transaction('rw', db.attempts, db.drafts, db.cards, async () => {
    await db.attempts.add(attempt)
    await db.drafts.delete(attempt.ref)
    for (const id of failures) await db.cards.put(registerFailure(await db.cards.get(id), id, attempt.finishedAt))
  })
}

/** Cierra un simulacro: su resumen, un intento por parte y los fallos al repaso, todo o nada. */
export async function saveMock(attempts: Attempt[]) {
  await db.transaction('rw', db.attempts, db.drafts, db.cards, async () => {
    await db.attempts.bulkAdd(attempts)
    await db.drafts.delete(attempts[0].ref)
    for (const a of attempts.slice(1)) for (const m of a.marks) if (m.points < m.max) {
      const id = `q:${a.ref}:${m.n}`
      await db.cards.put(registerFailure(await db.cards.get(id), id, a.finishedAt))
    }
  })
}

export async function toggleCard(id: string, word?: Card['word']) {
  const now = Date.now()
  const card = await db.cards.get(id)
  if (card && !card.deleted) await db.cards.put({ ...card, deleted: true, updatedAt: now })
  else await db.cards.put(newCard(id, now, word))
}
export const gradeCard = (card: Card, grade: Grade) => db.cards.put(review(card, grade, Date.now()))

export async function toggleFlag(ref: string, n: number) {
  const id = `${ref}:${n}`
  const old = await db.flags.get(id)
  await db.flags.put({ id, ref, n, note: old?.note ?? '', updatedAt: Date.now(), deleted: !!old && !old.deleted })
}

export async function openTopic(id: string) {
  const now = Date.now()
  await db.topics.put({ id, openedAt: now, updatedAt: now })
}

export async function exportProgress(): Promise<Progress> {
  const [attempts, cards, drafts, flags, writings, topics] = await Promise.all(tables.map((t) => (t as Table).toArray()))
  return { app: 'ruta-c1', version: 1, exportedAt: Date.now(), attempts, cards, drafts, flags, writings, topics }
}

const row = z.looseObject({ id: z.string().min(1), updatedAt: z.number() })
const File = z.object({
  app: z.literal('ruta-c1'),
  version: z.literal(1),
  exportedAt: z.number(),
  attempts: z.array(z.looseObject({ id: z.string().min(1), ref: z.string(), finishedAt: z.number(), score: z.number(), max: z.number(), answers: z.record(z.string(), z.string()), marks: z.array(z.object({ n: z.number(), points: z.number(), max: z.number() })) })),
  cards: z.array(row.extend({ memory: z.looseObject({ due: z.number(), state: z.number(), reps: z.number() }) })),
  drafts: z.array(row.extend({ answers: z.record(z.string(), z.string()) })),
  flags: z.array(row),
  writings: z.array(row.extend({ taskId: z.string(), text: z.string() })),
  topics: z.array(row),
})

/** Añade una copia a lo que ya hay, sin perder ni duplicar nada. Devuelve los intentos nuevos. */
export async function importProgress(raw: string): Promise<number> {
  let data: unknown
  try { data = JSON.parse(raw) } catch { throw new Error('El archivo no es una copia de Ruta C1.') }
  const parsed = File.safeParse(data)
  if (!parsed.success) throw new Error('El archivo no es una copia de Ruta C1 o está dañado.')
  const before = await exportProgress()
  const merged = mergeProgress(before, parsed.data as unknown as Progress)
  await db.transaction('rw', tables, async () => {
    await Promise.all(tables.map((t) => (t as Table).clear()))
    await Promise.all([
      db.attempts.bulkPut(merged.attempts), db.cards.bulkPut(merged.cards), db.drafts.bulkPut(merged.drafts),
      db.flags.bulkPut(merged.flags), db.writings.bulkPut(merged.writings), db.topics.bulkPut(merged.topics),
    ])
  })
  return merged.attempts.length - before.attempts.length
}

export async function deleteEverything() {
  await db.transaction('rw', [...tables, db.synced], () => Promise.all([...tables, db.synced].map((t) => (t as Table).clear())))
  localStorage.clear()
  if ('caches' in window) await caches.delete('audios')
}
