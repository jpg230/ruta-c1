import { useSyncExternalStore } from 'react'

export type Settings = { theme: 'auto' | 'light' | 'dark'; size: 's' | 'm' | 'l' | 'xl' }
const KEY = 'ajustes'
const listeners = new Set<() => void>()
let current: Settings = read()

function read(): Settings {
  try { return { theme: 'auto', size: 'm', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { theme: 'auto', size: 'm' } }
}
const system = matchMedia('(prefers-color-scheme: dark)')
export function applySettings() {
  const dark = current.theme === 'dark' || (current.theme === 'auto' && system.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.documentElement.dataset.size = current.size
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#101614' : '#F3F5F4')
}
system.addEventListener('change', applySettings)

export function setSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch }
  localStorage.setItem(KEY, JSON.stringify(current))
  applySettings()
  listeners.forEach((l) => l())
}
export const useSettings = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => current)
