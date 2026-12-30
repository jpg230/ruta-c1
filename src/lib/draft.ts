import { useCallback, useEffect, useRef, useState } from 'react'
import { db } from './db.ts'
import type { Draft } from './types.ts'

/** Ejercicio a medias: se guarda solo, también al ocultar o cerrar la app. */
export function useDraft(id: string) {
  const [draft, setDraft] = useState<Draft | null | undefined>(undefined)
  const live = useRef<Draft | null>(null)
  const dirty = useRef(false)
  const timer = useRef(0)

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = 0
    if (dirty.current && live.current) { dirty.current = false; void db.drafts.put({ ...live.current, updatedAt: Date.now() }) }
  }, [])
  const touch = useCallback(() => { dirty.current = true; if (!timer.current) timer.current = window.setTimeout(flush, 400) }, [flush])

  useEffect(() => {
    let on = true
    live.current = null
    setDraft(undefined)
    void db.drafts.get(id).then((d) => { if (on) { live.current = d ?? null; setDraft(d ?? null) } })
    const hide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', hide)
    addEventListener('pagehide', flush)
    return () => { on = false; flush(); document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', flush) }
  }, [id, flush])

  const start = useCallback((d: Omit<Draft, 'updatedAt'>) => { live.current = { ...d, updatedAt: Date.now() }; setDraft(live.current); dirty.current = true; flush() }, [flush])
  /** Cambio visible: repinta y guarda. */
  const patch = useCallback((f: (d: Draft) => Partial<Draft>) => {
    if (!live.current) return
    live.current = { ...live.current, ...f(live.current) }
    setDraft(live.current)
    touch()
  }, [touch])
  /** Cambio silencioso (tiempo, desplazamiento): guarda sin repintar. */
  const quiet = useCallback((f: (d: Draft) => void) => { if (live.current) { f(live.current); touch() } }, [touch])
  /** Cierra el borrador; a partir de aquí nada vuelve a guardarlo. */
  const close = useCallback(() => { clearTimeout(timer.current); dirty.current = false; const d = live.current; live.current = null; return d }, [])
  const discard = useCallback(async () => { close(); await db.drafts.delete(id); setDraft(null) }, [close, id])
  return { draft, live, start, patch, quiet, close, discard }
}

/** Suma un segundo mientras la pantalla está a la vista. */
export function useTicker(running: boolean, tick: () => void) {
  const f = useRef(tick)
  f.current = tick
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => { if (document.visibilityState === 'visible') f.current() }, 1000)
    return () => clearInterval(t)
  }, [running])
}
