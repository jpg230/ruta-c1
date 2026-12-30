import { Fragment, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Eraser, ListChecks, Play, Text } from 'lucide-react'
import type { ExerciseOf, Turn, Speakers } from '../content/schema.ts'
import { countWords, questionsOf, scoreKeyword } from '../lib/scoring.ts'
import { index } from '../lib/content.ts'
import { Ico, Md } from '../ui/base.tsx'
import type { AudioCtl } from '../ui/audio.tsx'
import { isGood, markOf, type ExamCtx } from './ctx.ts'
import { describe, snippet } from './describe.ts'
import { Explain } from './explain.tsx'
import { LETTERS } from './info.ts'

// ---------------------------------------------------------------- Paneles

function Pane({ c, name, className, children, label }: { c: ExamCtx; name: string; className: string; children: ReactNode; label: string }) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const y = c.scroll.get(name), go = () => { if (ref.current) ref.current.scrollTop = y }
    go()
    // La tipografía cambia la altura del texto al terminar de cargar.
    if (y && document.fonts.status !== 'loaded') void document.fonts.ready.then(go)
  }, [name]) // eslint-disable-line
  return <section ref={ref} className={`pane ${className}`} aria-label={label} tabIndex={0} onScroll={(e) => c.scroll.set(name, e.currentTarget.scrollTop)}>{children}</section>
}

export function Split({ c, text, questions, docked, textLabel = 'Texto', qsLabel = 'Preguntas' }: { c: ExamCtx; text: ReactNode; questions?: ReactNode; docked?: boolean; textLabel?: string; qsLabel?: string }) {
  return (
    <>
      {questions && !docked ? (
        <div className="paneswitch"><div className="seg" role="group" aria-label="Qué ver">
          <button type="button" aria-pressed={c.tab === 'texto'} onClick={() => c.setTab('texto')}><Text />{textLabel}</button>
          <button type="button" aria-pressed={c.tab === 'preguntas'} onClick={() => c.setTab('preguntas')}><ListChecks />{qsLabel}</button>
        </div></div>
      ) : <div />}
      <div className={`split ${docked ? 'docked' : ''} ${questions ? '' : 'solo'}`} data-tab={c.tab}>
        <Pane c={c} name="text" className="text" label={textLabel}>{text}</Pane>
        {questions && <Pane c={c} name="qs" className="qs" label={qsLabel}><div className="stack">{questions}</div></Pane>}
      </div>
    </>
  )
}

/** Lleva a la vista la prueba de la pregunta actual. */
function showEvidence(c: ExamCtx, n: number) {
  c.setCurrent(n)
  c.setTab('texto')
  setTimeout(() => document.querySelector('.text mark.ev')?.scrollIntoView({ block: 'center' }), 60)
}

/** Párrafo con subrayados propios y, en la corrección, con la prueba resaltada. */
function Para({ c, k, text, as: Tag = 'p', className, evidence }: { c: ExamCtx; k: string; text: string; as?: 'p' | 'span'; className?: string; evidence?: string[] }) {
  type R = { start: number; end: number; ev?: boolean; h?: (typeof c.highlights)[number] }
  const quotes = evidence ?? (c.marks ? (questionsOf(c.ex).find((q) => q.n === c.current) as { evidence?: string[] } | undefined)?.evidence ?? [] : [])
  const ranges: R[] = [
    ...quotes.flatMap((e) => { const i = text.indexOf(e); return i < 0 ? [] : [{ start: i, end: i + e.length, ev: true }] }),
    ...c.highlights.filter((h) => h.key === k).map((h) => ({ start: h.start, end: Math.min(h.end, text.length), h })),
  ]
  const cuts = [...new Set([0, text.length, ...ranges.flatMap((r) => [r.start, r.end])])].sort((a, b) => a - b)
  return (
    <Tag data-p={k} className={className}>
      {cuts.slice(0, -1).map((from, i) => {
        const to = cuts[i + 1], part = text.slice(from, to)
        const ev = ranges.some((r) => r.ev && r.start <= from && r.end >= to), hl = ranges.find((r) => r.h && r.start <= from && r.end >= to)
        if (ev) return <mark key={from} className="ev">{part}</mark>
        if (hl) return <mark key={from} className="hl" title="Quitar el subrayado" onClick={() => c.unhighlight(hl.h!)}>{part}</mark>
        return <Fragment key={from}>{part}</Fragment>
      })}
    </Tag>
  )
}

// -------------------------------------------------------------- Preguntas

function Question({ c, n, children, stem, onEvidence, extra, showGiven }: { c: ExamCtx; n: number; stem?: ReactNode; children?: ReactNode; onEvidence?: () => void; extra?: ReactNode; showGiven?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const mark = markOf(c, n)
  const mounted = useRef(false)
  useEffect(() => {
    if (mounted.current && c.current === n) ref.current?.scrollIntoView({ block: 'nearest' })
    mounted.current = true
  }, [c.current, n])
  return (
    <div ref={ref} className={`q ${c.current === n ? 'now' : ''}`} id={`p${n}`} data-q={n} onClickCapture={() => { if (c.current !== n) c.setCurrent(n) }}>
      <div className="stem"><span className="n">{n}</span><div className="grow">{stem}</div></div>
      {children}
      {c.marks && (
        <Explain d={describe(c.ex, n)} mark={mark} answers={c.answers} ex={c.ex} flagRef={c.ex.id} cardId={`q:${c.ex.id}:${n}`} onEvidence={onEvidence} showGiven={showGiven}>{extra}</Explain>
      )}
    </div>
  )
}

function Options({ c, n, options, answer }: { c: ExamCtx; n: number; options: string[]; answer: string }) {
  const mine = c.answers[n], out = c.discarded[n] ?? []
  return (
    <div className="options" role="group" aria-label={`Opciones de la pregunta ${n}`} lang="en">
      {options.map((o, i) => {
        const l = LETTERS[i], state = c.marks ? (l === answer ? 'good' : l === mine ? 'wrong' : '') : `${l === mine ? 'on' : ''} ${out.includes(l) ? 'out' : ''}`
        return (
          <div key={l} className={`opt ${state}`}>
            <button type="button" className="pick" aria-pressed={l === mine} disabled={!!c.marks} onClick={() => c.set(n, l === mine ? '' : l)}><span className="l">{l}</span><span>{o}</span></button>
            {c.marks ? (l === answer ? <span className="res" lang="es">Correcta</span> : l === mine && <span className="res" lang="es">La tuya</span>)
              : <Ico className="discard" label={out.includes(l) ? `Recuperar ${l}` : `Descartar ${l}`} pressed={out.includes(l)} onClick={() => c.discard(n, l)}><Eraser /></Ico>}
          </div>
        )
      })}
    </div>
  )
}

function Letters({ c, n, letters, answer }: { c: ExamCtx; n: number; letters: string[]; answer: string }) {
  return (
    <div className="letters" role="group" aria-label={`Respuesta de la pregunta ${n}`}>
      {letters.map((l) => (
        <button type="button" key={l} aria-pressed={c.answers[n] === l} disabled={!!c.marks} className={c.marks ? (l === answer ? 'good' : l === c.answers[n] ? 'wrong' : '') : ''} onClick={() => c.set(n, c.answers[n] === l ? '' : l)}>{l}</button>
      ))}
    </div>
  )
}

const inputProps = { autoComplete: 'off', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false, lang: 'en' } as const
/** Intro pasa al siguiente hueco. */
function nextInput(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key !== 'Enter') return
  e.preventDefault()
  const all = [...document.querySelectorAll<HTMLInputElement>('.runner input[data-gap]')]
  all[all.indexOf(e.currentTarget) + 1]?.focus()
}

// ---------------------------------------------- Partes 1, 2 y 3: huecos

function Cloze({ c }: { c: ExamCtx & { ex: ExerciseOf<'rue1'> | ExerciseOf<'rue2'> | ExerciseOf<'rue3'> } }) {
  const { ex } = c
  const example = ex.part === 'rue1' ? ex.example.options[LETTERS.indexOf(ex.example.answer)] : ex.part === 'rue2' ? ex.example : ex.example.answer
  const around = (n: number) => <span className="en" lang="en">{snippet(describe(ex, n))}</span>
  const gap = (n: number) => {
    if (n === 0) return <span className="example"><span className="gapno">0</span>{example}{ex.part === 'rue3' && ` (${ex.example.stem.toUpperCase()})`}</span>
    const good = isGood(markOf(c, n)), mine = c.answers[n] ?? ''
    if (ex.part === 'rue1' || c.marks) {
      const shown = ex.part === 'rue1' ? (mine ? ex.questions[n - 1].options[LETTERS.indexOf(mine)] : '') : mine
      const right = describe(ex, n).correct.replace(/^[A-D]\. /, '').split(' / ')[0]
      return (
        <button type="button" className={`gapbtn ${c.current === n ? 'now' : ''} ${c.marks ? (good ? 'good' : 'wrong') : ''}`} aria-label={`Hueco ${n}${c.marks ? `, ${good ? 'correcto' : 'incorrecto'}: ${right}` : shown ? `: ${shown}` : ', sin responder'}`}
          onClick={() => { c.setCurrent(n); if (c.marks) c.setTab('preguntas') }}><b>{n}</b>{c.marks ? right : shown || '…'}</button>
      )
    }
    return (
      <span className="gapin"><b>{n}</b><input {...inputProps} data-gap={n} aria-label={`Hueco ${n}${ex.part === 'rue3' ? `, a partir de ${ex.questions[n - 1].stem}` : ''}`} enterKeyHint="next" value={mine} onFocus={() => c.setCurrent(n)} onKeyDown={nextInput} onChange={(e) => c.set(n, e.target.value)} />
        {ex.part === 'rue3' && <span className="stem">{ex.questions[n - 1].stem.toUpperCase()}</span>}</span>
    )
  }
  const text = (
    <article className="prose" lang="en">
      <h2>{ex.title}</h2>
      {ex.text.map((p, i) => <p key={i} style={{ lineHeight: 2.1 }}>{p.split(/\{\{(\d+)\}\}/).map((s, j) => <Fragment key={j}>{j % 2 ? gap(+s) : s}</Fragment>)}</p>)}
    </article>
  )
  if (ex.part === 'rue1') return <Split c={c} docked={!c.marks} text={text} questions={ex.questions.map((q) => <Question key={q.n} c={c} n={q.n} stem={c.marks ? around(q.n) : <span className="soft">Elige la palabra</span>} showGiven={false}><Options c={c} n={q.n} options={q.options} answer={q.answer} /></Question>)} />
  if (!c.marks) return <Split c={c} text={text} />
  return <Split c={c} text={text} questions={ex.questions.map((q) => <Question key={q.n} c={c} n={q.n} stem={<>{around(q.n)}{'stem' in q && <span className="key" lang="en"> {(q.stem as string).toUpperCase()}</span>}</>} />)} />
}

// ----------------------------------------------------------------- Parte 4

function Keywords({ c }: { c: ExamCtx & { ex: ExerciseOf<'rue4'> } }) {
  return (
    <Split c={c} text={
      <div className="stack" style={{ maxWidth: '46rem' }}>
        {c.ex.questions.map((q) => {
          const mine = c.answers[q.n] ?? '', words = countWords(mine), r = c.marks && scoreKeyword(q, mine)
          return (
            <Question key={q.n} c={c} n={q.n} stem={<span lang="en" className="en">{q.lead}</span>} extra={r && (
              <p className="soft">{r.problem === 'key' ? 'No aparece la palabra dada sin cambios, así que no puntúa.' : r.problem === 'length' ? `Has usado ${words} palabras y deben ser entre 3 y 6, así que no puntúa.`
                : r.points === 1 ? (r.first ? 'La primera mitad está bien; falla la segunda.' : 'La segunda mitad está bien; falla la primera.') : ''}</p>
            )}>
              <div className="kwt" lang="en" style={{ marginTop: '.6rem' }}>
                <p className="key">{q.key.toUpperCase()}</p>
                <p>{q.before} <input {...inputProps} data-gap={q.n} aria-label={`Respuesta ${q.n}, con la palabra ${q.key}`} enterKeyHint="next" disabled={!!c.marks} className={c.marks ? (isGood(markOf(c, q.n)) ? 'good-in' : 'wrong-in') : ''} value={mine} onFocus={() => c.setCurrent(q.n)} onKeyDown={nextInput} onChange={(e) => c.set(q.n, e.target.value)} /> {q.after}</p>
              </div>
              {!c.marks && <p className={`small ${words > 6 ? 'error' : 'soft'}`}>{words} {words === 1 ? 'palabra' : 'palabras'} (entre 3 y 6)</p>}
            </Question>
          )
        })}
      </div>
    } />
  )
}

// ------------------------------------------------------- Partes 5, 6, 7 y 8

function Reading({ c }: { c: ExamCtx & { ex: ExerciseOf<'rue5'> } }) {
  return <Split c={c}
    text={<article className="prose" lang="en" data-select><h2>{c.ex.title}</h2>{c.ex.text.map((p, i) => <Para key={i} c={c} k={`p${i}`} text={p} />)}</article>}
    questions={c.ex.questions.map((q) => <Question key={q.n} c={c} n={q.n} stem={<span lang="en">{q.stem}</span>} showGiven={false} onEvidence={() => showEvidence(c, q.n)}><Options c={c} n={q.n} options={q.options} answer={q.answer} /></Question>)} />
}

function Sections({ c }: { c: ExamCtx & { ex: ExerciseOf<'rue6'> | ExerciseOf<'rue8'> } }) {
  const { ex } = c
  return <Split c={c}
    text={<article className="prose" lang="en" data-select><h2>{ex.title}</h2>{ex.sections.map((s) => <section key={s.id} className="stack tight"><h3 className="sec">{s.id}{s.title && `  ${s.title}`}</h3>{s.body.split('\n').filter(Boolean).map((p, i) => <Para key={i} c={c} k={`${s.id}${i}`} text={p} />)}</section>)}</article>}
    questions={<>{ex.part === 'rue8' && <h2 lang="en">{ex.lead}…</h2>}{ex.questions.map((q) => (
      <Question key={q.n} c={c} n={q.n} stem={<span lang="en">{q.stem}</span>} showGiven={false} onEvidence={() => showEvidence(c, q.n)}><Letters c={c} n={q.n} letters={ex.sections.map((s) => s.id)} answer={q.answer} /></Question>
    ))}</>} />
}

function Gapped({ c }: { c: ExamCtx & { ex: ExerciseOf<'rue7'> } }) {
  const { ex } = c
  const body = (l?: string) => ex.options.find((o) => o.id === l)?.body
  const choose = (l: string) => {
    const other = ex.questions.find((q) => c.answers[q.n] === l)
    if (other && other.n !== c.current) c.set(other.n, '')
    c.set(c.current, other?.n === c.current ? '' : l)
    c.setTab('texto')
  }
  const text = (
    <article className="prose" lang="en" data-select>
      <h2>{ex.title}</h2>
      {ex.text.map((p, i) => {
        if (typeof p === 'string') return <Para key={i} c={c} k={`p${i}`} text={p} />
        const mine = c.answers[p], q = ex.questions[p - 1], good = mine === q.answer
        const shown = c.marks ? q.answer : mine
        return c.marks
          ? <div key={i} className={`slot full ${good ? 'good' : 'wrong'} ${c.current === p ? 'now' : ''}`}><b>{p} · {q.answer}</b><Para as="span" c={c} k={`o${q.answer}`} text={body(q.answer)!} /></div>
          : <button key={i} type="button" className={`slot ${shown ? 'full' : ''} ${c.current === p ? 'now' : ''}`} onClick={() => { c.setCurrent(p); c.setTab('preguntas') }}><b>{p}{mine && ` · ${mine}`}</b>{body(shown) ?? <span className="soft small" lang="es">Elegir párrafo</span>}</button>
      })}
    </article>
  )
  return <Split c={c} text={text} qsLabel={c.marks ? 'Preguntas' : 'Párrafos'} questions={c.marks ? (
    <>
      {ex.questions.map((q) => <Question key={q.n} c={c} n={q.n} showGiven={false} stem={<>Hueco {q.n}: párrafo {q.answer}{c.answers[q.n] && c.answers[q.n] !== q.answer && <span className="soft"> (pusiste {c.answers[q.n]})</span>}</>} onEvidence={() => showEvidence(c, q.n)} />)}
      <p className="notice"><Md>{ex.spare}</Md></p>
    </>
  ) : (
    <>
      <div className="letters" role="group" aria-label="Hueco que estás rellenando">{ex.questions.map((q) => <button type="button" key={q.n} aria-pressed={c.current === q.n} onClick={() => c.setCurrent(q.n)} aria-label={`Hueco ${q.n}${c.answers[q.n] ? `, párrafo ${c.answers[q.n]}` : ''}`}>{q.n}{c.answers[q.n]}</button>)}</div>
      {ex.options.map((o) => {
        const at = ex.questions.find((q) => c.answers[q.n] === o.id)?.n
        return <button type="button" lang="en" key={o.id} className={`para ${at === c.current ? 'on' : ''} ${at ? 'used' : ''}`} aria-pressed={at === c.current} onClick={() => choose(o.id)}><strong className="n">{o.id}</strong> {at && <span className="tag" lang="es">en el hueco {at}</span>} {o.body}</button>
      })}
    </>
  )} />
}

// --------------------------------------------------------------- Listening

function Transcript({ c, audio, script, speakers, ctl }: { c: ExamCtx; audio: string; script: Turn[]; speakers: Speakers; ctl: AudioCtl }) {
  const starts = index.audio[audio]?.turns ?? []
  const now = ctl.id === audio && (ctl.playing || ctl.time > 0) ? starts.findLastIndex((s) => s <= ctl.time + 0.15) : -1
  const third = now < 0 ? 0 : Math.floor((3 * (ctl.time - starts[now])) / ((starts[now + 1] ?? index.audio[audio].seconds) - starts[now]))
  const active = useRef<HTMLDivElement>(null)
  // Dentro del guion que acompaña a la escucha, lo que suena se mantiene a la vista sin mover el resto de la página.
  useEffect(() => {
    const box = active.current?.closest<HTMLElement>('.script')
    if (!box || !ctl.playing) return
    const el = active.current!, tall = el.offsetHeight > box.clientHeight - 60
    box.scrollTop = el.offsetTop - 48 + (tall ? Math.max(0, (third / 3) * el.offsetHeight - box.clientHeight * 0.1) : 0)
  }, [now, third]) // eslint-disable-line
  return <>{script.map((t, i) => (
    <div className={`turn ${i === now ? 'now' : ''}`} ref={i === now ? active : undefined} key={i}>
      <Ico label="Escuchar desde aquí" disabled={!starts.length} onClick={() => void ctl.play(audio, starts[i])}><Play /></Ico>
      <div style={{ paddingTop: '.55rem' }}><span className="who">{speakers[t.s].name}</span><Para c={c} k={`t${audio}${i}`} text={t.t} /></div>
    </div>
  ))}</>
}

/** Preguntas y, si se ha pedido, el guion al lado (en el móvil, encima). */
function Along({ c, ctl, track, children }: { c: ExamCtx; ctl: AudioCtl; track: { audio: string; script: Turn[]; speakers: Speakers }; children: ReactNode }) {
  if (!c.script?.open.includes(track.audio)) return <>{children}</>
  return (
    <div className="along">
      <div className="script" role="region" aria-label="Guion" tabIndex={0} data-select>
        <p className="small soft">Con el guion a la vista, este intento no contará en tu nivel estimado.</p>
        <div className="stack tight" lang="en"><Transcript c={c} audio={track.audio} script={track.script} speakers={track.speakers} ctl={ctl} /></div>
      </div>
      <div className="stack">{children}</div>
    </div>
  )
}

/** Reproduce el turno que contiene la prueba. */
function playEvidence(ctl: AudioCtl, audio: string, script: Turn[], evidence: string[]) {
  const starts = index.audio[audio]?.turns ?? []
  const i = script.findIndex((t) => evidence.some((e) => t.t.includes(e)))
  if (i >= 0 && starts.length) void ctl.play(audio, starts[i], starts[i + 1])
}

function Listening({ c, ctl, player }: { c: ExamCtx & { ex: ExerciseOf<'lis1'> | ExerciseOf<'lis2'> | ExerciseOf<'lis3'> | ExerciseOf<'lis4'> }; ctl: AudioCtl; player: (audio: string) => ReactNode }) {
  const { ex } = c
  const tracks = ex.part === 'lis1' ? ex.extracts : [ex]
  const evidence = (n: number) => () => {
    showEvidence(c, n)
    const q = questionsOf(ex).find((x) => x.n === n) as unknown as { evidence: string[] }
    const t = tracks.find((x) => x.script.some((s) => q.evidence.some((e) => s.t.includes(e))))
    if (t) playEvidence(ctl, t.audio, t.script, q.evidence)
  }
  const questions = ex.part === 'lis1' ? ex.extracts.map((e, i) => (
    <section key={e.audio} className="stack tight" id={`ex${i}`}>
      <h2>Extracto {i + 1}</h2><p lang="en" className="en">{e.context}</p>
      {player(e.audio)}
      <Along c={c} ctl={ctl} track={e}>{e.questions.map((q) => <Question key={q.n} c={c} n={q.n} stem={<span lang="en">{q.stem}</span>} showGiven={false} onEvidence={evidence(q.n)}><Options c={c} n={q.n} options={q.options} answer={q.answer} /></Question>)}</Along>
    </section>
  )) : (
    <>
      <p lang="en" className="en">{ex.intro}</p>
      {player(ex.audio)}
      <Along c={c} ctl={ctl} track={ex}>
      {ex.part === 'lis2' && <><h2 lang="en">{ex.heading}</h2>{ex.questions.map((q) => (
        <Question key={q.n} c={c} n={q.n} onEvidence={evidence(q.n)} stem={<span lang="en" className="kwt" style={{ fontWeight: 400 }}>{q.before} <input {...inputProps} style={{ width: 'min(100%, 14rem)' }} data-gap={q.n} aria-label={`Respuesta ${q.n}`} enterKeyHint="next" disabled={!!c.marks} className={c.marks ? (isGood(markOf(c, q.n)) ? 'good-in' : 'wrong-in') : ''} value={c.answers[q.n] ?? ''} onFocus={() => c.setCurrent(q.n)} onKeyDown={nextInput} onChange={(e) => c.set(q.n, e.target.value)} /> {q.after}</span>} />
      ))}</>}
      {ex.part === 'lis3' && ex.questions.map((q) => <Question key={q.n} c={c} n={q.n} stem={<span lang="en">{q.stem}</span>} showGiven={false} onEvidence={evidence(q.n)}><Options c={c} n={q.n} options={q.options} answer={q.answer} /></Question>)}
      {ex.part === 'lis4' && <div className="twotasks">{ex.tasks.map((t, k) => (
        <section key={k} className="stack tight">
          <h2>Tarea {k + 1}</h2><p lang="en" className="en">{t.title}</p>
          <ol className="card key8" lang="en">{t.options.map((o, j) => <li key={o}><b>{LETTERS[j]}</b> {o}</li>)}</ol>
          {ex.questions.slice(k * 5, k * 5 + 5).map((q, i) => (
            <Question key={q.n} c={c} n={q.n} onEvidence={evidence(q.n)} stem={<span lang="en">Speaker {i + 1}</span>}>
              <select className={`field ${c.marks ? (isGood(markOf(c, q.n)) ? 'good-in' : 'wrong-in') : ''}`} style={{ marginTop: '.5rem' }} lang="en" aria-label={`Hablante ${i + 1}, tarea ${k + 1}`} value={c.answers[q.n] ?? ''} disabled={!!c.marks} onFocus={() => c.setCurrent(q.n)} onChange={(e) => c.set(q.n, e.target.value)}>
                <option value="">—</option>
                {t.options.map((o, j) => { const used = ex.questions.slice(k * 5, k * 5 + 5).find((x) => x.n !== q.n && c.answers[x.n] === LETTERS[j]); return <option key={j} value={LETTERS[j]}>{LETTERS[j]}. {o}{used ? ` (Speaker ${((used.n - 1) % 5) + 1})` : ''}</option> })}
              </select>
            </Question>
          ))}
        </section>
      ))}</div>}
      </Along>
    </>
  )
  if (!c.marks) return <Split c={c} text={<div className="stack" style={{ maxWidth: ex.part === 'lis4' || c.script?.open.length ? '76rem' : '46rem' }}>{questions}</div>} />
  return <Split c={c} textLabel="Transcripción" questions={questions} text={<div className="stack" lang="en" data-select>{tracks.map((t, i) => <section key={t.audio} className="stack tight">{tracks.length > 1 && <h2 lang="es">Extracto {i + 1}</h2>}<Transcript c={c} audio={t.audio} script={t.script} speakers={t.speakers} ctl={ctl} /></section>)}</div>} />
}

export function ExamView({ c, ctl, player }: { c: ExamCtx; ctl: AudioCtl; player: (audio: string) => ReactNode }) {
  switch (c.ex.part) {
    case 'rue1': case 'rue2': case 'rue3': return <Cloze c={c as never} />
    case 'rue4': return <Keywords c={c as never} />
    case 'rue5': return <Reading c={c as never} />
    case 'rue6': case 'rue8': return <Sections c={c as never} />
    case 'rue7': return <Gapped c={c as never} />
    default: return <Listening c={c as never} ctl={ctl} player={player} />
  }
}
