// Fusión de dos copias del progreso (importación y, más adelante, sincronización). Función pura.
import type { Progress } from './types.ts'

type Stamped = { id: string; updatedAt: number }

function latest<T extends Stamped>(a: T[], b: T[]): T[] {
  const out = new Map<string, T>()
  for (const x of [...a, ...b]) {
    const prev = out.get(x.id)
    if (!prev || x.updatedAt > prev.updatedAt) out.set(x.id, x)
  }
  return [...out.values()]
}

/** Los intentos se unen por id; en lo demás prevalece la versión más reciente. */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const attempts = new Map([...a.attempts, ...b.attempts].map((x) => [x.id, x]))
  // Un ejercicio a medias que ya se terminó en la otra copia no debe reabrirse.
  const finished = new Map<string, number>()
  for (const t of attempts.values()) finished.set(t.ref, Math.max(finished.get(t.ref) ?? 0, t.finishedAt))
  return {
    app: 'ruta-c1',
    version: 1,
    exportedAt: Math.max(a.exportedAt, b.exportedAt),
    attempts: [...attempts.values()].sort((x, y) => x.finishedAt - y.finishedAt),
    cards: latest(a.cards, b.cards),
    drafts: latest(a.drafts, b.drafts).filter((d) => d.updatedAt > (finished.get(d.id) ?? 0)),
    flags: latest(a.flags, b.flags),
    writings: latest(a.writings, b.writings),
    topics: latest(a.topics, b.topics),
  }
}
