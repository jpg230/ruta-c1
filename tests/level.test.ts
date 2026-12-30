import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { levelAdvice } from '../src/lib/level.ts'
import { db, saveMock } from '../src/lib/db.ts'
import { partFraction } from '../src/lib/stats.ts'
import type { LevelTest } from '../src/content/schema.ts'
import type { Attempt } from '../src/lib/types.ts'

const t = JSON.parse(readFileSync('content/level-test.json', 'utf8')) as LevelTest
const all = [...t.language, ...t.reading.questions, ...t.listening.flatMap((x) => x.questions)]
const marks = (ok: (q: (typeof all)[number]) => boolean) => all.map((q) => ({ n: q.n, max: 1, points: ok(q) ? 1 : 0 }))

describe('prueba de nivel', () => {
  it('con todo bien no manda a ningún tema y propone lo más exigente', () => {
    const r = levelAdvice(t, marks(() => true))
    expect(r.topics).toEqual([])
    expect(r.reading.to).toContain('parte=5')
    expect(r.listening.to).toContain('parte=3')
  })
  it('pone delante los fallos de B2', () => {
    const r = levelAdvice(t, marks((q) => !['passive', 'inversion'].includes('topic' in q ? q.topic : '')))
    expect(r.topics).toEqual(['passive', 'inversion'])
  })
  it('distingue base floja, base sin C1 y nivel alto', () => {
    const s = [marks(() => false), marks((q) => q.band === 'B2'), marks(() => true)].map((m) => levelAdvice(t, m).summary)
    expect(new Set(s).size).toBe(3)
  })
  it('un tema repetido solo sale una vez', () => {
    const r = levelAdvice(t, marks(() => false))
    expect(new Set(r.topics).size).toBe(r.topics.length)
  })
})

describe('simulacro', () => {
  it('guarda el resumen y las partes, manda los fallos al repaso y borra el borrador', async () => {
    const base = { mode: 'examen', startedAt: 0, finishedAt: 5, seconds: 60 } as const
    const part: Attempt = { ...base, id: 'p1', kind: 'exam', ref: 'rue1-m1', part: 'rue1', answers: { 1: 'A' }, marks: [{ n: 1, points: 1, max: 1 }, { n: 2, points: 0, max: 1 }], score: 1, max: 2, session: 's1' }
    await db.drafts.put({ id: 'rue-m1', kind: 'mock', mode: 'examen', answers: {}, startedAt: 0, seconds: 1, updatedAt: 1 })
    await saveMock([{ ...base, id: 's1', kind: 'mock', ref: 'rue-m1', answers: {}, marks: [{ n: 1, points: 1, max: 2 }], score: 1, max: 2 }, part])
    expect(await db.drafts.count()).toBe(0)
    expect((await db.cards.toArray()).map((c) => c.id)).toEqual(['q:rue1-m1:2'])
    expect(partFraction('rue1', await db.attempts.toArray())).toBe(0.5)
  })
})
