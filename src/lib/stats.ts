import type { Attempt } from './types.ts'
import type { PartId } from '../content/schema.ts'
import { PARTS, PART_IDS, partMax, type Skill } from './scoring.ts'

export type TopicStatus = 'sin-ver' | 'en-marcha' | 'dominado'
/** Dominado: último intento del tema con un 85 % o más. */
export function topicStatus(id: string, attempts: Attempt[], opened: Set<string>): TopicStatus {
  const mine = attempts.filter((a) => a.kind === 'grammar' && a.ref === id).sort((a, b) => a.finishedAt - b.finishedAt)
  const last = mine.at(-1)
  if (last && last.score / last.max >= 0.85) return 'dominado'
  return last || opened.has(id) ? 'en-marcha' : 'sin-ver'
}

/** Media de los tres últimos intentos de cada parte, sin contar los hechos leyendo el guion. */
export function partFraction(part: PartId, attempts: Attempt[]): number | null {
  const last = attempts.filter((a) => a.part === part && !a.helped).sort((a, b) => b.finishedAt - a.finishedAt).slice(0, 3)
  return last.length ? last.reduce((s, a) => s + a.score / a.max, 0) / last.length : null
}

/** Fracción de una destreza, ponderada por los puntos de cada parte hecha. */
export function skillFraction(skill: Skill, attempts: Attempt[]): { fraction: number; done: PartId[]; missing: PartId[] } | null {
  const parts = PART_IDS.filter((p) => PARTS[p].skill === skill)
  const scored = parts.map((p) => ({ p, f: partFraction(p, attempts) }))
  const done = scored.filter((x) => x.f !== null)
  if (!done.length) return null
  const max = done.reduce((s, x) => s + partMax(x.p), 0)
  return { fraction: done.reduce((s, x) => s + x.f! * partMax(x.p), 0) / max, done: done.map((x) => x.p), missing: parts.filter((p) => !done.some((d) => d.p === p)) }
}

export type Weak = { kind: 'part' | 'topic'; id: string; fraction: number }
/** Los tres puntos más flojos, solo de lo ya practicado y por debajo del 85 %. */
export function weakest(attempts: Attempt[], topics: string[]): Weak[] {
  const out: Weak[] = []
  for (const p of PART_IDS) { const f = partFraction(p, attempts); if (f !== null) out.push({ kind: 'part', id: p, fraction: f }) }
  for (const t of topics) {
    const last = attempts.filter((a) => a.kind === 'grammar' && a.ref === t).sort((a, b) => b.finishedAt - a.finishedAt)[0]
    if (last) out.push({ kind: 'topic', id: t, fraction: last.score / last.max })
  }
  return out.filter((w) => w.fraction < 0.85).sort((a, b) => a.fraction - b.fraction).slice(0, 3)
}

/** El siguiente ejercicio de una parte: primero los no hechos, luego el más antiguo. */
export function nextExercise(ids: string[], attempts: Attempt[]): string | undefined {
  const last = (id: string) => Math.max(0, ...attempts.filter((a) => a.ref === id).map((a) => a.finishedAt))
  return [...ids].sort((a, b) => last(a) - last(b))[0]
}
/** Lo que propone Inicio: el primer ejercicio sin hacer de la parte menos practicada, para que se alternen. */
export function suggestion<T extends { id: string; part: string }>(list: T[], attempts: Attempt[]): T | undefined {
  const done = new Set(attempts.map((a) => a.ref)), count: Record<string, number> = {}
  for (const e of list) count[e.part] = (count[e.part] ?? 0) + (done.has(e.id) ? 1 : 0)
  return list.filter((e) => !done.has(e.id)).sort((a, b) => count[a.part] - count[b.part])[0]
}
