// Lectura de la prueba de nivel: qué temas mirar primero y por dónde entrar en cada destreza. Función pura.
import type { LevelTest } from '../content/schema.ts'
import type { Mark } from './scoring.ts'

type Entry = { title: string; why: string; to: string }
export type LevelAdvice = { summary: string; topics: string[]; reading: Entry; listening: Entry; blocks: { name: string; right: number; of: number }[] }

export function levelAdvice(t: LevelTest, marks: Mark[]): LevelAdvice {
  const ok = new Set(marks.filter((m) => m.points > 0).map((m) => m.n))
  const count = (qs: { n: number }[]) => ({ right: qs.filter((q) => ok.has(q.n)).length, of: qs.length })
  const base = count(t.language.filter((q) => q.band === 'B2')), high = count(t.language.filter((q) => q.band === 'C1'))
  const reading = count(t.reading.questions), listening = count(t.listening.flatMap((x) => x.questions))
  // Primero lo que falla de B2: sin eso, lo de C1 no se sostiene.
  const failed = (band: string) => t.language.filter((q) => q.band === band && !ok.has(q.n)).map((q) => q.topic)
  const topics = [...new Set([...failed('B2'), ...failed('C1')])]
  const solid = base.right / base.of >= 0.8, strong = solid && high.right / high.of >= 0.7
  const summary = !solid
    ? 'Tienes huecos en estructuras de B2. Ciérralos antes de meterte con lo más propio del C1: es lo que más te va a cundir ahora.'
    : strong
      ? 'Tu base es buena y ya manejas bastante de C1. Puedes ir directamente a los ejercicios de examen y volver a la gramática cuando falles algo.'
      : 'La base de B2 la tienes. Te falta lo que distingue el C1: estructuras de énfasis, matices y combinaciones de palabras. Alterna gramática y ejercicios de examen.'
  return {
    summary, topics,
    reading: reading.right >= 3
      ? { title: 'Reading, parte 5', why: 'Lees con soltura: ve a los textos largos.', to: '/examen/reading?parte=5' }
      : { title: 'Reading, parte 8', why: 'Localizar ideas es la mejor entrada. Hazlo a tu ritmo, sin reloj.', to: '/examen/reading?parte=8' },
    listening: listening.right >= 3
      ? { title: 'Listening, parte 3', why: 'Entiendes lo que se da a entender: prueba con una entrevista en modo examen.', to: '/examen/listening?parte=3' }
      : { title: 'Listening, parte 1', why: 'Conversaciones cortas. Escúchalas en modo práctica y abre el guion después.', to: '/examen/listening?parte=1' },
    blocks: [{ name: 'Gramática y vocabulario de B2', ...base }, { name: 'Gramática y vocabulario de C1', ...high }, { name: 'Lectura', ...reading }, { name: 'Escucha', ...listening }],
  }
}
