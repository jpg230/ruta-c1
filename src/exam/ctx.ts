import type { Exercise } from '../content/schema.ts'
import type { Answers, Mark } from '../lib/scoring.ts'
import type { Highlight } from '../lib/types.ts'

export type ExamCtx = {
  ex: Exercise
  answers: Answers
  set: (n: number, value: string) => void
  current: number
  setCurrent: (n: number) => void
  /** Solo en la corrección. */
  marks?: Mark[]
  discarded: Record<string, string[]>
  discard: (n: number, letter: string) => void
  highlights: Highlight[]
  unhighlight: (h: Highlight) => void
  tab: 'texto' | 'preguntas'
  setTab: (t: 'texto' | 'preguntas') => void
  /** Guion durante la escucha (solo en práctica): audios que lo tienen abierto. */
  script?: { open: string[]; toggle: (audio: string) => void }
  /** Guarda y recupera el desplazamiento de cada panel. */
  scroll: { get: (k: string) => number; set: (k: string, v: number) => void }
}
export const markOf = (c: ExamCtx, n: number) => c.marks?.find((m) => m.n === n)
export const isGood = (m?: Mark) => !!m && m.points === m.max
