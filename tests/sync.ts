// Los mismos casos se pasan con una nube simulada (npm test) y con el emulador de Firebase (npm run emulador).
import { expect, it } from 'vitest'
import { RutaDB } from '../src/lib/db.ts'
import { claim, handOver, pending, sync, type Remote } from '../src/lib/sync.ts'
import type { Attempt, Card, WritingEntry } from '../src/lib/types.ts'
import { newCard } from '../src/lib/srs.ts'

let n = 0
const device = () => new RutaDB(`d${++n}-${Math.random()}`)
const attempt = (id: string, finishedAt = 1000): Attempt => ({ id, kind: 'exam', ref: 'rue1-001', part: 'rue1', mode: 'ritmo', startedAt: 0, finishedAt, seconds: 60, answers: { 1: 'A' }, marks: [{ n: 1, points: 1, max: 1 }], score: 1, max: 1 })
const card = (id: string, updatedAt: number, o: Partial<Card> = {}): Card => ({ ...newCard(id, 0), updatedAt, ...o })
const text = (id: string, t: string, updatedAt: number): WritingEntry => ({ id, taskId: 'essay-001', text: t, seconds: 0, createdAt: 0, updatedAt })
const ids = async (d: RutaDB) => (await d.attempts.toArray()).map((a) => a.id).sort()

export function cases(cloud: () => Remote) {
  it('el progreso hecho sin cuenta sube, llega al otro dispositivo y no se duplica', async () => {
    const r = cloud(), a = device(), b = device()
    await a.attempts.bulkAdd([attempt('1'), attempt('2')]); await a.cards.put(card('q:x:1', 5))
    await claim(a, 'u'); await sync(a, r); await sync(b, r); await sync(a, r); await sync(b, r)
    expect(await ids(b)).toEqual(['1', '2'])
    expect(await b.cards.count()).toBe(1)
    expect(await pending(a)).toEqual([]); expect(await pending(b)).toEqual([])
  })
  it('dos dispositivos sin conexión a la vez: se conservan los intentos de los dos', async () => {
    const r = cloud(), a = device(), b = device()
    await a.attempts.add(attempt('a1', 10)); await b.attempts.add(attempt('b1', 5))
    await sync(a, r); await sync(b, r); await sync(a, r)
    expect(await ids(a)).toEqual(['a1', 'b1']); expect(await ids(b)).toEqual(['a1', 'b1'])
  })
  it('en las tarjetas prevalece la más reciente, sea cual sea el orden, y un borrado se respeta', async () => {
    const r = cloud(), a = device(), b = device()
    await a.cards.bulkPut([card('x', 100), card('y', 100)]); await sync(a, r); await sync(b, r)
    await a.cards.put(card('x', 200, { deleted: true })); await b.cards.put(card('x', 150))
    await b.cards.put(card('y', 300)); await a.cards.put(card('y', 250))
    await sync(a, r); await sync(b, r); await sync(a, r)
    for (const d of [a, b]) { expect(await d.cards.get('x')).toMatchObject({ updatedAt: 200, deleted: true }); expect((await d.cards.get('y'))!.updatedAt).toBe(300) }
  })
  it('un mismo texto escrito en dos sitios sin conexión no pierde ninguna versión', async () => {
    const r = cloud(), a = device(), b = device()
    await a.writings.put(text('w', 'Hello', 1)); await sync(a, r); await sync(b, r)
    await a.writings.put(text('w', 'Hello from the phone', 20)); await b.writings.put(text('w', 'Hello from the computer', 30))
    await sync(a, r); await sync(b, r); await sync(a, r); await sync(b, r)
    for (const d of [a, b]) expect((await d.writings.toArray()).map((w) => w.text).sort()).toEqual(['Hello from the computer', 'Hello from the phone'])
    // Seguir escribiendo en un solo sitio no crea copias.
    await a.writings.put(text('w', 'Hello from the computer, again', 40)); await sync(a, r); await sync(b, r)
    expect(await b.writings.count()).toBe(2)
  })
  it('si otro dispositivo sube el texto entre la bajada y la subida, tampoco se pierde', async () => {
    const r = cloud(), a = device(), b = device()
    await a.writings.put(text('w', 'One', 1)); await sync(a, r); await sync(b, r)
    await a.writings.put(text('w', 'Version A', 50)); await b.writings.put(text('w', 'Version B', 40))
    let once = true
    const slow: Remote = { ...r, pull: async (s) => { const x = await r.pull(s); if (once) { once = false; await sync(b, r) } return x } }
    await sync(a, slow); await sync(b, r); await sync(a, r)
    for (const d of [a, b]) { expect((await d.writings.toArray()).map((w) => w.text).sort()).toEqual(['Version A', 'Version B']); expect((await d.writings.get('w'))!.text).toBe('Version A') }
  })
  it('borrar todo llega a los demás, pero respeta lo hecho después', async () => {
    const r = cloud(), a = device(), b = device()
    await a.attempts.add(attempt('viejo', 10)); await sync(a, r); await sync(b, r)
    await b.attempts.add(attempt('sin subir', 20))
    await r.wipe(1000); await b.attempts.add(attempt('nuevo', 2000))
    await sync(b, r); await sync(b, r)
    expect(await ids(b)).toEqual(['nuevo'])
    const c = device(); await sync(c, r)
    expect(await ids(c)).toEqual(['nuevo'])
  })
  it('un corte a mitad de la subida no pierde ni duplica', async () => {
    const r = cloud(), a = device(), b = device()
    await a.attempts.bulkAdd(Array.from({ length: 900 }, (_, i) => attempt(`t${i}`, i + 1)))
    let calls = 0
    await expect(sync(a, { ...r, push: async (x) => { if (++calls === 2) throw new Error('corte'); return r.push(x) } })).rejects.toThrow('corte')
    expect((await pending(a)).length).toBe(500)
    await sync(a, r); await sync(b, r)
    expect(await b.attempts.count()).toBe(900)
  })
}
export function localCases() {
  it('el progreso de un dispositivo no se mezcla con el de otra cuenta', async () => {
    const d = device()
    await d.attempts.add(attempt('1'))
    expect(await claim(d, 'ana')).toBe('ok'); expect(await claim(d, 'ana')).toBe('ok'); expect(await claim(d, 'luis')).toBe('other')
    await handOver(d, 'luis')
    expect(await d.attempts.count()).toBe(0); expect(await claim(d, 'luis')).toBe('ok')
  })
}
