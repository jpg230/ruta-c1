// Acceso al contenido. Cada archivo es un trozo aparte que se carga al abrirlo.
import { use } from 'react'
import raw from '../generated/index.json'
import type { Exercise, Grammar, Level, PartId, Phrasal, Speaking, Verb, Writing } from '../content/schema.ts'

export type ExerciseInfo = { id: string; part: PartId; title: string; level: Level; topic: string; mock?: boolean; words?: number }
export type TopicInfo = { id: string; title: string; summary: string; keywords: string[]; exercises: number }
export type AudioInfo = { seconds: number; hash: string; turns: number[] }
type Index = {
  exercises: ExerciseInfo[]
  grammar: TopicInfo[]
  writing: { id: string; part: 1 | 2; type: Writing['type']; title: string; model: boolean }[]
  speaking: { id: string; title: string }[]
  counts: { verbs: number; phrasals: number }
  phrasalTopics: string[]
  audio: Record<string, AudioInfo>
}
export const index = raw as unknown as Index
export const practice = index.exercises.filter((e) => !e.mock)
export const exerciseInfo = new Map(index.exercises.map((e) => [e.id, e]))
export const topicInfo = new Map(index.grammar.map((g) => [g.id, g]))

type Loader = () => Promise<unknown>
const files = {
  ...import.meta.glob('/content/exercises/*.json', { import: 'default' }),
  ...import.meta.glob('/content/grammar/*.json', { import: 'default' }),
  ...import.meta.glob('/content/writing/*.json', { import: 'default' }),
  ...import.meta.glob('/content/speaking/*.json', { import: 'default' }),
  ...import.meta.glob('/content/lists/*.json', { import: 'default' }),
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
export const loadVerbs = () => load<Verb[]>('/content/lists/irregular-verbs.json')
export const loadPhrasals = () => load<Phrasal[]>('/content/lists/phrasal-verbs.json')

export const useExercise = (id: string) => use(loadExercise(id))
export const useGrammar = (id: string) => use(loadGrammar(id))
export const useWriting = (id: string) => use(loadWriting(id))
export const useSpeaking = (id: string) => use(loadSpeaking(id))
export const useVerbs = () => use(loadVerbs())
export const usePhrasals = () => use(loadPhrasals())
