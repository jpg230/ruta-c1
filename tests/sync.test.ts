import 'fake-indexeddb/auto'
import { describe } from 'vitest'
import { RESET, type Remote, type Row } from '../src/lib/sync.ts'
import { cases, localCases } from './sync.ts'

/** Nube en memoria con la misma conducta: reloj del servidor y solape al leer. */
function memory(): Remote {
  const rows = new Map<string, Row & { at: number }>()
  let clock = 1
  const put = (r: Row) => rows.set(`${r.table}:${r.id}`, { ...r, at: ++clock })
  return {
    pull: async (since) => { const l = [...rows.values()].filter((r) => r.at > since - 2).sort((a, b) => a.at - b.at); return { rows: l.map(({ at: _, ...r }) => r), cursor: Math.max(since, ...l.map((r) => r.at)) } },
    push: async (l) => l.forEach(put),
    pushIf: async (r, expected) => { const now = rows.get(`${r.table}:${r.id}`); if (now && now.stamp !== expected) return false; put(r); return true },
    wipe: async (stamp) => { for (const [k, r] of rows) if (r.table !== RESET) rows.delete(k); put({ table: RESET, id: 'todo', stamp, json: '{}' }) },
  }
}
describe('sincronización con una nube simulada', () => { cases(memory); localCases() })
