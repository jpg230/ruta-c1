import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, ArrowRight, BookOpenText, ChevronRight, Compass, Headphones, Play, SpellCheck, Trash2 } from 'lucide-react'
import { index, topicInfo, useLevelTest } from '../lib/content.ts'
import { db, saveAttempt } from '../lib/db.ts'
import { useDraft, useTicker } from '../lib/draft.ts'
import type { LevelTest as Test } from '../content/schema.ts'
import type { Answers } from '../lib/scoring.ts'
import type { Attempt } from '../lib/types.ts'
import { LETTERS } from '../exam/info.ts'
import { levelAdvice } from '../lib/level.ts'
import { Bar, clock, day, Dialog, Ico, Md, Meter } from '../ui/base.tsx'
import { useAudio, type AudioCtl } from '../ui/audio.tsx'
import { SelectionBar } from '../ui/words.tsx'

const ID = 'nivel'
const itemsOf = (t: Test) => [...t.language, ...t.reading.questions, ...t.listening.flatMap((x) => x.questions)]
const LISTS: Record<string, { title: string; to: string }> = {
  phrasal: { title: 'Phrasal verbs', to: '/gramatica/phrasal' },
  collocations: { title: 'Collocations y expresiones fijas', to: '/gramatica/collocations' },
  confusiones: { title: 'Palabras que se confunden', to: '/gramatica/confusiones' },
}
const topicLink = (id: string) => LISTS[id] ?? { title: topicInfo.get(id)?.title ?? id, to: `/gramatica/tema/${id}` }

export default function LevelTest() {
  const t = useLevelTest()
  const d = useDraft(ID)
  const past = useLiveQuery(() => db.attempts.where('ref').equals(ID).reverse().sortBy('finishedAt'), [])
  if (d.draft === undefined || !past) return <div className="main" />
  if (d.draft) return <Running t={t} d={d} step={d.draft.step ?? 0} answers={d.draft.answers} />
  return (
    <div className="main">
      <Bar title="Prueba de nivel" sub="Unos 20 minutos" />
      <div className="stack" style={{ maxWidth: '42rem' }}>
        <p>Sirve para saber por dónde empezar, no para ponerte nota. Al terminar verás qué temas te conviene mirar primero.</p>
        <ul className="list">
          <li className="entry"><SpellCheck /><span className="grow"><strong>Gramática y vocabulario</strong><br /><span className="soft small">{t.language.length} preguntas rápidas</span></span></li>
          <li className="entry"><BookOpenText /><span className="grow"><strong>Lectura</strong><br /><span className="soft small">Un texto breve y {t.reading.questions.length} preguntas</span></span></li>
          <li className="entry"><Headphones /><span className="grow"><strong>Escucha</strong><br /><span className="soft small">Dos conversaciones cortas; ten los auriculares a mano</span></span></li>
        </ul>
        <p className="soft small">Si no sabes una, déjala en blanco: acertar por suerte estropea el resultado. Puedes salir y seguir después.</p>
        <button type="button" className="btn primary" style={{ justifySelf: 'start' }} onClick={() => d.start({ id: ID, kind: 'level', mode: 'ritmo', answers: {}, startedAt: Date.now(), seconds: 0, step: 0 })}><Play />Empezar</button>
        {past.length > 0 && <section className="stack tight"><h2>Resultados anteriores</h2><ul className="list">{past.map((a) => <li key={a.id}><Link className="entry" to={`/nivel/${a.id}`}><span className="grow">{day(a.finishedAt)}</span><span className="num">{a.score}/{a.max}</span><ChevronRight className="chev" /></Link></li>)}</ul></section>}
      </div>
    </div>
  )
}

/** Una pantalla por pregunta de lengua, una para el texto y una por conversación. */
function Running({ t, d, step, answers }: { t: Test; d: ReturnType<typeof useDraft>; step: number; answers: Answers }) {
  const navigate = useNavigate()
  const ctl = useAudio()
  const [ask, setAsk] = useState(false)
  const busy = useRef(false)
  const nl = t.language.length, last = nl + t.listening.length
  const go = (s: number) => { ctl.pause(); d.patch(() => ({ step: s })); scrollTo(0, 0) }
  const set = (n: number, l: string) => d.patch((x) => ({ answers: { ...x.answers, [n]: x.answers[n] === l ? '' : l } }))
  useTicker(true, () => d.quiet((x) => { x.seconds += 1 }))
  useEffect(() => {
    if (step >= nl) return
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
      const l = e.key.toUpperCase()
      if (l.length === 1 && LETTERS.slice(0, t.language[step].options.length).includes(l)) set(t.language[step].n, l)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  async function finish() {
    if (busy.current) return
    busy.current = true
    const x = d.close()
    if (!x) return
    ctl.pause()
    const marks = itemsOf(t).map((q) => ({ n: q.n, max: 1, points: x.answers[q.n] === q.answer ? 1 : 0 }))
    const a: Attempt = { id: crypto.randomUUID(), kind: 'level', ref: ID, mode: 'ritmo', startedAt: x.startedAt, finishedAt: Date.now(), seconds: x.seconds, answers: x.answers, marks, score: marks.reduce((s, m) => s + m.points, 0), max: marks.length }
    await saveAttempt(a, [])
    navigate(`/nivel/${a.id}`, { replace: true })
  }
  const talk = step > nl ? t.listening[step - nl - 1] : undefined
  const q = t.language[step]
  return (
    <div className="main">
      <Bar title="Prueba de nivel" sub={step < nl ? `Gramática y vocabulario · ${step + 1}/${nl}` : step === nl ? 'Lectura' : `Escucha · ${step - nl}/${t.listening.length}`}>
        <Ico label="Abandonar la prueba" onClick={() => setAsk(true)}><Trash2 /></Ico>
      </Bar>
      <div className="stack" style={{ maxWidth: '46rem' }}>
        <Meter value={step / (last + 1)} label="Avance de la prueba" />
        {q && <Item key={q.n} q={q} stem={q.prompt.replace('___', '_____')} mine={answers[q.n]} set={set} />}
        {step === nl && <><article className="prose card" lang="en"><h2>{t.reading.title}</h2>{t.reading.text.map((p, i) => <p key={i}>{p}</p>)}</article>{t.reading.questions.map((x) => <Item key={x.n} q={x} stem={x.stem} mine={answers[x.n]} set={set} />)}</>}
        {talk && <><p className="en" lang="en">{talk.context}</p><p className="soft small">Lee las preguntas antes de empezar. Puedes oírla dos veces.</p><Twice key={talk.audio} ctl={ctl} audio={talk.audio} />{talk.questions.map((x) => <Item key={x.n} q={x} stem={x.stem} mine={answers[x.n]} set={set} />)}</>}
        <div className="row">
          {step > 0 && <button type="button" className="btn" onClick={() => go(step - 1)}><ArrowLeft />Anterior</button>}
          <span className="grow" />
          {step < last ? <button type="button" className="btn primary" onClick={() => go(step + 1)}>{q && !answers[q.n] ? 'No la sé' : 'Siguiente'}<ArrowRight /></button> : <button type="button" className="btn primary" onClick={() => void finish()}>Ver el resultado<ArrowRight /></button>}
        </div>
      </div>
      <Dialog open={ask} onClose={() => setAsk(false)} title="¿Abandonar la prueba?">
        <p>Se borran las respuestas. Si solo quieres parar un rato, sal sin más: seguirá donde la dejaste.</p>
        <div className="row"><button type="button" className="btn danger" onClick={() => { ctl.pause(); void d.discard() }}>Borrar</button><button type="button" className="btn" onClick={() => setAsk(false)}>Seguir</button></div>
      </Dialog>
    </div>
  )
}

function Item({ q, stem, mine, set, answer }: { q: { n: number; options: string[] }; stem: string; mine?: string; set?: (n: number, l: string) => void; answer?: string }) {
  return (
    <div className="q">
      <p className="en" lang="en" style={{ fontSize: '1.12rem' }}>{stem}</p>
      <div className="options" role="group" aria-label={`Opciones de la pregunta ${q.n}`} lang="en">{q.options.map((o, i) => {
        const l = LETTERS[i], state = answer ? (l === answer ? 'good' : l === mine ? 'wrong' : '') : l === mine ? 'on' : ''
        return <div key={l} className={`opt ${state}`}><button type="button" className="pick" aria-pressed={l === mine} disabled={!set} onClick={() => set?.(q.n, l)}><span className="l">{l}</span><span>{o}</span></button>{answer && (l === answer ? <span className="res" lang="es">Correcta</span> : l === mine && <span className="res" lang="es">La tuya</span>)}</div>
      })}</div>
    </div>
  )
}

/** Reproductor de la prueba: dos escuchas como mucho y sin retroceder. */
function Twice({ ctl, audio }: { ctl: AudioCtl; audio: string }) {
  const [left, setLeft] = useState(2)
  const mine = ctl.id === audio, total = index.audio[audio]?.seconds ?? 1
  return <div className="player">
    <button type="button" className="btn primary" disabled={!left || (mine && (ctl.playing || ctl.status === 'loading'))} onClick={() => { setLeft(left - 1); void ctl.play(audio, 0) }}><Play />{left === 2 ? 'Escuchar' : 'Escuchar otra vez'}</button>
    <span className="grow"><Meter value={mine ? ctl.time / total : 0} label="Avance del audio" /></span>
    <span className="small num">{mine && ctl.status === 'error' ? <span className="error">Sin conexión</span> : clock(mine ? ctl.time : 0)}</span>
    {mine && ctl.status === 'error' && <button type="button" className="btn" onClick={() => { setLeft(2); void ctl.play(audio, 0) }}>Reintentar</button>}
  </div>
}

export function LevelResult() {
  const { id = '' } = useParams()
  const t = useLevelTest()
  const a = useLiveQuery(async () => (await db.attempts.get(id)) ?? null, [id])
  if (a === undefined) return <div className="main" />
  if (a === null) return <div className="main"><Bar title="Prueba de nivel" /><p>Este resultado ya no está en el dispositivo.</p></div>
  const r = levelAdvice(t, a.marks)
  const items = itemsOf(t)
  return (
    <div className="main">
      <Bar title="Por dónde empezar" sub={`Prueba de nivel · ${day(a.finishedAt)}`} />
      <div className="stack" style={{ maxWidth: '46rem', gap: '1.5rem' }}>
        <p className="card">{r.summary}</p>
        <section className="stack tight"><h2>Empieza por aquí</h2>
          <ol className="list">{r.topics.slice(0, 5).map((x) => { const l = topicLink(x); return <li key={x}><Link className="entry" to={l.to}><Compass /><span className="grow"><strong>{l.title}</strong></span><ChevronRight className="chev" /></Link></li> })}
            <li><Link className="entry" to={r.reading.to}><BookOpenText /><span className="grow"><strong>{r.reading.title}</strong><br /><span className="soft small">{r.reading.why}</span></span><ChevronRight className="chev" /></Link></li>
            <li><Link className="entry" to={r.listening.to}><Headphones /><span className="grow"><strong>{r.listening.title}</strong><br /><span className="soft small">{r.listening.why}</span></span><ChevronRight className="chev" /></Link></li></ol>
          {r.topics.length > 5 && <p className="soft small">También fallaste: {r.topics.slice(5).map((x) => topicLink(x).title.toLowerCase()).join(', ')}.</p>}
        </section>
        <section className="stack tight"><h2>Resultado</h2><ul className="list">{r.blocks.map((b) => <li key={b.name} className="entry"><span className="grow">{b.name}<Meter value={b.right / b.of} label={b.name} /></span><span className="num">{b.right}/{b.of}</span></li>)}</ul><p className="soft small">Es una orientación hecha con {items.length} preguntas. No equivale a una nota de Cambridge ni cuenta en tu progreso.</p></section>
        <details><summary>Ver las respuestas</summary><div className="stack" data-select>{items.map((q) => <div key={q.n} className="stack tight"><Item q={q} stem={'prompt' in q ? q.prompt.replace('___', '_____') : q.stem} mine={a.answers[q.n]} answer={q.answer} /><p className="small"><Md>{q.why}</Md></p></div>)}</div></details>
      </div>
      <SelectionBar />
    </div>
  )
}
