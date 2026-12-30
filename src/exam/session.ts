// Lo que comparten un ejercicio suelto y un simulacro: estado de una parte, acciones y teclado.
import { useCallback, useEffect, useMemo } from 'react'
import type { Exercise } from '../content/schema.ts'
import { PARTS, questionsOf } from '../lib/scoring.ts'
import type { Highlight, PartState } from '../lib/types.ts'
import type { ExamCtx } from './ctx.ts'
import { LETTERS } from './info.ts'

export const audiosOf = (ex: Exercise) => (ex.part === 'lis1' ? ex.extracts.map((e) => e.audio) : 'audio' in ex ? [ex.audio] : [])

type Store = {
  live: { current: PartState | null }
  patch: (f: (x: PartState) => Partial<PartState>) => void
  quiet: (f: (x: PartState) => void) => void
}

export function useExamCtx(ex: Exercise, state: PartState, { live, patch, quiet }: Store, script?: ExamCtx['script']): ExamCtx {
  const set = useCallback((n: number, value: string) => patch((x) => ({ answers: { ...x.answers, [n]: value } })), [patch])
  const setCurrent = useCallback((n: number) => patch(() => ({ current: n })), [patch])
  const discard = useCallback((n: number, l: string) => patch((x) => {
    const now = x.discarded?.[n] ?? []
    return { discarded: { ...x.discarded, [n]: now.includes(l) ? now.filter((y) => y !== l) : [...now, l] } }
  }), [patch])
  return useMemo(() => ({
    ex, answers: state.answers, set, current: state.current ?? 1, setCurrent, discarded: state.discarded ?? {}, discard,
    highlights: state.highlights ?? [], unhighlight: (h: Highlight) => patch((x) => ({ highlights: x.highlights?.filter((y) => y !== h) })),
    tab: state.tab ?? 'texto', setTab: (tab) => patch(() => ({ tab })),
    script,
    scroll: { get: (k) => live.current?.scroll?.[k] ?? 0, set: (k, v) => quiet((x) => { x.scroll = { ...x.scroll, [k]: Math.round(v) } }) },
  }), [ex, state, set, setCurrent, discard, patch, quiet, live]) // eslint-disable-line
}

/** Atajos de teclado: letra para responder, flechas para moverse y mayúscula con letra para descartar. */
export function useExamKeys(c: ExamCtx) {
  useEffect(() => {
    const { ex } = c, count = PARTS[ex.part].questions
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
      const t = e.target as Element
      if (t.closest('input:not([type=range]), textarea, select')) return
      const n = c.current, q = questionsOf(ex).find((x) => x.n === n) as { options?: string[] } | undefined
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); return c.setCurrent(Math.min(count, Math.max(1, n + (e.key === 'ArrowDown' ? 1 : -1)))) }
      const l = e.key.toUpperCase()
      if (l.length !== 1 || !LETTERS.includes(l) || !q) return
      const size = ex.part === 'rue6' || ex.part === 'rue8' ? ex.sections.length : q.options?.length ?? 0
      if (LETTERS.indexOf(l) >= size) return
      if (e.shiftKey && q.options) c.discard(n, l)
      else { c.set(n, l); if (n < count) c.setCurrent(n + 1) }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [c])
}
