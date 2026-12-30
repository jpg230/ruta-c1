// Repaso espaciado con FSRS. Funciones puras sobre `Card`; guardar es cosa de db.ts.
import { createEmptyCard, fsrs, Rating, type Card as FsrsCard, type Grade } from 'ts-fsrs'
import type { Card, Memory } from './types.ts'

const scheduler = fsrs({ request_retention: 0.9, maximum_interval: 365 })
export { Rating }
export type { Grade }

const toMemory = (c: FsrsCard): Memory => ({
  due: c.due.getTime(),
  stability: c.stability,
  difficulty: c.difficulty,
  scheduled_days: c.scheduled_days,
  reps: c.reps,
  lapses: c.lapses,
  learning_steps: c.learning_steps,
  state: c.state,
  ...(c.last_review ? { last_review: c.last_review.getTime() } : {}),
})
const toFsrs = (m: Memory) => ({ ...m, due: new Date(m.due), last_review: m.last_review ? new Date(m.last_review) : undefined }) as FsrsCard

export function newCard(id: string, now: number, word?: Card['word']): Card {
  return { id, memory: toMemory(createEmptyCard(new Date(now))), createdAt: now, updatedAt: now, ...(word ? { word } : {}) }
}

export function review(card: Card, grade: Grade, now: number): Card {
  return { ...card, memory: toMemory(scheduler.next(toFsrs(card.memory), new Date(now), grade).card), updatedAt: now }
}

/** Un fallo en un ejercicio crea la tarjeta o, si ya existía, cuenta como olvido. */
export function registerFailure(existing: Card | undefined, id: string, now: number): Card {
  if (!existing || existing.deleted) return newCard(id, now)
  if (existing.memory.reps === 0) return existing
  return review(existing, Rating.Again, now)
}

/** Cuándo volvería a salir la tarjeta con cada valoración. */
export function preview(card: Card, now: number): Record<Grade, number> {
  const p = scheduler.repeat(toFsrs(card.memory), new Date(now))
  return { 1: p[1].card.due.getTime(), 2: p[2].card.due.getTime(), 3: p[3].card.due.getTime(), 4: p[4].card.due.getTime() }
}

export const isDue = (card: Card, now: number) => !card.deleted && card.memory.due <= now

export function interval(ms: number): string {
  const min = Math.round(ms / 60000)
  if (min < 60) return `${Math.max(1, min)} min`
  if (min < 60 * 24) return `${Math.round(min / 60)} h`
  const d = Math.round(min / 1440)
  if (d < 31) return `${d} d`
  if (d < 365) return `${Math.round(d / 30.4)} mes${Math.round(d / 30.4) === 1 ? '' : 'es'}`
  return '1 año'
}
