// Descripción en texto de cualquier pregunta: sirve para el repaso, para «Preguntar a Claude» y para las dudosas.
import type { Exercise, Grammar, GrammarExercise, Turn } from '../content/schema.ts'
import { fullAnswers, PARTS, questionsOf, type Answers } from '../lib/scoring.ts'
import type { QuestionCopy } from '../lib/claude.ts'
import { HELP, LETTERS } from './info.ts'

export type Described = {
  n: number
  task: string
  /** Fragmento necesario para entender la pregunta. */
  context?: string
  /** El contexto revela la respuesta: en el repaso solo se enseña después. */
  spoiler?: boolean
  question: string
  options?: string[]
  answer?: string
  accepted?: string[]
  correct: string
  /** Forma corta de la respuesta, para no repetir un párrafo entero. */
  brief?: string
  why: string
  others: { letter?: string; text: string }[]
  evidence: string[]
  grammar?: string
}

const BLANK = '______'
export const notes = (o: Record<string, string> | string | undefined): Described['others'] =>
  !o ? [] : typeof o === 'string' ? [{ text: o }] : Object.entries(o).sort().map(([letter, text]) => ({ letter, text }))

/** El párrafo de un hueco, con los demás ya resueltos. */
function clozeContext(text: string[], n: number, fill: (n: number) => string): string {
  const p = text.find((t) => t.includes(`{{${n}}}`)) ?? ''
  return p.replace(/\{\{(\d+)\}\}/g, (_, d) => (+d === n ? BLANK : fill(+d)))
}
const spoken = (script: Turn[], speakers: Record<string, { name: string }>, evidence: string[]) =>
  script.filter((t) => evidence.some((e) => t.t.includes(e))).map((t) => `${speakers[t.s].name}: ${t.t}`).join('\n')

export function describe(ex: Exercise, n: number): Described {
  const any = questionsOf(ex).find((q) => q.n === n) as ReturnType<typeof questionsOf>[number] & { others?: Record<string, string> | string; evidence?: string[] }
  if (!any) throw new Error(`No existe la pregunta ${n}`)
  const base = { n, task: `C1 Advanced, ${PARTS[ex.part].paper === 'rue' ? 'Reading and Use of English' : 'Listening'}, parte ${PARTS[ex.part].number} (${PARTS[ex.part].name}). ${HELP[ex.part].rubric}`, why: any.why, others: notes(any.others), evidence: any.evidence ?? [], grammar: any.grammar }
  const pick = (options: string[], answer: string) => ({ options, answer, correct: `${answer}. ${options[LETTERS.indexOf(answer)]}` })
  switch (ex.part) {
    case 'rue1': {
      const q = ex.questions[n - 1]
      const word = (o: { options: string[]; answer: string }) => o.options[LETTERS.indexOf(o.answer)]
      return { ...base, context: clozeContext(ex.text, n, (d) => word(d ? ex.questions[d - 1] : ex.example)), question: `Hueco ${n}`, ...pick(q.options, q.answer) }
    }
    case 'rue2': {
      const q = ex.questions[n - 1]
      return { ...base, context: clozeContext(ex.text, n, (d) => (d ? ex.questions[d - 1].answers[0] : ex.example)), question: `Hueco ${n}`, accepted: q.answers, correct: q.answers.join(' / ') }
    }
    case 'rue3': {
      const q = ex.questions[n - 1]
      return { ...base, context: clozeContext(ex.text, n, (d) => (d ? ex.questions[d - 1].answers[0] : ex.example.answer)), question: `Hueco ${n}: ${q.stem.toUpperCase()}`, accepted: q.answers, correct: q.answers.join(' / ') }
    }
    case 'rue4': {
      const q = ex.questions[n - 1], full = fullAnswers(q)
      return { ...base, question: `${q.lead}\n${q.key.toUpperCase()}\n${q.before} ${BLANK} ${q.after}`, accepted: full, correct: full[0] }
    }
    case 'rue5': {
      const q = ex.questions[n - 1]
      return { ...base, context: ex.text.filter((p) => q.evidence.some((e) => p.includes(e))).join('\n\n'), question: q.stem, ...pick(q.options, q.answer) }
    }
    case 'rue6': case 'rue8': {
      const q = ex.questions[n - 1], s = ex.sections.find((x) => x.id === q.answer)!
      const cited = ex.sections.filter((x) => x.id === q.answer || q.evidence.some((e) => x.body.includes(e)))
      return {
        ...base, spoiler: true, context: cited.map((x) => `${x.id}${x.title ? ` (${x.title})` : ''}: ${x.body}`).join('\n\n'),
        question: ex.part === 'rue8' ? `${ex.lead} ${q.stem}` : q.stem,
        options: ex.sections.map((x) => x.title ?? `Texto ${x.id}`), answer: q.answer, correct: `${q.answer}${s.title ? `. ${s.title}` : ''}`,
      }
    }
    case 'rue7': {
      const q = ex.questions[n - 1], i = ex.text.indexOf(n)
      const near = (step: number) => { for (let j = i + step; j >= 0 && j < ex.text.length; j += step) if (typeof ex.text[j] === 'string') return ex.text[j] as string; return '' }
      return { ...base, context: [near(-1), `[ ${BLANK} ]`, near(1)].filter(Boolean).join('\n\n'), question: '¿Qué párrafo va en el hueco?', ...pick(ex.options.map((o) => o.body), q.answer), brief: `párrafo ${q.answer}` }
    }
    case 'lis1': {
      const e = ex.extracts.find((x) => x.questions.some((y) => y.n === n))!, q = e.questions.find((y) => y.n === n)!
      return { ...base, spoiler: true, context: spoken(e.script, e.speakers, q.evidence), question: `${e.context}\n${q.stem}`, ...pick(q.options, q.answer) }
    }
    case 'lis2': {
      const q = ex.questions[n - 1]
      return { ...base, spoiler: true, context: spoken(ex.script, ex.speakers, q.evidence), question: `${q.before} ${BLANK} ${q.after}`.trim(), accepted: q.answers, correct: q.answers.join(' / ') }
    }
    case 'lis3': {
      const q = ex.questions[n - 1]
      return { ...base, spoiler: true, context: spoken(ex.script, ex.speakers, q.evidence), question: q.stem, ...pick(q.options, q.answer) }
    }
    case 'lis4': {
      const q = ex.questions[n - 1], t = ex.tasks[n > 5 ? 1 : 0]
      return { ...base, spoiler: true, context: spoken(ex.script, ex.speakers, q.evidence), question: `Speaker ${((n - 1) % 5) + 1}. ${t.title}`, ...pick(t.options, q.answer) }
    }
  }
}

export function describeGrammar(g: Pick<Grammar, 'id' | 'title'>, q: GrammarExercise): Described {
  const base = { n: q.n, task: `Ejercicio de gramática: ${g.title}`, why: q.why, others: notes(q.others), evidence: [], grammar: g.id }
  if (q.type === 'choice') return { ...base, question: q.prompt.replace('___', BLANK), options: q.options, answer: q.answer, correct: `${q.answer}. ${q.options[LETTERS.indexOf(q.answer)]}` }
  const question = q.type === 'gap' ? q.prompt.replace('___', BLANK) + (q.hint ? ` (${q.hint})` : '')
    : q.type === 'fix' ? `Corrige la frase: ${q.prompt}`
    : [q.lead, q.key?.toUpperCase(), `${q.before} ${BLANK} ${q.after}`].filter(Boolean).join('\n')
  return { ...base, question, accepted: q.answers, correct: q.answers[0] }
}

/** Mi respuesta, legible. */
export function givenText(d: Described, answers: Answers): string {
  const a = answers[d.n] ?? ''
  return a && d.options ? `${a}. ${d.options[LETTERS.indexOf(a)] ?? ''}` : a
}

/** Material para «Preguntar a Claude». */
export function toCopy(d: Described, answers: Answers, ex?: Exercise): QuestionCopy {
  let context = d.context
  const mine = answers[d.n]
  // Si elegí otra sección, hace falta también para entender el error.
  if (ex && (ex.part === 'rue6' || ex.part === 'rue8') && mine && mine !== d.answer) {
    const s = ex.sections.find((x) => x.id === mine)
    if (s && !context?.includes(s.body)) context += `\n\n${s.id}${s.title ? ` (${s.title})` : ''}: ${s.body}`
  }
  return {
    task: d.task, context, question: d.question, options: d.options?.map((o, i) => `${LETTERS[i]}. ${o}`), mine: givenText(d, answers), correct: d.correct,
    why: [d.why, ...d.others.map((o) => (o.letter ? `${o.letter}: ${o.text}` : o.text))].join('\n'),
  }
}

/** Unas palabras a cada lado del hueco, para reconocerlo en la corrección. */
export function snippet(d: Described): string {
  const [a, b] = (d.context ?? '').split(BLANK)
  return b === undefined ? '' : `…${a.split(' ').slice(-6).join(' ')}${BLANK}${b.split(' ').slice(0, 5).join(' ').replace(/[\s,.;:…]+$/, '')}…`
}
