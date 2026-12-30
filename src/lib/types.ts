import type { Answers, Mark } from './scoring.ts'
import type { Level, PartId } from '../content/schema.ts'

/** Un intento terminado. Nunca se modifica: al fusionar basta con unir por id. */
export type Attempt = {
  id: string
  kind: 'exam' | 'grammar' | 'verbs'
  ref: string
  part?: PartId
  level?: Level
  mode: 'ritmo' | 'crono' | 'examen'
  startedAt: number
  finishedAt: number
  seconds: number
  answers: Answers
  marks: Mark[]
  score: number
  max: number
  /** Listening hecho con el guion a la vista: no cuenta para la estimación de nivel. */
  helped?: boolean
}

/** Estado de una tarjeta FSRS, con las fechas en milisegundos para poder exportarlo. */
export type Memory = {
  due: number
  stability: number
  difficulty: number
  scheduled_days: number
  reps: number
  lapses: number
  learning_steps: number
  state: number
  last_review?: number
}
/** id: `q:ejercicio:n`, `g:tema:n`, `pv:id`, `iv:id`, `co|vo|cn|wf|cf:id` (listas) o `w:texto`. Gana la versión más reciente. */
export type Card = {
  id: string
  memory: Memory
  createdAt: number
  updatedAt: number
  /** Lápida: así un borrado no reaparece al fusionar con una copia antigua. */
  deleted?: boolean
  word?: { text: string; note: string; context: string }
}

export type Highlight = { key: string; start: number; end: number }
export type Draft = {
  id: string
  kind: 'exam' | 'grammar'
  mode: Attempt['mode']
  answers: Answers
  startedAt: number
  seconds: number
  updatedAt: number
  highlights?: Highlight[]
  discarded?: Record<string, string[]>
  current?: number
  tab?: 'texto' | 'preguntas'
  scroll?: Record<string, number>
  /** Paso del modo examen de Listening. */
  step?: number
  /** Audios con el guion abierto, y si se ha llegado a abrir alguno. */
  script?: string[]
  helped?: boolean
  /** Preguntas de gramática ya comprobadas. */
  checked?: number[]
}

export type Flag = { id: string; ref: string; n: number; note: string; updatedAt: number; deleted?: boolean }
export type WritingMarks = { C: number; CA: number; O: number; L: number }
export type WritingEntry = {
  id: string
  taskId: string
  text: string
  seconds: number
  createdAt: number
  updatedAt: number
  marks?: WritingMarks
  feedback?: string
  checks?: string[]
}
export type TopicState = { id: string; openedAt: number; updatedAt: number }

export type Progress = {
  app: 'ruta-c1'
  version: 1
  exportedAt: number
  attempts: Attempt[]
  cards: Card[]
  drafts: Draft[]
  flags: Flag[]
  writings: WritingEntry[]
  topics: TopicState[]
}
