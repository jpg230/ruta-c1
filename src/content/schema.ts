// Esquema de todo el contenido. Lo usan el validador (scripts/content.ts) y la app.
import { z } from 'zod'

const id = z.string().regex(/^[a-z0-9-]+$/)
const text = z.string().min(1)
const level = z.enum(['examen', 'exigente'])
const letter = z.string().regex(/^[A-H]$/)
/** Por qué no valen las demás: una nota por letra o una explicación conjunta. */
const others = z.union([z.record(letter, text), text])

const base = {
  id,
  title: text,
  level,
  topic: text,
  /** Contenido reservado a simulacros: no aparece en la práctica suelta. */
  mock: z.boolean().optional(),
}

const q = {
  n: z.number().int().positive(),
  why: text,
  /** id de un tema de gramática relacionado */
  grammar: id.optional(),
}

/** Texto con huecos: {{0}} es el ejemplo y {{1}}, {{2}}… las preguntas. */
const gapped = z.array(text).min(1)

export const Rue1 = z.object({
  ...base,
  part: z.literal('rue1'),
  text: gapped,
  example: z.object({ options: z.array(text).length(4), answer: letter }),
  questions: z.array(z.object({ ...q, options: z.array(text).length(4), answer: letter, others: z.record(letter, text) })).length(8),
})

export const Rue2 = z.object({
  ...base,
  part: z.literal('rue2'),
  text: gapped,
  example: text,
  questions: z.array(z.object({ ...q, answers: z.array(text).min(1), others: text.optional() })).length(8),
})

export const Rue3 = z.object({
  ...base,
  part: z.literal('rue3'),
  text: gapped,
  example: z.object({ stem: text, answer: text }),
  questions: z.array(z.object({ ...q, stem: text, answers: z.array(text).min(1), others: text.optional() })).length(8),
})

export const KeywordSet = z.object({ first: z.array(text).min(1), second: z.array(text).min(1) })
export const Rue4 = z.object({
  ...base,
  part: z.literal('rue4'),
  questions: z
    .array(
      z.object({
        ...q,
        lead: text,
        key: text,
        before: z.string(),
        after: z.string(),
        /** Cada conjunto combina cualquier primera mitad con cualquier segunda. */
        sets: z.array(KeywordSet).min(1),
        others: text.optional(),
      }),
    )
    .length(6),
})

const mc = (options: number) =>
  z.object({
    ...q,
    stem: text,
    options: z.array(text).length(options),
    answer: letter,
    others: z.record(letter, text),
    evidence: z.array(text).min(1),
  })

export const Rue5 = z.object({
  ...base,
  part: z.literal('rue5'),
  intro: text,
  text: z.array(text).min(3),
  questions: z.array(mc(4)).length(6),
})

const section = z.object({ id: letter, title: z.string().optional(), body: text })

export const Rue6 = z.object({
  ...base,
  part: z.literal('rue6'),
  intro: text,
  sections: z.array(section).length(4),
  questions: z
    .array(z.object({ ...q, stem: text, answer: letter, others, evidence: z.array(text).min(1) }))
    .length(4),
})

export const Rue7 = z.object({
  ...base,
  part: z.literal('rue7'),
  intro: text,
  /** Párrafos en orden; un número indica el hueco. */
  text: z.array(z.union([text, z.number().int()])),
  options: z.array(section).length(7),
  questions: z.array(z.object({ ...q, answer: letter, others, evidence: z.array(text).min(1) })).length(6),
  /** Por qué el párrafo sobrante no encaja en ningún hueco. */
  spare: text,
})

export const Rue8 = z.object({
  ...base,
  part: z.literal('rue8'),
  intro: text,
  lead: text,
  sections: z.array(section).min(4).max(6),
  questions: z.array(z.object({ ...q, stem: text, answer: letter, others, evidence: z.array(text).min(1) })).length(10),
})

/** Turno de un audio. `gap` es la pausa previa en segundos. */
const turn = z.object({ s: text, t: text, /** lectura para la voz, si difiere del texto */ say: text.optional(), gap: z.number().min(0).max(3).optional(), /** ánimo con el que se dice; sin él, conversación tranquila */ mood: z.enum(['alegre', 'divertido', 'molesto', 'triste']).optional() })
const speakers = z.record(z.string(), z.object({ name: text, voice: text, speed: z.number().min(0.8).max(1.25).optional() }))
const track = { audio: id, speakers, script: z.array(turn).min(1) }

export const Lis1 = z.object({
  ...base,
  part: z.literal('lis1'),
  extracts: z.array(z.object({ ...track, context: text, questions: z.array(mc(3)).length(2) })).length(3),
})

export const Lis2 = z.object({
  ...base,
  part: z.literal('lis2'),
  ...track,
  intro: text,
  heading: text,
  questions: z
    .array(z.object({ ...q, before: z.string(), after: z.string(), answers: z.array(text).min(1), others: text, evidence: z.array(text).min(1) }))
    .length(8),
})

export const Lis3 = z.object({
  ...base,
  part: z.literal('lis3'),
  ...track,
  intro: text,
  questions: z.array(mc(4)).length(6),
})

export const Lis4 = z.object({
  ...base,
  part: z.literal('lis4'),
  ...track,
  intro: text,
  tasks: z.array(z.object({ title: text, options: z.array(text).length(8) })).length(2),
  /** 1-5: tarea 1, hablantes 1 a 5. 6-10: tarea 2. */
  questions: z.array(z.object({ ...q, answer: letter, others, evidence: z.array(text).min(1) })).length(10),
})

export const Exercise = z.discriminatedUnion('part', [Rue1, Rue2, Rue3, Rue4, Rue5, Rue6, Rue7, Rue8, Lis1, Lis2, Lis3, Lis4])

// ---------------------------------------------------------------- Gramática

const block = z.discriminatedUnion('type', [
  z.object({ type: z.literal('p'), text }),
  z.object({ type: z.literal('list'), items: z.array(text).min(1) }),
  z.object({ type: z.literal('table'), caption: text.optional(), head: z.array(z.string()).min(2), rows: z.array(z.array(z.string())).min(1) }),
  z.object({ type: z.literal('examples'), items: z.array(z.object({ en: text, es: text.optional() })).min(1) }),
  z.object({ type: z.literal('note'), text }),
])

export const GrammarExercise = z.discriminatedUnion('type', [
  z.object({ n: z.number(), type: z.literal('choice'), prompt: text, options: z.array(text).min(3).max(4), answer: letter, why: text, others: z.record(letter, text) }),
  z.object({ n: z.number(), type: z.literal('gap'), prompt: text, hint: text.optional(), answers: z.array(text).min(1), why: text, others: text.optional() }),
  z.object({ n: z.number(), type: z.literal('rewrite'), lead: text, key: text.optional(), before: z.string(), after: z.string(), answers: z.array(text).min(1), why: text, others: text.optional() }),
  z.object({ n: z.number(), type: z.literal('fix'), prompt: text, answers: z.array(text).min(1), why: text, others: text.optional() }),
])

export const Grammar = z.object({
  id,
  order: z.number(),
  title: text,
  summary: text,
  keywords: z.array(text),
  sections: z.array(z.object({ title: text, blocks: z.array(block).min(1) })).min(3),
  mistakes: z.array(z.object({ bad: text, good: text, why: text })).min(4),
  exam: z.array(text).min(1),
  exercises: z.array(GrammarExercise).min(15),
})

// ------------------------------------------------------------------- Listas

export const Verb = z.object({
  id,
  base: text,
  past: z.array(text).min(1),
  participle: z.array(text).min(1),
  /** Transcripción AFI de las tres formas (británica). */
  ipa: z.tuple([text, text, text]),
  es: text,
  pattern: text,
  example: text,
  note: text.optional(),
})

export const Phrasal = z.object({
  id,
  verb: text,
  particle: text,
  es: text,
  def: text,
  example: text,
  separable: z.enum(['si', 'no', 'intransitivo']),
  register: z.enum(['neutro', 'informal', 'formal']),
  topic: text,
  /** Contraste con otro phrasal verb o error frecuente: se ve siempre en la lista. */
  note: text.optional(),
  /** Matiz de uso (separable según el sentido): solo al abrir la entrada. */
  use: text.optional(),
})

/** Entrada de collocations, conectores y vocabulario. En `example`, la expresión va en negrita. */
export const Term = z.object({
  id,
  en: text,
  es: text,
  example: text,
  topic: text,
  register: z.enum(['informal', 'formal']).optional(),
  /** Contraste o error frecuente: se ve siempre. */
  note: text.optional(),
})

const forms = z.array(text).min(1).optional()
/** Familia de palabras. `example` usa en negrita una de las formas derivadas. */
export const Family = z.object({ id, base: text, es: text, noun: forms, verb: forms, adj: forms, adv: forms, example: text, note: text.optional() })

export const Confusable = z.object({
  id,
  kind: z.enum(['Falsos amigos', 'Palabras que se confunden']),
  items: z.array(z.object({ en: text, es: text, example: text })).min(2).max(4),
  note: text.optional(),
})

// ------------------------------------------------------- Writing y Speaking

export const Writing = z.object({
  id,
  part: z.union([z.literal(1), z.literal(2)]),
  type: z.enum(['essay', 'letter', 'proposal', 'report', 'review']),
  title: text,
  /** Enunciado, párrafo a párrafo, como en el examen. */
  task: z.array(text).min(1),
  notes: z.object({ title: text, points: z.array(text), opinions: z.array(text) }).optional(),
  instruction: text,
  plan: z.array(z.object({ title: text, text })).min(3),
  phrases: z.array(z.object({ use: text, items: z.array(text).min(2) })).min(3),
  model: z.object({ text: z.array(text).min(3), comments: z.array(z.object({ quote: text, note: text })).min(4) }).optional(),
})

const photo = z.object({ file: text, alt: text, author: text, license: text, source: z.url() })
export const Speaking = z.object({
  id,
  title: text,
  part1: z.object({ questions: z.array(text).min(4), model: z.object({ q: text, a: text }) }),
  part2: z
    .array(z.object({ instruction: text, prompts: z.array(text).length(2), photos: z.array(photo).length(3), followUp: text, model: text, followUpModel: text }))
    .length(2),
  part3: z.object({ instruction: text, question: text, prompts: z.array(text).length(5), decision: text, model: z.array(z.object({ who: z.enum(['A', 'B']), t: text })).min(4) }),
  part4: z.object({ questions: z.array(text).min(5), model: z.object({ q: text, a: text }) }),
  phrases: z.array(z.object({ use: text, items: z.array(text).min(2) })).min(3),
})

// ----------------------------------------------------------- Prueba de nivel

const quick = { n: z.number().int().positive(), band: z.enum(['B2', 'C1']), options: z.array(text).min(3).max(4), answer: letter, why: text }
export const LevelTest = z.object({
  /** `topic`: tema de gramática, o una de las listas (phrasal, collocations, confusiones). */
  language: z.array(z.object({ ...quick, topic: id, prompt: text })).min(20),
  reading: z.object({ title: text, text: z.array(text).min(2), questions: z.array(z.object({ ...quick, stem: text })).length(4) }),
  listening: z.array(z.object({ ...track, context: text, questions: z.array(z.object({ ...quick, stem: text })).length(2) })).length(2),
})

export type LevelTest = z.infer<typeof LevelTest>
export type Exercise = z.infer<typeof Exercise>
export type ExerciseOf<P extends Exercise['part']> = Extract<Exercise, { part: P }>
export type PartId = Exercise['part']
export type Level = z.infer<typeof level>
export type Grammar = z.infer<typeof Grammar>
export type GrammarExercise = z.infer<typeof GrammarExercise>
export type Block = z.infer<typeof block>
export type Verb = z.infer<typeof Verb>
export type Phrasal = z.infer<typeof Phrasal>
export type Term = z.infer<typeof Term>
export type Family = z.infer<typeof Family>
export type Confusable = z.infer<typeof Confusable>
export type Writing = z.infer<typeof Writing>
export type Speaking = z.infer<typeof Speaking>
export type Turn = z.infer<typeof turn>
export type Speakers = z.infer<typeof speakers>
