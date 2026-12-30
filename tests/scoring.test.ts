import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import type { Exercise, Grammar } from '../src/content/schema.ts'
import { cambridge, countRunning, countWords, fullAnswers, matches, partMax, PARTS, questionsOf, scoreExercise, scoreGrammar, scoreKeyword, total } from '../src/lib/scoring.ts'
import { describe as describeQ, describeGrammar, toCopy } from '../src/exam/describe.ts'
import { examSteps } from '../src/exam/info.ts'

const read = <T,>(dir: string) => readdirSync(`content/${dir}`).map((f) => JSON.parse(readFileSync(`content/${dir}/${f}`, 'utf8')) as T)
const exercises = read<Exercise>('exercises'), grammar = read<Grammar>('grammar')

describe('respuestas escritas', () => {
  it('ignora mayúsculas, espacios, comillas tipográficas y puntuación final', () => {
    expect(matches('  Although ', ['although'])).toBe(true)
    expect(matches('isn’t', ["isn't"])).toBe(true)
    expect(matches('furniture   design.', ['furniture design'])).toBe(true)
  })
  it('acepta contracciones y formas completas', () => {
    expect(matches("hadn't been", ['had not been'])).toBe(true)
    expect(matches("I'd have gone", ['I would have gone'])).toBe(true)
    expect(matches("it's been", ['it has been'])).toBe(true)
    expect(matches("can't", ['cannot'])).toBe(true)
  })
  it('acepta grafía británica y americana, pero no otras palabras', () => {
    for (const [a, b] of [['colour', 'color'], ['organisation', 'organization'], ['travelled', 'traveled'], ['centre', 'center'], ['defence', 'defense'], ['analyse', 'analyze'], ['fulfil', 'fulfill'], ['programme', 'program']]) {
      expect(matches(a, [b]), a).toBe(true)
      expect(matches(b, [a]), b).toBe(true)
    }
    for (const [a, b] of [['promise', 'premise'], ['wise', 'size'], ['effect', 'affect'], ['raise', 'rise'], ['advice', 'advise']]) expect(matches(a, [b]), a).toBe(false)
  })
  it('no da por buena una respuesta vacía ni un posesivo como contracción', () => {
    expect(matches('   ', ['although'])).toBe(false)
    expect(matches("Mary's", ['Mary is'])).toBe(false)
  })
})

describe('parte 4', () => {
  const q = { key: 'UNTIL', sets: [{ first: ['was not until'], second: ['I spoke', 'I had spoken'] }] }
  it('cuenta las palabras como el examen', () => {
    expect(countWords("wasn't until I spoke")).toBe(5)
    expect(countWords("can't have been")).toBe(3)
    expect(countWords("I'd have gone")).toBe(4)
    expect(countWords('')).toBe(0)
  })
  it('puntúa cada mitad por separado', () => {
    expect(scoreKeyword(q, "wasn't until I spoke").points).toBe(2)
    expect(scoreKeyword(q, 'was not until I had spoken').points).toBe(2)
    expect(scoreKeyword(q, 'was not until did I talk')).toMatchObject({ points: 1, first: true, second: false })
    expect(scoreKeyword(q, 'was not until speaking')).toMatchObject({ points: 1, first: true, second: false })
    expect(scoreKeyword(q, 'only until I spoke')).toMatchObject({ points: 1, first: false, second: true })
  })
  it('no puntúa sin la palabra dada ni fuera del límite', () => {
    expect(scoreKeyword(q, 'was only when I spoke')).toMatchObject({ points: 0, problem: 'key' })
    expect(scoreKeyword(q, 'really was not until after I spoke')).toMatchObject({ points: 0, problem: 'length' })
    expect(scoreKeyword(q, '').points).toBe(0)
  })
  it('no mezcla mitades de soluciones incompatibles', () => {
    const two = { key: 'have', sets: [{ first: ['must have'], second: ['been lost'] }, { first: ['may have'], second: ['gone missing'] }] }
    expect(fullAnswers(two)).toEqual(['must have been lost', 'may have gone missing'])
    expect(scoreKeyword(two, 'must have gone missing').points).toBe(1)
  })
})

describe('ejercicios', () => {
  it('la clave obtiene el máximo y en blanco se obtiene cero', () => {
    for (const ex of exercises) {
      const key = Object.fromEntries(questionsOf(ex).map((q) => { const d = describeQ(ex, q.n); return [q.n, d.answer ?? d.accepted![0]] }))
      expect(total(scoreExercise(ex, key)), ex.id).toEqual({ score: partMax(ex.part), max: partMax(ex.part) })
      expect(total(scoreExercise(ex, {})).score, ex.id).toBe(0)
    }
    for (const g of grammar) {
      const key = Object.fromEntries(g.exercises.map((q) => { const d = describeGrammar(g, q); return [q.n, d.answer ?? d.accepted![0]] }))
      expect(total(scoreGrammar(g.exercises, key)).score, g.id).toBe(g.exercises.length)
    }
  })
  it('los puntos suman lo que marca el examen', () => {
    const sum = (paper: string, skill?: string) => Object.entries(PARTS).filter(([, p]) => p.paper === paper && (!skill || p.skill === skill)).reduce((s, [id]) => s + partMax(id as never), 0)
    expect([sum('rue', 'reading'), sum('rue', 'uoe'), sum('listening')]).toEqual([50, 28, 30])
  })
  it('el texto para Claude lleva enunciado, contexto, respuesta y explicación', () => {
    for (const ex of exercises) for (const q of questionsOf(ex)) {
      const c = toCopy(describeQ(ex, q.n), { [q.n]: 'A' }, ex)
      expect(c.question && c.correct && c.why && c.task, `${ex.id} ${q.n}`).toBeTruthy()
      if (ex.part !== 'rue4') expect(c.context, `${ex.id} ${q.n}`).toBeTruthy()
      expect(c.context ?? '').not.toMatch(/\{\{|undefined/)
    }
  })
})

describe('escala de Cambridge', () => {
  it('coincide con la tabla en los valores de referencia', () => {
    const table = { reading: [50, 17, 23, 32, 43], uoe: [28, 8, 11, 16, 23], writing: [40, 10, 16, 24, 34], listening: [30, 11, 13, 18, 26], speaking: [75, 17, 30, 45, 66] } as const
    for (const [skill, [max, ...raw]] of Object.entries(table)) raw.forEach((r, i) => expect(cambridge(skill as never, r / max), `${skill} ${r}`).toBe([142, 160, 180, 200][i]))
  })
  it('interpola, topa en 210 y no estima por debajo de 142', () => {
    expect(cambridge('reading', 27.5 / 50)).toBe(170)
    expect(cambridge('reading', 1)).toBe(210)
    expect(cambridge('reading', 0.1)).toBeNull()
  })
})

it('recuento de palabras del Writing', () => expect(countRunning("It's a well-known fact – isn't it? 50 people.")).toBe(8))

describe('modo examen de Listening', () => {
  it('cada audio se oye dos veces, con lectura previa', () => {
    const s = examSteps('lis1', ['a', 'b', 'c'])
    expect(s.filter((x) => x.type === 'play').map((x) => x.type === 'play' && x.audio)).toEqual(['a', 'a', 'b', 'b', 'c', 'c'])
    expect(s[0]).toMatchObject({ type: 'wait', seconds: 15 })
    expect(examSteps('lis3', ['x'])[0]).toMatchObject({ seconds: 70 })
  })
})
