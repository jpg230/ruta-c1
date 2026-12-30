// Acceso al contenido. Cada archivo es un trozo aparte que se carga al abrirlo.
import { use } from 'react'
import raw from '../generated/index.json'
import type { Exercise, Grammar, Level, LevelTest, PartId, Phrasal, Speaking, Term, Family, Confusable, Verb, Writing } from '../content/schema.ts'

export type ExerciseInfo = { id: string; part: PartId; title: string; level: Level; topic: string; mock?: boolean; words?: number }
export type TopicInfo = { id: string; title: string; summary: string; keywords: string[]; exercises: number }
export type TermList = 'collocations' | 'connectors' | 'vocabulary'
export type AudioInfo = { seconds: number; hash: string; turns: number[] }
type Index = {
  exercises: ExerciseInfo[]
  grammar: TopicInfo[]
  writing: { id: string; part: 1 | 2; type: Writing['type']; title: string; model: boolean }[]
  speaking: { id: string; title: string }[]
  counts: Record<'verbs' | 'phrasals' | 'families' | 'confusables' | TermList, number>
  phrasalTopics: string[]
  /** Si la prueba de nivel está completa, con sus audios. */
  levelTest: boolean
  audio: Record<string, AudioInfo>
}
export const index = raw as unknown as Index
export const practice = index.exercises.filter((e) => !e.mock)
export type MockInfo = { id: string; paper: 'rue' | 'lis'; number: number; title: string; minutes: number; exercises: string[] }
/** Simulacros completos: solo se ofrecen los que tienen todas sus partes. */
export const mocks: MockInfo[] = (['rue', 'lis'] as const).flatMap((paper) => [1, 2, 3].map((number) => ({
  id: `${paper}-m${number}`, paper, number, title: paper === 'rue' ? 'Reading and Use of English' : 'Listening', minutes: paper === 'rue' ? 90 : 40,
  exercises: Array.from({ length: paper === 'rue' ? 8 : 4 }, (_, i) => `${paper}${i + 1}-m${number}`),
}))).filter((m) => m.exercises.every((id) => index.exercises.some((e) => e.id === id)))
export const exerciseInfo = new Map(index.exercises.map((e) => [e.id, e]))
export const topicInfo = new Map(index.grammar.map((g) => [g.id, g]))

type Loader = () => Promise<unknown>
const files = {
  ...import.meta.glob('/content/exercises/*.json', { import: 'default' }),
  ...import.meta.glob('/content/grammar/*.json', { import: 'default' }),
  ...import.meta.glob('/content/writing/*.json', { import: 'default' }),
  ...import.meta.glob('/content/speaking/*.json', { import: 'default' }),
  ...import.meta.glob('/content/lists/*.json', { import: 'default' }),
  ...import.meta.glob('/content/level-test.json', { import: 'default' }),
} as Record<string, Loader>

const cache = new Map<string, Promise<unknown>>()
function load<T>(path: string): Promise<T> {
  let p = cache.get(path)
  if (!p) {
    p = files[path] ? files[path]() : Promise.reject(new Error('No encuentro este contenido.'))
    p.catch(() => cache.delete(path))
    cache.set(path, p)
  }
  return p as Promise<T>
}
export const loadExercise = (id: string) => load<Exercise>(`/content/exercises/${id}.json`)
export const loadGrammar = (id: string) => load<Grammar>(`/content/grammar/${id}.json`)
export const loadWriting = (id: string) => load<Writing>(`/content/writing/${id}.json`)
export const loadSpeaking = (id: string) => load<Speaking>(`/content/speaking/${id}.json`)
export const loadLevelTest = () => load<LevelTest>('/content/level-test.json')
export const loadVerbs = () => load<Verb[]>('/content/lists/irregular-verbs.json')
export const loadPhrasals = () => load<Phrasal[]>('/content/lists/phrasal-verbs.json')
export const loadTerms = (list: TermList) => load<Term[]>(`/content/lists/${list}.json`)
export const loadFamilies = () => load<Family[]>('/content/lists/word-families.json')
export const loadConfusables = () => load<Confusable[]>('/content/lists/confusables.json')

/** Listas con el mismo formato: prefijo de sus tarjetas de repaso, título y nombre del filtro. */
export const TERM_LISTS: Record<TermList, { card: string; title: string; about: string; filter: string }> = {
  collocations: { card: 'co', title: 'Collocations y expresiones fijas', about: 'palabras que van juntas, por tipos', filter: 'Tipo' },
  vocabulary: { card: 'vo', title: 'Vocabulario por temas', about: 'palabras y expresiones de los temas del examen', filter: 'Tema' },
  connectors: { card: 'cn', title: 'Conectores y expresiones', about: 'para Writing y Speaking, por función', filter: 'Función' },
}
export const familyForms = (f: Family) => [f.noun, f.verb, f.adj, f.adv].flatMap((x) => x ?? [])

export const useExercise = (id: string) => use(loadExercise(id))
const groups = new Map<string, Promise<Exercise[]>>()
export function useExercises(ids: string[]): Exercise[] {
  const key = ids.join()
  let p = groups.get(key)
  if (!p) { p = Promise.all(ids.map(loadExercise)); p.catch(() => groups.delete(key)); groups.set(key, p) }
  return use(p)
}
export const useLevelTest = () => use(loadLevelTest())
export const useGrammar = (id: string) => use(loadGrammar(id))
export const useWriting = (id: string) => use(loadWriting(id))
export const useSpeaking = (id: string) => use(loadSpeaking(id))
export const useVerbs = () => use(loadVerbs())
export const usePhrasals = () => use(loadPhrasals())
export const useTerms = (list: TermList) => use(loadTerms(list))
export const useFamilies = () => use(loadFamilies())
export const useConfusables = () => use(loadConfusables())
