import type { PartId } from '../content/schema.ts'
import type { Skill } from '../lib/scoring.ts'

/** Instrucciones al estilo del examen, redactadas para la app, y qué mide cada parte. */
export const HELP: Record<PartId, { rubric: string; tests: string }> = {
  rue1: { rubric: 'Read the text and decide which answer (A, B, C or D) best fits each gap.', tests: 'Matices de significado, collocations, phrasal verbs y expresiones fijas.' },
  rue2: { rubric: 'Read the text and think of the word which best fits each gap. Use only ONE word in each gap.', tests: 'Gramática: conectores, auxiliares, relativos, preposiciones y expresiones fijas.' },
  rue3: { rubric: 'Read the text. Use the word given in capitals to form a word that fits in the gap.', tests: 'Prefijos, sufijos, cambios internos y si la palabra pide sentido negativo o plural.' },
  rue4: { rubric: 'Complete the second sentence so that it has a similar meaning to the first, using the word given. Do not change the word given. You must use between THREE and SIX words, including the word given.', tests: 'Decir lo mismo con otra estructura. Cada mitad correcta vale un punto.' },
  rue5: { rubric: 'Read the text. For each question, choose the answer (A, B, C or D) which you think fits best according to the text.', tests: 'Detalle, inferencia, actitud del autor y finalidad.' },
  rue6: { rubric: 'Read the four extracts. For each question, choose from the extracts A–D. The extracts may be chosen more than once.', tests: 'Comparar opiniones entre cuatro textos.' },
  rue7: { rubric: 'Choose from the paragraphs A–G the one which fits each gap. There is one extra paragraph which you do not need to use.', tests: 'Cohesión: a qué se refiere cada pronombre, tiempo verbal y conector.' },
  rue8: { rubric: 'For each question, choose from the sections. The sections may be chosen more than once.', tests: 'Localizar una idea expresada con otras palabras.' },
  lis1: { rubric: 'You will hear three different extracts. For each question, choose the answer (A, B or C) which fits best according to what you hear.', tests: 'Actitud, opinión, acuerdo y propósito en conversaciones breves.' },
  lis2: { rubric: 'Complete the sentences with a word or short phrase.', tests: 'Captar el dato concreto y no el que suena parecido.' },
  lis3: { rubric: 'For each question, choose the answer (A, B, C or D) which fits best according to what you hear.', tests: 'Opiniones y actitudes en una entrevista.' },
  lis4: { rubric: 'You will hear five short extracts. Complete both tasks while you listen.', tests: 'Idea principal, motivo y actitud. Las dos tareas se hacen a la vez.' },
}

export const SKILL_NAMES: Record<Skill, string> = { reading: 'Reading', uoe: 'Use of English', listening: 'Listening', writing: 'Writing', speaking: 'Speaking' }
export const LETTERS = 'ABCDEFGH'

/** Pasos del modo examen de Listening, con los tiempos de la prueba real. */
export type Step = { type: 'wait'; seconds: number; label: string } | { type: 'play'; audio: string; label: string; extract: number; /** cuántos extractos tiene la parte */ of: number }
export function examSteps(part: PartId, audios: string[]): Step[] {
  const read = { lis1: 15, lis2: 45, lis3: 70, lis4: 45 }[part as 'lis1']
  const between = part === 'lis1' ? 5 : 10
  const steps: Step[] = audios.flatMap((audio, i): Step[] => [
    { type: 'wait', seconds: read, label: part === 'lis1' ? `Lee las preguntas del extracto ${i + 1}` : 'Lee las preguntas' },
    { type: 'play', audio, label: 'Primera escucha', extract: i, of: audios.length },
    { type: 'wait', seconds: between, label: 'Pausa antes de la segunda escucha' },
    { type: 'play', audio, label: 'Segunda escucha', extract: i, of: audios.length },
  ])
  return [...steps, { type: 'wait', seconds: part === 'lis2' ? 60 : 30, label: 'Repasa tus respuestas' }]
}
