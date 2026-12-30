import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, Check, RotateCcw } from 'lucide-react'
import type { Grammar, GrammarExercise } from '../content/schema.ts'
import { useGrammar } from '../lib/content.ts'
import { openTopic, saveAttempt } from '../lib/db.ts'
import { useDraft, useTicker } from '../lib/draft.ts'
import { scoreGrammar, total, type Answers, type Mark } from '../lib/scoring.ts'
import type { Attempt, Draft } from '../lib/types.ts'
import { describeGrammar } from '../exam/describe.ts'
import { Explain } from '../exam/explain.tsx'
import { LETTERS } from '../exam/info.ts'
import { Bar, clock, day, Md, Meter } from '../ui/base.tsx'
import { SelectionBar } from '../ui/words.tsx'

const TASK = { choice: 'Elige la opción correcta', gap: 'Completa el hueco', rewrite: 'Completa la segunda frase para que signifique lo mismo', fix: 'Corrige el error y escribe la frase entera' }

/** Enunciado y campo de respuesta. Lo comparte el repaso. */
export function Item({ q, value, onChange, onEnter, done }: { q: GrammarExercise; value: string; onChange: (v: string) => void; onEnter: () => void; done: boolean }) {
  const input = (width: string) => <input autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} lang="en" aria-label="Tu respuesta" disabled={done} value={value} style={{ width }} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter() } }} />
  return (
    <>
      <p className="soft small">{TASK[q.type]}</p>
      {q.type === 'choice' && <>
        <p className="en" lang="en" style={{ fontSize: '1.12rem' }}><Md>{q.prompt.replace('___', '_____')}</Md></p>
        <div className="options" lang="en">{q.options.map((o, i) => {
          const l = LETTERS[i]
          return <div key={l} className={`opt ${done ? (l === q.answer ? 'good' : l === value ? 'wrong' : '') : l === value ? 'on' : ''}`}><button type="button" className="pick" disabled={done} aria-pressed={l === value} onClick={() => onChange(l)}><span className="l">{l}</span><span>{o}</span></button></div>
        })}</div>
      </>}
      {q.type === 'gap' && (() => { const [a, b] = q.prompt.split('___'); return <p className="kwt" lang="en" style={{ fontSize: '1.12rem' }}><Md>{a}</Md>{input('11rem')}<Md>{b}</Md>{q.hint && <span className="key"> ({q.hint})</span>}</p> })()}
      {q.type === 'rewrite' && <div className="kwt" lang="en"><p style={{ fontSize: '1.12rem' }}>{q.lead}</p>{q.key && <p className="key">{q.key.toUpperCase()}</p>}<p>{q.before} {input('min(100%, 22rem)')} {q.after}</p></div>}
      {q.type === 'fix' && <div className="kwt" lang="en"><p style={{ fontSize: '1.12rem' }}>{q.prompt}</p>{input('100%')}</div>}
    </>
  )
}

export default function GrammarPractice() {
  const { id = '' } = useParams()
  const g = useGrammar(id)
  const d = useDraft(id)
  const { start } = d
  useEffect(() => { if (d.draft === null) start({ id, kind: 'grammar', mode: 'ritmo', answers: {}, startedAt: Date.now(), seconds: 0, current: 1, checked: [] }) }, [d.draft, id, start])
  useEffect(() => void openTopic(id), [id])
  return d.draft ? <Practice g={g} d={d} draft={d.draft} /> : <div className="main" />
}

function Practice({ g, d, draft }: { g: Grammar; d: ReturnType<typeof useDraft>; draft: Draft }) {
  const navigate = useNavigate()
  const checked = draft.checked ?? [], n = draft.current ?? 1
  const q = g.exercises[n - 1], value = draft.answers[n] ?? '', done = checked.includes(n)
  const next = useRef<HTMLButtonElement>(null)
  const busy = useRef(false)
  useTicker(true, () => d.quiet((x) => { x.seconds += 1 }))
  useEffect(() => { if (done) next.current?.focus({ preventScroll: true }) }, [done, n])
  const check = () => { if (value.trim() && !done) d.patch((x) => ({ checked: [...(x.checked ?? []), n] })) }
  const mark = scoreGrammar([q], draft.answers)[0]
  const right = scoreGrammar(g.exercises.filter((x) => checked.includes(x.n)), draft.answers).filter((m) => m.points).length

  async function advance() {
    if (n < g.exercises.length) return d.patch(() => ({ current: n + 1 }))
    if (busy.current) return
    busy.current = true
    const x = d.close()
    if (!x) return
    const marks = scoreGrammar(g.exercises, x.answers), t = total(marks), now = Date.now()
    const a: Attempt = { id: crypto.randomUUID(), kind: 'grammar', ref: g.id, mode: 'ritmo', startedAt: x.startedAt, finishedAt: now, seconds: x.seconds, answers: x.answers, marks, score: t.score, max: t.max }
    await saveAttempt(a, marks.filter((m) => !m.points).map((m) => `g:${g.id}:${m.n}`))
    navigate(`/intento/${a.id}`, { replace: true })
  }
  return (
    <div className="main">
      <Bar title={g.title} sub={<span className="num">Ejercicio {n} de {g.exercises.length} · {right} de {checked.length} bien</span>} />
      <div className="stack" style={{ maxWidth: '44rem' }} data-select>
        <Meter value={checked.length / g.exercises.length} label="Ejercicios hechos" />
        <form className="card stack tight" key={n} onSubmit={(e) => { e.preventDefault(); check() }}>
          <Item q={q} value={value} done={done} onEnter={check} onChange={(v) => d.patch((x) => ({ answers: { ...x.answers, [n]: v } }))} />
          {done ? <Explain d={describeGrammar(g, q)} mark={mark} answers={draft.answers} flagRef={g.id} cardId={`g:${g.id}:${n}`} showGiven={q.type !== 'choice'} />
            : <div className="row"><button className="btn primary" disabled={!value.trim()}><Check />Comprobar</button></div>}
        </form>
        {done && <div className="row"><button ref={next} type="button" className="btn primary" onClick={() => void advance()}>{n < g.exercises.length ? 'Siguiente' : 'Ver el resultado'}<ArrowRight /></button></div>}
      </div>
      <SelectionBar />
    </div>
  )
}

export function GrammarReview({ attempt }: { attempt: Attempt }) {
  const g = useGrammar(attempt.ref)
  const [only, setOnly] = useState(attempt.score < attempt.max)
  const shown = g.exercises.filter((q) => !only || !attempt.marks.find((m: Mark) => m.n === q.n)?.points)
  return (
    <div className="main">
      <Bar title={g.title} sub={`Ejercicios · ${day(attempt.finishedAt)} · ${clock(attempt.seconds)}`}><Link className="btn" replace to={`/gramatica/tema/${g.id}/ejercicios`}><RotateCcw />Repetir</Link></Bar>
      <div className="stack" style={{ maxWidth: '44rem' }} data-select>
        <div className="card scorebox"><p><span className="big-n">{attempt.score}</span> de {attempt.max}</p><p className="soft">{attempt.score / attempt.max >= 0.85 ? 'Tema dominado (85 % o más).' : 'El tema se da por dominado a partir del 85 %.'}{attempt.score < attempt.max && ' Los fallos ya están en tu repaso.'}</p></div>
        {attempt.score < attempt.max && <div className="seg" role="group" aria-label="Qué ejercicios ver"><button type="button" aria-pressed={only} onClick={() => setOnly(true)}>Fallos</button><button type="button" aria-pressed={!only} onClick={() => setOnly(false)}>Todos</button></div>}
        {shown.map((q) => <div key={q.n} className="card stack tight"><span className="n">{q.n}</span><Item q={q} value={(attempt.answers as Answers)[q.n] ?? ''} done onChange={() => {}} onEnter={() => {}} /><Explain d={describeGrammar(g, q)} mark={attempt.marks.find((m) => m.n === q.n)} answers={attempt.answers} flagRef={g.id} cardId={`g:${g.id}:${q.n}`} showGiven={q.type !== 'choice'} /></div>)}
      </div>
      <SelectionBar />
    </div>
  )
}
