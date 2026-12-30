import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mergeProgress } from '../src/lib/merge.ts'
import { interval, isDue, newCard, preview, Rating, registerFailure, review } from '../src/lib/srs.ts'
import { parseMarks, askPrompt } from '../src/lib/claude.ts'
import { nextExercise, suggestion, partFraction, skillFraction, topicStatus, weakest } from '../src/lib/stats.ts'
import { parentOf } from '../src/lib/nav.ts'
import type { Attempt, Progress } from '../src/lib/types.ts'

const DAY = 86400000
const attempt = (id: string, o: Partial<Attempt> = {}): Attempt => ({ id, kind: 'exam', ref: 'rue1-001', part: 'rue1', mode: 'ritmo', startedAt: 0, finishedAt: 1000, seconds: 60, answers: { 1: 'A' }, marks: [{ n: 1, points: 1, max: 1 }], score: 1, max: 1, ...o })
const progress = (o: Partial<Progress> = {}): Progress => ({ app: 'ruta-c1', version: 1, exportedAt: 0, attempts: [], cards: [], drafts: [], flags: [], writings: [], topics: [], ...o })

describe('repaso', () => {
  it('una tarjeta nueva está pendiente y se aleja al acertar', () => {
    let c = newCard('pv:x', 0)
    expect(isDue(c, 0)).toBe(true)
    const gaps: number[] = []
    let now = 0
    for (let i = 0; i < 5; i++) { c = review(c, Rating.Good, now); gaps.push(c.memory.due - now); now = c.memory.due }
    expect(gaps.at(-1)!).toBeGreaterThan(gaps[1])
    expect(gaps.at(-1)!).toBeGreaterThan(7 * DAY)
  })
  it('cuanto mejor la valoración, más tarda en volver', () => {
    const c = review(review(newCard('x', 0), Rating.Good, 0), Rating.Good, 600000), p = preview(c, 5 * DAY)
    expect(p[1]).toBeLessThan(p[2]); expect(p[2]).toBeLessThanOrEqual(p[3]); expect(p[3]).toBeLessThan(p[4])
  })
  it('un fallo crea la tarjeta, no la duplica y cuenta como olvido si ya se había aprendido', () => {
    const c = registerFailure(undefined, 'q:a:1', 5)
    expect(c.id).toBe('q:a:1')
    expect(registerFailure(c, 'q:a:1', 9)).toBe(c)
    let l = c
    for (let i = 0; i < 4; i++) l = review(l, Rating.Good, l.memory.due)
    const later = registerFailure(l, 'q:a:1', l.memory.due)
    expect(later.memory.lapses).toBe(1)
    expect(later.memory.due).toBeLessThan(l.memory.due + DAY)
    expect(registerFailure({ ...l, deleted: true }, 'q:a:1', 7).deleted).toBeUndefined()
  })
  it('sobrevive a la exportación en JSON', () => {
    const c = review(newCard('x', 0), Rating.Good, 0)
    expect(review(JSON.parse(JSON.stringify(c)), Rating.Good, DAY)).toEqual(review(c, Rating.Good, DAY))
  })
  it('expresa los intervalos', () => expect([interval(1000), interval(3 * 3600000), interval(4 * DAY), interval(61 * DAY), interval(400 * DAY)]).toEqual(['1 min', '3 h', '4 d', '2 meses', '1 año']))
})

describe('fusión', () => {
  const card = (updatedAt: number, due: number) => ({ ...newCard('pv:x', 0), updatedAt, memory: { ...newCard('pv:x', 0).memory, due } })
  const a = progress({ attempts: [attempt('1'), attempt('2', { finishedAt: 2000 })], cards: [card(10, 1)] })
  const b = progress({ attempts: [attempt('2', { finishedAt: 2000 }), attempt('3', { finishedAt: 3000 })], cards: [card(20, 2)] })
  it('une los intentos sin perder ni duplicar', () => expect(mergeProgress(a, b).attempts.map((x) => x.id)).toEqual(['1', '2', '3']))
  it('en las tarjetas gana la más reciente, en cualquier orden', () => {
    expect(mergeProgress(a, b).cards[0].memory.due).toBe(2)
    expect(mergeProgress(b, a).cards[0].memory.due).toBe(2)
  })
  it('es idempotente', () => { const m = mergeProgress(a, b); expect(mergeProgress(m, b)).toEqual(m); expect(mergeProgress(m, m)).toEqual(m) })
  it('una tarjeta borrada no reaparece con una copia antigua', () => {
    const gone = progress({ cards: [{ ...card(30, 1), deleted: true }] })
    expect(mergeProgress(gone, b).cards[0].deleted).toBe(true)
  })
  it('un borrador ya terminado en el otro dispositivo no se reabre', () => {
    const draft = { id: 'rue1-001', kind: 'exam' as const, mode: 'ritmo' as const, answers: {}, startedAt: 0, seconds: 5, updatedAt: 500 }
    expect(mergeProgress(progress({ drafts: [draft] }), progress({ attempts: [attempt('1')] })).drafts).toEqual([])
    expect(mergeProgress(progress({ drafts: [{ ...draft, updatedAt: 5000 }] }), progress({ attempts: [attempt('1')] })).drafts).toHaveLength(1)
  })
})

describe('base de datos', () => {
  beforeEach(() => { vi.stubGlobal('localStorage', { clear() {} }); vi.stubGlobal('window', {}) })
  it('guarda el intento, borra el borrador, manda los fallos al repaso y recupera la copia', async () => {
    const { db, saveAttempt, exportProgress, importProgress, deleteEverything } = await import('../src/lib/db.ts')
    await db.drafts.put({ id: 'rue1-001', kind: 'exam', mode: 'ritmo', answers: {}, startedAt: 0, seconds: 0, updatedAt: 0 })
    await saveAttempt(attempt('a'), ['q:rue1-001:2'])
    expect(await db.drafts.count()).toBe(0)
    expect((await db.cards.toArray()).map((c) => c.id)).toEqual(['q:rue1-001:2'])
    const copy = JSON.stringify(await exportProgress())
    await deleteEverything()
    expect(await db.attempts.count()).toBe(0)
    expect(await importProgress(copy)).toBe(1)
    expect(await importProgress(copy)).toBe(0)
    expect(await db.attempts.count()).toBe(1)
    await expect(importProgress('{"app":"otra"}')).rejects.toThrow('copia de Ruta C1')
    await expect(importProgress('hola')).rejects.toThrow('copia de Ruta C1')
    expect(await db.attempts.count()).toBe(1)
  })
})

describe('Claude', () => {
  it('lee la línea de notas aunque venga con adornos', () => {
    expect(parseMarks('bla\nNOTAS: C=4; CA=3; O=4; L=3')).toEqual({ C: 4, CA: 3, O: 4, L: 3 })
    expect(parseMarks('**NOTAS: C=4,5; CA=3; O=4; L=3.5**')).toEqual({ C: 4.5, CA: 3, O: 4, L: 3.5 })
    expect(parseMarks('NOTAS: C=4; CA=3; O=4; L=3\n…\nnotas: c=5; ca=5; o=5; l=5')).toEqual({ C: 5, CA: 5, O: 5, L: 5 })
  })
  it('rechaza lo que no cumple el formato', () => { for (const s of ['', 'C=4; CA=3', 'NOTAS: C=9; CA=3; O=4; L=3', 'NOTAS: C=5.5; CA=3; O=4; L=3']) expect(parseMarks(s), s).toBeNull() })
  it('el texto de una duda incluye todo lo necesario', () => {
    const t = askPrompt({ task: 'T', context: 'CTX', question: 'Q', options: ['A. x'], mine: '', correct: 'A. x', why: 'W' })
    for (const s of ['CTX', 'Q', 'A. x', '(en blanco)', 'W', 'en español', 'ejemplos']) expect(t).toContain(s)
  })
})

describe('estadísticas y navegación', () => {
  it('estado de los temas', () => {
    const g = (score: number, finishedAt: number) => attempt(`g${finishedAt}`, { kind: 'grammar', ref: 'wish', part: undefined, score, max: 20, finishedAt })
    expect(topicStatus('wish', [], new Set())).toBe('sin-ver')
    expect(topicStatus('wish', [], new Set(['wish']))).toBe('en-marcha')
    expect(topicStatus('wish', [g(17, 2), g(5, 1)], new Set())).toBe('dominado')
    expect(topicStatus('wish', [g(17, 1), g(5, 2)], new Set())).toBe('en-marcha')
  })
  it('pondera por puntos e indica las partes sin datos', () => {
    const list = [attempt('1', { score: 8, max: 8 }), attempt('2', { part: 'rue5', ref: 'rue5-001', score: 0, max: 12 })]
    expect(partFraction('rue1', list)).toBe(1)
    expect(partFraction('rue2', list)).toBeNull()
    expect(partFraction('rue1', [...list, attempt('3', { score: 0, max: 8, finishedAt: 2000, helped: true })])).toBe(1)
    expect(skillFraction('reading', list)).toMatchObject({ fraction: 0.4, missing: ['rue6', 'rue7', 'rue8'] })
    expect(skillFraction('listening', list)).toBeNull()
    expect(weakest(list, []).map((w) => w.id)).toEqual(['rue5'])
    expect(nextExercise(['rue1-001', 'rue1-002'], list)).toBe('rue1-002')
    const all = ['rue1-001', 'rue1-002', 'rue2-001'].map((id) => ({ id, part: id.slice(0, 4) }))
    expect(suggestion(all, [])?.id).toBe('rue1-001')
    expect(suggestion(all, list)?.id).toBe('rue2-001')
  })
  it('siempre hay una pantalla superior', () => {
    expect(parentOf('/ejercicio/rue1-001')).toBe('/examen')
    expect(parentOf('/gramatica/tema/wish/ejercicios')).toBe('/gramatica/tema/wish')
    expect(parentOf('/gramatica/tema/wish')).toBe('/gramatica')
    expect(parentOf('/repaso/sesion')).toBe('/repaso')
    expect(parentOf('/ajustes')).toBe('/')
  })
})
