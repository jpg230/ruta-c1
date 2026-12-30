// Corrección y puntuación. Sin dependencias de la interfaz: lo usan la app, las pruebas y el validador.
import type { Exercise, ExerciseOf, GrammarExercise, PartId } from '../content/schema.ts'

// ------------------------------------------------------------ Normalización

const NEGATIVE: Record<string, string> = { "can't": 'cannot', "won't": 'will not', "shan't": 'shall not' }

/** Palabras cuya terminación 's puede ser «is» o «has», no un posesivo. */
const IS_HAS = new Set(['it', 'he', 'she', 'that', 'there', 'what', 'who', 'where', 'here', 'how', 'when', 'everyone', 'everybody', 'someone', 'somebody', 'nobody'])

const SPELLING: [RegExp, string][] = [
  [/\b(colou?r|favou?r|behaviou?r|neighbou?r|honou?r|labou?r|humou?r|rumou?r|harbou?r|flavou?r|endeavou?r|glamou?r)/g, '$1'],
  [/\b(\w{3,})is(e|ed|es|er|ers|ing|ation|ations)\b/g, '$1iz$2'],
  [/\banalys(e|ed|es|ing)\b/g, 'analyz$1'],
  [/\b(cent|theat|met|lit|fib)re(s?)\b/g, '$1er$2'],
  [/\b(travel|cancel|model|label|level|signal|counsel|fuel|quarrel|marvel)l(ed|ing|er|ers|ous)\b/g, '$1$2'],
  [/\b(defen|offen|preten|licen)ce(s?)\b/g, '$1se$2'],
  [/\bpractis(e|ed|es|ing)\b/g, 'practic$1'],
  [/\bprogramme(s?)\b/g, 'program$1'],
  [/\b(fulfil|enrol|instil)(s?)\b(?!l)/g, '$1l$2'],
  [/\bskilful/g, 'skillful'],
  [/\b(cata|dia|ana)logue(s?)\b/g, '$1log$2'],
  [/\bgrey/g, 'gray'],
  [/\bjudgement/g, 'judgment'],
  [/\bjewellery\b/g, 'jewelry'],
  [/\b(learn|burn|dream|spell|spoil|lean)t\b/g, '$1ed'],
  [/\btowards\b/g, 'toward'],
]

/** Unifica mayúsculas, espacios, apóstrofos, puntuación final y grafía británica o americana. */
export function normalise(raw: string): string {
  let s = raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”«»"]/g, '')
    .replace(/[‐‑–—]/g, '-')
    .replace(/[.,;:!?]+(?=\s|$)/g, ' ')
    .replace(/\bcan not\b/g, 'cannot')
    .replace(/\s+/g, ' ')
    .trim()
  for (const [from, to] of SPELLING) s = s.replace(from, to)
  s = s.replace(/\b(colo|favo|behavio|neighbo|hono|labo|humo|rumo|harbo|flavo|endeavo|glamo)ur/g, '$1r')
  return s
}

/** Todas las lecturas posibles de una respuesta al desarrollar las contracciones. */
export function expansions(raw: string): Set<string> {
  let forms = ['']
  for (const word of normalise(raw).split(' ')) {
    const options = expandWord(word)
    forms = forms.flatMap((f) => options.map((o) => (f ? `${f} ${o}` : o)))
  }
  return new Set(forms)
}

function expandWord(word: string): string[] {
  if (NEGATIVE[word]) return [NEGATIVE[word]]
  let m
  if ((m = /^(.+)n't$/.exec(word))) return [`${m[1]} not`]
  if ((m = /^(.+)'ll$/.exec(word))) return [`${m[1]} will`]
  if ((m = /^(.+)'ve$/.exec(word))) return [`${m[1]} have`]
  if ((m = /^(.+)'re$/.exec(word))) return [`${m[1]} are`]
  if (word === "i'm") return ['i am']
  if ((m = /^(.+)'d$/.exec(word))) return [`${m[1]} had`, `${m[1]} would`]
  if ((m = /^(.+)'s$/.exec(word)) && IS_HAS.has(m[1])) return [`${m[1]} is`, `${m[1]} has`]
  return [word]
}

/** Las contracciones cuentan como las palabras que representan, salvo can't (= cannot), que es una. */
export function countWords(raw: string): number {
  const s = normalise(raw)
  if (!s) return 0
  return s.split(' ').reduce((n, w) => n + expandWord(w)[0].split(' ').length, 0)
}

/** Recuento de un texto corrido (Writing, longitud de los ejercicios). */
export function countRunning(text: string): number {
  return (text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) ?? []).length
}

export function matches(answer: string, accepted: string[]): boolean {
  if (!answer.trim()) return false
  const mine = expansions(answer)
  return accepted.some((a) => [...expansions(a)].some((f) => mine.has(f)))
}

// --------------------------------------------------- Parte 4: dos mitades

type Rue4Question = ExerciseOf<'rue4'>['questions'][number]
export type KeywordResult = { points: 0 | 1 | 2; first: boolean; second: boolean; problem?: 'key' | 'length' }

export function fullAnswers(q: Pick<Rue4Question, 'sets'>): string[] {
  return q.sets.flatMap((s) => s.first.flatMap((a) => s.second.map((b) => `${a} ${b}`))).filter((a) => {
    const n = countWords(a)
    return n >= 3 && n <= 6
  })
}

export function scoreKeyword(q: Pick<Rue4Question, 'sets' | 'key'>, answer: string): KeywordResult {
  const none = { points: 0, first: false, second: false } as const
  if (!answer.trim()) return none
  const forms = [...expansions(answer)]
  const key = normalise(q.key)
  const starts = (part: string) => [...expansions(part)].some((p) => forms.some((f) => f === p || f.startsWith(p + ' ')))
  const ends = (part: string) => [...expansions(part)].some((p) => forms.some((f) => f === p || f.endsWith(' ' + p)))
  const first = q.sets.some((s) => s.first.some(starts))
  const second = q.sets.some((s) => s.second.some(ends))
  if (!forms.some((f) => f.split(' ').includes(key))) return { ...none, problem: 'key' }
  const words = countWords(answer)
  if (words < 3 || words > 6) return { ...none, problem: 'length' }
  if (matches(answer, fullAnswers(q))) return { points: 2, first: true, second: true }
  // Las dos mitades están, pero no forman una combinación válida: solo puntúa una.
  if (first && second) return { points: 1, first: true, second: false }
  return { points: first || second ? 1 : 0, first, second }
}

// ------------------------------------------------------ Partes del examen

export type Skill = 'reading' | 'uoe' | 'listening' | 'writing' | 'speaking'

export const PARTS: Record<PartId, { paper: 'rue' | 'listening'; number: number; name: string; skill: Skill; questions: number; points: number; minutes: number }> = {
  rue1: { paper: 'rue', number: 1, name: 'Multiple-choice cloze', skill: 'reading', questions: 8, points: 1, minutes: 9 },
  rue2: { paper: 'rue', number: 2, name: 'Open cloze', skill: 'uoe', questions: 8, points: 1, minutes: 9 },
  rue3: { paper: 'rue', number: 3, name: 'Word formation', skill: 'uoe', questions: 8, points: 1, minutes: 8 },
  rue4: { paper: 'rue', number: 4, name: 'Key word transformations', skill: 'uoe', questions: 6, points: 2, minutes: 10 },
  rue5: { paper: 'rue', number: 5, name: 'Multiple choice', skill: 'reading', questions: 6, points: 2, minutes: 15 },
  rue6: { paper: 'rue', number: 6, name: 'Cross-text multiple matching', skill: 'reading', questions: 4, points: 2, minutes: 11 },
  rue7: { paper: 'rue', number: 7, name: 'Gapped text', skill: 'reading', questions: 6, points: 2, minutes: 14 },
  rue8: { paper: 'rue', number: 8, name: 'Multiple matching', skill: 'reading', questions: 10, points: 1, minutes: 14 },
  lis1: { paper: 'listening', number: 1, name: 'Multiple choice', skill: 'listening', questions: 6, points: 1, minutes: 9 },
  lis2: { paper: 'listening', number: 2, name: 'Sentence completion', skill: 'listening', questions: 8, points: 1, minutes: 9 },
  lis3: { paper: 'listening', number: 3, name: 'Multiple choice', skill: 'listening', questions: 6, points: 1, minutes: 11 },
  lis4: { paper: 'listening', number: 4, name: 'Multiple matching', skill: 'listening', questions: 10, points: 1, minutes: 9 },
}

export const PART_IDS = Object.keys(PARTS) as PartId[]
export const partMax = (p: PartId) => PARTS[p].questions * PARTS[p].points

export type Answers = Record<string, string>
export type Mark = { n: number; points: number; max: number }

export type AnyQuestion = { n: number; why: string; grammar?: string }
export function questionsOf(ex: Exercise): AnyQuestion[] {
  return ex.part === 'lis1' ? ex.extracts.flatMap((e) => e.questions) : ex.questions
}

/** Puntúa un ejercicio de examen completo. */
export function scoreExercise(ex: Exercise, answers: Answers): Mark[] {
  const max = PARTS[ex.part].points
  if (ex.part === 'rue4') return ex.questions.map((q) => ({ n: q.n, max, points: scoreKeyword(q, answers[q.n] ?? '').points }))
  return questionsOf(ex).map((q) => {
    const given = answers[q.n] ?? ''
    const ok = 'answers' in q ? matches(given, q.answers as string[]) : given === (q as { answer?: string }).answer
    return { n: q.n, max, points: ok ? max : 0 }
  })
}

export function scoreGrammar(items: GrammarExercise[], answers: Answers): Mark[] {
  return items.map((q) => {
    const given = answers[q.n] ?? ''
    const ok = q.type === 'choice' ? given === q.answer : matches(given, q.answers)
    return { n: q.n, max: 1, points: ok ? 1 : 0 }
  })
}

export const total = (marks: Mark[]) => marks.reduce((a, m) => ({ score: a.score + m.points, max: a.max + m.max }), { score: 0, max: 0 })

// ------------------------------------------------- Escala de Cambridge

/** Puntos brutos de cada destreza en 142, 160, 180, 200 y 210 (máximo). */
const SCALE: Record<Skill, { max: number; raw: number[] }> = {
  reading: { max: 50, raw: [17, 23, 32, 43, 50] },
  uoe: { max: 28, raw: [8, 11, 16, 23, 28] },
  writing: { max: 40, raw: [10, 16, 24, 34, 40] },
  listening: { max: 30, raw: [11, 13, 18, 26, 30] },
  speaking: { max: 75, raw: [17, 30, 45, 66, 75] },
}
const SCORES = [142, 160, 180, 200, 210]

/** Estimación orientativa. `null` si queda por debajo del mínimo que informa Cambridge (142). */
export function cambridge(skill: Skill, fraction: number): number | null {
  const { max, raw } = SCALE[skill]
  const points = Math.min(1, Math.max(0, fraction)) * max
  if (points < raw[0]) return null
  for (let i = 1; i < raw.length; i++) {
    if (points <= raw[i]) return Math.round(SCORES[i - 1] + ((points - raw[i - 1]) / (raw[i] - raw[i - 1])) * (SCORES[i] - SCORES[i - 1]))
  }
  return 210
}

export const cefr = (score: number | null) => (score === null ? 'por debajo de B2' : score >= 200 ? 'C2' : score >= 180 ? 'C1' : score >= 160 ? 'B2' : 'B1')
