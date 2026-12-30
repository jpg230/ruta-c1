import { useSyncExternalStore } from 'react'
type Prompt = Event & { prompt: () => Promise<void> }
let event: Prompt | null = null
const subs = new Set<() => void>()
let done = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const tell = () => subs.forEach((s) => s())
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); event = e as Prompt; tell() })
addEventListener('appinstalled', () => { event = null; done = true; tell() })
export const canInstall = () => !!event
export async function install() { const e = event; event = null; await e?.prompt(); tell() }
export const useInstall = () => useSyncExternalStore((s) => (subs.add(s), () => subs.delete(s)), () => (done ? 'installed' : event ? 'ready' : 'manual'))
