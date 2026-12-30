// Textos que se copian para pegarlos en Claude. La app no se conecta a ninguna API.
import type { Writing } from '../content/schema.ts'
import type { WritingMarks } from './types.ts'

export const CLAUDE_URL = 'https://claude.ai/new'

export type QuestionCopy = { task: string; context?: string; question: string; options?: string[]; mine: string; correct: string; why: string }

export function askPrompt(q: QuestionCopy): string {
  return [
    'Estoy preparando el C1 Advanced de Cambridge y tengo una duda con esta pregunta.',
    `Tipo de ejercicio: ${q.task}`,
    q.context && `Fragmento:\n${q.context}`,
    `Enunciado:\n${q.question}`,
    q.options?.length && `Opciones:\n${q.options.join('\n')}`,
    `Mi respuesta: ${q.mine || '(en blanco)'}`,
    `Respuesta correcta: ${q.correct}`,
    `Explicación que da la aplicación:\n${q.why}`,
    'Explícame en español por qué la respuesta correcta lo es y por qué no vale la mía. Ponme tres o cuatro ejemplos nuevos en inglés que me ayuden a no volver a fallar y, al final, una pregunta parecida para comprobar que lo he entendido.',
  ].filter(Boolean).join('\n\n')
}

export function taskText(w: Writing): string {
  return [...w.task, w.notes && [w.notes.title, ...w.notes.points.map((p) => `• ${p}`), 'Some opinions expressed in the discussion:', ...w.notes.opinions].join('\n'), w.instruction].filter(Boolean).join('\n\n')
}

export function writingPrompt(w: Writing, text: string, words: number): string {
  return `Actúa como examinador de Writing del C1 Advanced de Cambridge. Corrige mi texto con el nivel de exigencia del examen real, sin inflar las notas.

TAREA
${taskText(w)}

MI TEXTO (${words} palabras)
${text.trim()}

QUÉ NECESITO, EN ESTE ORDEN
1. Una nota de 0 a 5 en cada criterio de Cambridge (Content, Communicative Achievement, Organisation, Language), con una justificación breve en español.
2. Mis errores uno a uno: la frase original, la corrección y la explicación en español.
3. Una versión mejorada que conserve mis ideas y mi estilo, de 220 a 260 palabras.
4. Las tres prioridades en las que debo fijarme la próxima vez.
5. Como última línea de tu respuesta, sin negrita ni nada detrás, las notas con este formato exacto:
NOTAS: C=4; CA=3; O=4; L=3`
}

/** Lee la última línea «NOTAS: C=…; CA=…; O=…; L=…» de la respuesta. */
export function parseMarks(reply: string): WritingMarks | null {
  const n = '([0-5](?:[.,]\\d)?)(?:\\s*/\\s*5)?'
  const re = new RegExp(`NOTAS\\s*:\\s*C\\s*=\\s*${n}\\s*[;,]\\s*CA\\s*=\\s*${n}\\s*[;,]\\s*O\\s*=\\s*${n}\\s*[;,]\\s*L\\s*=\\s*${n}`, 'gi')
  const all = [...reply.replace(/[*_`]/g, '').matchAll(re)]
  const m = all.at(-1)
  if (!m) return null
  const [C, CA, O, L] = m.slice(1, 5).map((x) => parseFloat(x.replace(',', '.')))
  return [C, CA, O, L].every((x) => x <= 5) ? { C, CA, O, L } : null
}

/** Copia y abre Claude. Devuelve false si el navegador no ha dejado copiar. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const t = document.createElement('textarea')
    t.value = text
    t.style.cssText = 'position:fixed;opacity:0'
    document.body.append(t)
    t.select()
    const ok = document.execCommand('copy')
    t.remove()
    return ok
  }
}
