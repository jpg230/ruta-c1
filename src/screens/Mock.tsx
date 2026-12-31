import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronRight, Info, Play, Timer, Trash2 } from 'lucide-react'
import { mocks, useExercises, type MockInfo } from '../lib/content.ts'
import { db, saveMock } from '../lib/db.ts'
import { useDraft, useTicker } from '../lib/draft.ts'
import { partMax, PARTS, questionsOf, scoreExercise, total, type Skill } from '../lib/scoring.ts'
import type { Exercise, PartId } from '../content/schema.ts'
import type { Attempt, Draft, PartState } from '../lib/types.ts'
import { audiosOf, useExamCtx, useExamKeys } from '../exam/session.ts'
import { Sequence } from '../exam/sequence.tsx'
import { ExamView } from '../exam/views.tsx'
import { examSteps, HELP, SKILL_NAMES } from '../exam/info.ts'
import { Bar, clock, day, Dialog, Ico, Meter, notify, pct } from '../ui/base.tsx'
import { useAudio, type AudioCtl } from '../ui/audio.tsx'
import { SelectionBar } from '../ui/words.tsx'
import { Estimate, ESTIMATE_NOTE } from './AttemptView.tsx'

const skillsOf = (m: MockInfo): Skill[] => (m.paper === 'rue' ? ['reading', 'uoe'] : ['listening'])

export function MockList() {
  const data = useLiveQuery(async () => ({ done: await db.attempts.where('kind').equals('mock').toArray(), drafts: new Set((await db.drafts.toArray()).map((d) => d.id)) }))
  if (!mocks.length) return null
  return <section className="stack tight"><h2>Simulacros</h2><p className="soft small">Pruebas completas con los tiempos reales y contenido que no sale en la práctica. Guárdalas para cuando quieras medirte.</p>
    <ul className="list">{mocks.map((m) => {
      const last = data?.done.filter((a) => a.ref === m.id).sort((a, b) => b.finishedAt - a.finishedAt)[0]
      return <li key={m.id}><Link className="entry" to={`/simulacro/${m.id}`}><Timer /><span className="grow"><strong>{m.title}</strong><br /><span className="soft small">Simulacro {m.number} · {m.minutes} min</span></span>{data?.drafts.has(m.id) && <span className="tag go">A medias</span>}{last && <span className="num soft">{last.score}/{last.max}</span>}<ChevronRight className="chev" /></Link></li>
    })}</ul></section>
}

export default function Mock() {
  const { id = '' } = useParams()
  const m = mocks.find((x) => x.id === id)
  return m ? <Loaded m={m} /> : <div className="main"><Bar title="Simulacro" /><p>Este simulacro no está disponible.</p></div>
}

function Loaded({ m }: { m: MockInfo }) {
  const list = useExercises(m.exercises)
  const d = useDraft(m.id)
  const past = useLiveQuery(() => db.attempts.where('ref').equals(m.id).reverse().sortBy('finishedAt'), [m.id])
  if (d.draft === undefined) return <div className="main" />
  if (d.draft) return <Running m={m} list={list} d={d} draft={d.draft} />
  const listening = m.paper === 'lis'
  return (
    <div className="main">
      <Bar title={`Simulacro ${m.number}`} sub={m.title} />
      <div className="stack" style={{ maxWidth: '42rem' }}>
        <div className="row"><span className="tag">{list.length} partes</span><span className="tag">{list.reduce((n, e) => n + PARTS[e.part].questions, 0)} preguntas</span><span className="tag">{m.minutes} min</span></div>
        <p>{listening
          ? 'El audio va seguido, como en la prueba: tiempo para leer, dos escuchas de cada grabación y paso a la siguiente parte. No se puede pausar, retroceder ni ver el guion. Usa auriculares si puedes.'
          : 'Tienes 90 minutos para las ocho partes, en el orden que prefieras. Al acabarse el tiempo se corrige lo que haya. Si sales de la app, el reloj se detiene y puedes seguir después.'}</p>
        <button type="button" className="btn primary" style={{ justifySelf: 'start' }} onClick={() => d.start({ id: m.id, kind: 'mock', mode: 'examen', answers: {}, startedAt: Date.now(), seconds: 0, part: list[0].part, parts: Object.fromEntries(list.map((e) => [e.part, { answers: {}, seconds: 0, current: 1 }])) })}><Play />Empezar</button>
        {!!past?.length && <section className="stack tight"><h2>Tus resultados</h2><ul className="list">{past.map((a) => <li key={a.id}><Link className="entry" to={`/resultado/${a.id}`}><span className="grow">{day(a.finishedAt)}<br /><span className="soft small">{clock(a.seconds)}</span></span><span className="num">{a.score}/{a.max}</span><ChevronRight className="chev" /></Link></li>)}</ul></section>}
      </div>
    </div>
  )
}

function Running({ m, list, d, draft }: { m: MockInfo; list: Exercise[]; d: ReturnType<typeof useDraft>; draft: Draft }) {
  const navigate = useNavigate()
  const ctl = useAudio()
  const listening = m.paper === 'lis', limit = m.minutes * 60
  const ex = list.find((e) => e.part === draft.part) ?? list[0]
  const [seconds, setSeconds] = useState(draft.seconds)
  const [ask, setAsk] = useState<'finish' | 'discard' | 'help' | null>(null)
  const busy = useRef(false)
  const answered = (e: Exercise) => questionsOf(e).filter((q) => draft.parts?.[e.part]?.answers[q.n]?.trim()).length
  const count = list.reduce((n, e) => n + PARTS[e.part].questions, 0), missing = count - list.reduce((n, e) => n + answered(e), 0)
  const steps = useMemo(() => list.flatMap((e) => examSteps(e.part, audiosOf(e)).map((s) => ({ ...s, part: e.part }))), [list])
  const go = (part: PartId) => d.patch(() => ({ part }))

  useTicker(true, () => {
    d.quiet((x) => { x.seconds += 1; const p = x.parts?.[ex.part]; if (p) p.seconds += 1 })
    const s = d.live.current?.seconds ?? 0
    setSeconds(s)
    if (listening) return
    if (limit - s === 600) notify('Quedan diez minutos.')
    if (s >= limit) { notify('Se ha acabado el tiempo. Esto es lo que has hecho.'); void finish() }
  })

  async function finish() {
    if (busy.current) return
    busy.current = true
    const x = d.close()
    if (!x) return
    ctl.pause()
    const id = crypto.randomUUID(), now = Date.now()
    const parts: Attempt[] = list.map((e) => {
      const s = x.parts?.[e.part], answers = s?.answers ?? {}, marks = scoreExercise(e, answers), t = total(marks)
      return { id: crypto.randomUUID(), kind: 'exam', ref: e.id, part: e.part, level: e.level, mode: 'examen', startedAt: x.startedAt, finishedAt: now, seconds: s?.seconds ?? 0, answers, marks, score: t.score, max: t.max, session: id }
    })
    const all = parts.map((a) => ({ n: PARTS[a.part!].number, points: a.score, max: a.max })), t = total(all)
    await saveMock([{ id, kind: 'mock', ref: m.id, mode: 'examen', startedAt: x.startedAt, finishedAt: now, seconds: x.seconds, answers: {}, marks: all, score: t.score, max: t.max }, ...parts])
    navigate(`/resultado/${id}`, { replace: true })
  }

  const left = Math.max(0, limit - seconds)
  return (
    <div className="main runner">
      <div>
        <Bar title={<><span className="wide">Simulacro {m.number}. </span>Parte {PARTS[ex.part].number}<span className="wide">. {PARTS[ex.part].name}</span></>} sub={<span className="num">{count - missing}/{count}{!listening && <> · <span className={left < 600 ? 'error' : ''}>{clock(left)}</span></>}</span>}>
          <Ico label="Instrucciones de esta parte" onClick={() => setAsk('help')}><Info /></Ico>
          <Ico label="Abandonar el simulacro" onClick={() => setAsk('discard')}><Trash2 /></Ico>
          <button type="button" className="btn primary" onClick={() => setAsk('finish')}><Check />Terminar</button>
        </Bar>
        <div className="seg parts mockparts" role="group" aria-label="Parte del examen">{list.map((e) => <button key={e.part} type="button" aria-pressed={e.part === ex.part} title={PARTS[e.part].name} onClick={() => go(e.part)}><span><span className="sr">Parte </span>{PARTS[e.part].number}</span> <small>{answered(e)}/{PARTS[e.part].questions}<span className="sr"> respondidas</span></small></button>)}</div>
        {listening && <Sequence steps={steps} ctl={ctl} step={draft.step ?? 0} setStep={(s) => d.patch((x) => ({ step: s, ...(steps[s] && steps[s].part !== steps[x.step ?? 0]?.part ? { part: steps[s].part } : {}) }))} />}
      </div>
      <Part key={ex.part} ex={ex} d={d} state={draft.parts?.[ex.part] ?? { answers: {} }} ctl={ctl} />
      <Dialog open={ask === 'help'} onClose={() => setAsk(null)} title={`Parte ${PARTS[ex.part].number}`}>
        <p className="en" lang="en">{HELP[ex.part].rubric}</p><p className="soft small">{PARTS[ex.part].questions} preguntas, {partMax(ex.part)} puntos.{!listening && ` Tiempo aconsejado: ${PARTS[ex.part].minutes} minutos.`}</p>
        <div className="row"><button type="button" className="btn primary" onClick={() => setAsk(null)}>Entendido</button></div>
      </Dialog>
      <Dialog open={ask === 'finish'} onClose={() => setAsk(null)} title="¿Terminar el simulacro?">
        <p>{missing ? `${missing === 1 ? 'Queda 1 pregunta' : `Quedan ${missing} preguntas`} sin responder. En el examen los fallos no restan: contesta todo.` : 'Has respondido a todo.'} Después no podrás cambiar nada.</p>
        <div className="row"><button type="button" className="btn primary" onClick={() => void finish()}>Terminar y corregir</button><button type="button" className="btn" onClick={() => setAsk(null)}>Seguir</button></div>
      </Dialog>
      <Dialog open={ask === 'discard'} onClose={() => setAsk(null)} title="¿Abandonar el simulacro?">
        <p>Se borran las respuestas y el tiempo.</p>
        <div className="row"><button type="button" className="btn danger" onClick={() => { ctl.pause(); void d.discard() }}>Abandonar</button><button type="button" className="btn" onClick={() => setAsk(null)}>Seguir</button></div>
      </Dialog>
    </div>
  )
}

function Part({ ex, d, state, ctl }: { ex: Exercise; d: ReturnType<typeof useDraft>; state: PartState; ctl: AudioCtl }) {
  const p = ex.part
  const store = useMemo(() => ({
    live: { get current() { return d.live.current?.parts?.[p] ?? null } },
    patch: (f: (x: PartState) => Partial<PartState>) => d.patch((x) => { const now = x.parts?.[p] ?? { answers: {}, seconds: 0 }; return { parts: { ...x.parts, [p]: { ...now, ...f(now) } } } }),
    quiet: (f: (x: PartState) => void) => d.quiet((x) => { const now = x.parts?.[p]; if (now) f(now) }),
  }), [p, d.live, d.patch, d.quiet])
  const c = useExamCtx(ex, state, store)
  useExamKeys(c)
  return <>
    <ExamView c={c} ctl={ctl} player={() => null} />
    <SelectionBar words={false} onHighlight={(h) => store.patch((x) => ({ highlights: [...(x.highlights ?? []), ...h] }))} />
  </>
}

export function MockResult() {
  const { id = '' } = useParams()
  const data = useLiveQuery(async () => { const a = await db.attempts.get(id); return { a, parts: a ? (await db.attempts.where('finishedAt').equals(a.finishedAt).toArray()).filter((x) => x.session === id) : [] } }, [id])
  if (!data) return <div className="main" />
  const m = mocks.find((x) => x.id === data.a?.ref)
  if (!data.a || !m) return <div className="main"><Bar title="Resultado" /><p>Este resultado ya no está en el dispositivo.</p></div>
  const { a, parts } = data
  parts.sort((x, y) => PARTS[x.part!].number - PARTS[y.part!].number)
  return (
    <div className="main">
      <Bar title={`Simulacro ${m.number}`} sub={`${m.title} · ${day(a.finishedAt)} · ${clock(a.seconds)}`} />
      <div className="stack" style={{ maxWidth: '46rem', gap: '1.4rem' }}>
        <div className="pair">{skillsOf(m).map((s) => { const t = total(parts.filter((x) => PARTS[x.part!].skill === s).map((x) => ({ n: 0, points: x.score, max: x.max }))); return <div key={s} className="card stack tight"><div className="row"><h2 className="grow">{SKILL_NAMES[s]}</h2><span className="num"><strong>{t.score}</strong>/{t.max}</span></div><p className="small"><Estimate skill={s} fraction={t.score / t.max} /></p></div> })}</div>
        <p className="soft small">{ESTIMATE_NOTE}</p>
        <section className="stack tight"><h2>Parte a parte</h2><ul className="list">{parts.map((x) => <li key={x.id}><Link className="entry" to={`/intento/${x.id}`}><span className="grow">Parte {PARTS[x.part!].number} <span className="soft small" lang="en">{PARTS[x.part!].name}</span><br /><span className="soft small num">{clock(x.seconds)}{m.paper === 'rue' && ` · aconsejado ${PARTS[x.part!].minutes}:00`}</span><Meter value={x.score / x.max} label={PARTS[x.part!].name} /></span><span className="num">{x.score}/{x.max}<span className="sr"> ({pct(x.score / x.max)})</span></span><ChevronRight className="chev" /></Link></li>)}</ul><p className="soft small">Entra en cada parte para ver las explicaciones. Los fallos ya están en tu repaso.</p></section>
      </div>
    </div>
  )
}
