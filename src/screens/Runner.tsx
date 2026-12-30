import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Check, Clock, Headphones, Keyboard, Pause, Play, Timer, Trash2 } from 'lucide-react'
import { useExercise } from '../lib/content.ts'
import { saveAttempt } from '../lib/db.ts'
import { useDraft, useTicker } from '../lib/draft.ts'
import { partMax, PARTS, questionsOf, scoreExercise, total } from '../lib/scoring.ts'
import type { Exercise } from '../content/schema.ts'
import type { Attempt, Draft, Highlight } from '../lib/types.ts'
import type { ExamCtx } from '../exam/ctx.ts'
import { ExamView } from '../exam/views.tsx'
import { examSteps, HELP, LETTERS } from '../exam/info.ts'
import { Bar, clock, Dialog, Ico, notify } from '../ui/base.tsx'
import { Player, useAudio } from '../ui/audio.tsx'
import { SelectionBar } from '../ui/words.tsx'

export default function Runner() {
  const { id = '' } = useParams()
  const ex = useExercise(id)
  const d = useDraft(id)
  if (d.draft === undefined) return <div className="main" />
  return d.draft ? <Running key={id} ex={ex} d={d} draft={d.draft} /> : <Intro ex={ex} start={(mode) => d.start({ id, kind: 'exam', mode, answers: {}, startedAt: Date.now(), seconds: 0, current: 1, tab: 'texto' })} />
}

function Intro({ ex, start }: { ex: Exercise; start: (m: Draft['mode']) => void }) {
  const p = PARTS[ex.part], listening = p.paper === 'listening'
  return (
    <div className="main">
      <Bar title={ex.title} sub={`${listening ? 'Listening' : 'Reading and Use of English'} · Parte ${p.number}`} />
      <div className="stack" style={{ maxWidth: '42rem' }}>
        <div className="row"><span className={`tag ${ex.level === 'exigente' ? 'hard' : ''}`}>{ex.level === 'exigente' ? 'Exigente' : 'Nivel de examen'}</span><span className="tag">{p.questions} preguntas</span><span className="tag">{partMax(ex.part)} puntos</span><span className="tag">{p.minutes} min</span></div>
        {'intro' in ex && <p className="en" lang="en">{ex.intro}</p>}
        <p className="en" lang="en">{HELP[ex.part].rubric}</p>
        <p className="soft">Qué mide: {HELP[ex.part].tests}</p>
        <div className="pair">
          <button type="button" className="card entry" onClick={() => start('ritmo')}>{listening ? <Headphones /> : <Clock />}<span><strong>{listening ? 'Práctica' : 'A tu ritmo'}</strong><br /><span className="soft small">{listening ? 'Pausa, velocidad y guion a tu gusto' : 'Sin límite de tiempo'}</span></span></button>
          <button type="button" className="card entry" onClick={() => start(listening ? 'examen' : 'crono')}><Timer /><span><strong>{listening ? 'Modo examen' : 'Cronometrado'}</strong><br /><span className="soft small">{listening ? 'Dos escuchas seguidas, sin pausa' : `${p.minutes} minutos, como en la prueba`}</span></span></button>
        </div>
        {!listening && <p className="soft small shortcuts"><Keyboard style={{ width: 18, verticalAlign: 'middle' }} /> En el ordenador: <b>A</b>–<b>D</b> responde, <b>↑ ↓</b> cambia de pregunta, <b>Mayús + letra</b> descarta una opción.</p>}
      </div>
    </div>
  )
}

function Running({ ex, d, draft }: { ex: Exercise; d: ReturnType<typeof useDraft>; draft: Draft }) {
  const navigate = useNavigate()
  const ctl = useAudio()
  const p = PARTS[ex.part], listening = p.paper === 'listening'
  const [seconds, setSeconds] = useState(draft.seconds)
  const [ask, setAsk] = useState<'finish' | 'discard' | null>(null)
  const busy = useRef(false)
  const limit = draft.mode === 'crono' ? p.minutes * 60 : 0
  const count = p.questions
  const answered = questionsOf(ex).filter((q) => draft.answers[q.n]?.trim()).length

  useTicker(true, () => {
    d.quiet((x) => { x.seconds += 1 })
    const s = d.live.current?.seconds ?? 0
    setSeconds(s)
    if (limit && s === limit) notify('Se ha acabado el tiempo del examen. Puedes terminar o seguir; quedará anotado.')
  })

  const { patch, quiet } = d
  const set = useCallback((n: number, value: string) => patch((x) => ({ answers: { ...x.answers, [n]: value } })), [patch])
  const setCurrent = useCallback((n: number) => patch(() => ({ current: n })), [patch])
  const discard = useCallback((n: number, l: string) => patch((x) => {
    const now = x.discarded?.[n] ?? []
    return { discarded: { ...x.discarded, [n]: now.includes(l) ? now.filter((y) => y !== l) : [...now, l] } }
  }), [patch])
  const c: ExamCtx = useMemo(() => ({
    ex, answers: draft.answers, set, current: draft.current ?? 1, setCurrent, discarded: draft.discarded ?? {}, discard,
    highlights: draft.highlights ?? [], unhighlight: (h: Highlight) => patch((x) => ({ highlights: x.highlights?.filter((y) => y !== h) })),
    tab: draft.tab ?? 'texto', setTab: (tab) => patch(() => ({ tab })),
    script: draft.mode === 'examen' ? undefined : { open: draft.script ?? [], toggle: (a) => patch((x) => { const now = x.script ?? []; return { script: now.includes(a) ? now.filter((y) => y !== a) : [...now, a], helped: true } }) },
    scroll: { get: (k) => d.live.current?.scroll?.[k] ?? 0, set: (k, v) => quiet((x) => { x.scroll = { ...x.scroll, [k]: Math.round(v) } }) },
  }), [ex, draft, set, setCurrent, discard, patch, quiet, d.live])

  // Atajos de teclado
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
      const t = e.target as Element
      if (t.closest('input:not([type=range]), textarea, select')) return
      const n = c.current, q = questionsOf(ex).find((x) => x.n === n) as { options?: string[] } | undefined
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); return setCurrent(Math.min(count, Math.max(1, n + (e.key === 'ArrowDown' ? 1 : -1)))) }
      const l = e.key.toUpperCase()
      if (l.length !== 1 || !LETTERS.includes(l) || !q) return
      const size = ex.part === 'rue6' || ex.part === 'rue8' ? ex.sections.length : q.options?.length ?? 0
      if (LETTERS.indexOf(l) >= size) return
      if (e.shiftKey && q.options) discard(n, l)
      else { set(n, l); if (n < count) setCurrent(n + 1) }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [c, ex, count, set, setCurrent, discard])

  async function finish() {
    if (busy.current) return
    busy.current = true
    const x = d.close()
    if (!x) return
    ctl.pause()
    const marks = scoreExercise(ex, x.answers), t = total(marks), now = Date.now()
    const attempt: Attempt = { id: crypto.randomUUID(), kind: 'exam', ref: ex.id, part: ex.part, level: ex.level, mode: x.mode, startedAt: x.startedAt, finishedAt: now, seconds: x.seconds, answers: x.answers, marks, score: t.score, max: t.max, ...(x.helped ? { helped: true } : {}) }
    await saveAttempt(attempt, marks.filter((m) => m.points < m.max).map((m) => `q:${ex.id}:${m.n}`))
    navigate(`/intento/${attempt.id}`, { replace: true })
  }

  const exam = listening && draft.mode === 'examen'
  const left = limit - seconds
  return (
    <div className="main runner">
      <div>
      <Bar title={ex.title} sub={<span className="num">Parte {p.number} · {answered}/{count}{!exam && <> · <span className={limit && left < 0 ? 'error' : ''}>{limit ? clock(left) : clock(seconds)}</span></>}</span>}>
        <Ico label="Empezar de nuevo" onClick={() => setAsk('discard')}><Trash2 /></Ico>
        <button type="button" className="btn primary" onClick={() => (answered < count ? setAsk('finish') : void finish())}><Check />Corregir</button>
      </Bar>
      {exam && <Sequence ex={ex} ctl={ctl} step={draft.step ?? 0} setStep={(s) => patch(() => ({ step: s }))} />}
      </div>
      <ExamView c={c} ctl={ctl} player={(audio) => (exam ? null : <Player ctl={ctl} audio={audio} script={c.script} />)} />
      <SelectionBar words={false} onHighlight={(h) => patch((x) => ({ highlights: [...(x.highlights ?? []), ...h] }))} />
      <Dialog open={ask === 'finish'} onClose={() => setAsk(null)} title="¿Corregir ya?">
        <p>{count - answered === 1 ? 'Queda 1 pregunta' : `Quedan ${count - answered} preguntas`} sin responder.</p>
        <div className="row"><button type="button" className="btn primary" onClick={() => void finish()}>Corregir</button><button type="button" className="btn" onClick={() => setAsk(null)}>Seguir</button></div>
      </Dialog>
      <Dialog open={ask === 'discard'} onClose={() => setAsk(null)} title="¿Empezar de nuevo?">
        <p>Se borran las respuestas y el tiempo de este ejercicio a medias.</p>
        <div className="row"><button type="button" className="btn danger" onClick={() => { ctl.pause(); void d.discard() }}>Borrar y empezar</button><button type="button" className="btn" onClick={() => setAsk(null)}>Seguir</button></div>
      </Dialog>
    </div>
  )
}

const audiosOf = (ex: Exercise) => (ex.part === 'lis1' ? ex.extracts.map((e) => e.audio) : 'audio' in ex ? [ex.audio] : [])
const firstAudio = (ex: Exercise) => audiosOf(ex)[0]

/** Modo examen: tiempo de lectura y dos escuchas seguidas, sin controles. */
function Sequence({ ex, ctl, step, setStep }: { ex: Exercise; ctl: ReturnType<typeof useAudio>; step: number; setStep: (n: number) => void }) {
  const steps = useMemo(() => examSteps(ex.part, audiosOf(ex)), [ex])
  const [running, setRunning] = useState(false)
  const [left, setLeft] = useState(0)
  const now = steps[step]
  const { el, play } = ctl

  useEffect(() => {
    if (!running || !now) return
    if (now.type === 'wait') {
      const end = Date.now() + now.seconds * 1000
      setLeft(now.seconds)
      const t = setInterval(() => {
        const s = Math.ceil((end - Date.now()) / 1000)
        setLeft(Math.max(0, s))
        if (s <= 0) { clearInterval(t); setStep(step + 1) }
      }, 250)
      return () => clearInterval(t)
    }
    document.getElementById(`ex${now.extract}`)?.scrollIntoView({ block: 'start' })
    const a = el.current!, ended = () => setStep(step + 1)
    a.addEventListener('ended', ended)
    void play(now.audio, 0)
    return () => a.removeEventListener('ended', ended)
  }, [running, step]) // eslint-disable-line

  if (!now) return <div className="player"><strong>Audio terminado.</strong> <span className="soft">Cuando quieras, corrige.</span></div>
  return (
    <div className="player" style={{ marginBottom: '.5rem' }}>
      {running ? (now.type === 'play' ? <Play /> : <Pause />) : null}
      <span className="grow"><strong>{running ? now.label : step ? 'Escucha interrumpida' : 'Listo para empezar'}</strong>{ex.part === 'lis1' && now.type === 'play' && running && ` · extracto ${now.extract + 1}`}<br />
        <span className="small soft num">{ctl.status === 'error' ? <span className="error">No se ha podido cargar el audio. Comprueba la conexión.</span> : running ? (now.type === 'wait' ? clock(left) : ctl.status === 'loading' ? 'Cargando…' : 'Sonando') : 'Los tiempos son los de la prueba y no se puede pausar.'}</span></span>
      {(!running || ctl.status === 'error') && <button type="button" className="btn primary" onClick={async () => {
        try { await ctl.unlock(now.type === 'play' ? now.audio : firstAudio(ex)); setRunning(false); setTimeout(() => setRunning(true)) } catch { /* se muestra el error */ }
      }}><Play />{step ? 'Continuar' : 'Empezar'}</button>}
    </div>
  )
}
