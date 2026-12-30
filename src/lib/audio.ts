// Los audios se descargan enteros la primera vez y quedan guardados: así funcionan sin conexión
// y el salto hacia atrás no depende de que el servidor admita peticiones parciales.
import { index } from './content.ts'

const CACHE = 'audios'
const url = (id: string) => `${import.meta.env.BASE_URL}audio/${id}.mp3?v=${index.audio[id]?.hash ?? ''}`
const objectUrls = new Map<string, string>()

async function open(): Promise<Cache | null> {
  try { return await caches.open(CACHE) } catch { return null }
}

async function fetchAudio(id: string): Promise<Blob> {
  const cache = await open()
  const hit = await cache?.match(url(id))
  if (hit) return hit.blob()
  const res = await fetch(url(id))
  if (!res.ok) throw new Error(`Audio ${id}: ${res.status}`)
  const blob = await res.blob()
  if (cache) {
    for (const old of await cache.keys()) if (old.url.includes(`/${id}.mp3`)) await cache.delete(old)
    await cache.put(url(id), new Response(blob, { headers: { 'Content-Type': 'audio/mpeg' } })).catch(() => {})
  }
  return blob
}

export async function audioUrl(id: string): Promise<string> {
  let u = objectUrls.get(id)
  if (!u) {
    u = URL.createObjectURL(new Blob([await fetchAudio(id)], { type: 'audio/mpeg' }))
    objectUrls.set(id, u)
  }
  return u
}
export const downloadAudio = async (id: string) => void (await fetchAudio(id))
export async function savedAudios(): Promise<Set<string>> {
  const cache = await open()
  const keys = new Set((await cache?.keys())?.map((r) => new URL(r.url).pathname + new URL(r.url).search))
  return new Set(Object.keys(index.audio).filter((id) => keys.has(url(id))))
}

/** Pronuncia una palabra suelta con la voz del navegador. Solo se usa en las listas. */
export function speak(text: string) {
  const u = new SpeechSynthesisUtterance(text)
  const voices = speechSynthesis.getVoices()
  const voice = voices.find((v) => /en[-_]GB/i.test(v.lang)) ?? voices.find((v) => /^en/i.test(v.lang))
  if (voice) u.voice = voice
  u.lang = voice?.lang ?? 'en-GB'
  u.rate = 0.9
  speechSynthesis.cancel()
  speechSynthesis.speak(u)
}
export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window
