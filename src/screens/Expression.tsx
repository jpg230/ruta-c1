import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, ClipboardCheck, ExternalLink, Mic, Pause, PencilLine, Play, Plus, RotateCcw, Square, Timer } from 'lucide-react'
import { index, useSpeaking, useWriting } from '../lib/content.ts'
import { db } from '../lib/db.ts'
import { useTicker } from '../lib/draft.ts'
import { countRunning } from '../lib/scoring.ts'
import { parseMarks, writingPrompt } from '../lib/claude.ts'
import type { Speaking, Writing } from '../content/schema.ts'
import type { WritingEntry } from '../lib/types.ts'
import { Bar, clock, day, Ico, Md, notify, useClaude } from '../ui/base.tsx'
import { SelectionBar } from '../ui/words.tsx'
import { Estimate, ESTIMATE_NOTE } from './AttemptView.tsx'

export const TYPES: Record<Writing['type'], string> = { essay: 'Ensayo', letter: 'Carta o correo', proposal: 'Propuesta', report: 'Informe', review: 'Reseña' }
export const marksTotal = (w: WritingEntry) => (w.marks ? w.marks.C + w.marks.CA + w.marks.O + w.marks.L : 0)

const PLURAL: Record<Writing['type'], string> = { essay: 'Ensayos', letter: 'Cartas y correos', proposal: 'Propuestas', report: 'Informes', review: 'Reseñas' }

export function ExpressionHome() {
  const mine = useLiveQuery(() => db.writings.toArray(), [])
  const status = (id: string) => {
    const all = (mine ?? []).filter((e) => e.taskId === id && e.text.trim()).sort((a, b) => b.updatedAt - a.updatedAt)
    const marked = all.find((e) => e.marks)
    return marked ? `${String(marksTotal(marked)).replace('.', ',')}/20` : all.length ? 'Empezada' : ''
  }
  const groups = (Object.keys(PLURAL) as Writing['type'][]).map((t) => [t, index.writing.filter((w) => w.type === t)] as const).filter(([, l]) => l.length)
  return (
    <div className="main">
      <Bar title={index.speaking.length ? 'Writing y Speaking' : 'Writing'} />
      <div className="stack">
        {groups.length > 0 && <section className="stack"><div><h2>Writing</h2><p className="soft small">Todas las tareas llevan guion, expresiones{index.writing.every((w) => w.model) ? ' y un modelo comentado' : ''}. En el examen haces un ensayo y eliges uno de los otros textos.</p></div>
          {groups.map(([t, list]) => <section key={t} className="stack tight"><h3>{PLURAL[t]} <span className="soft small">· parte {list[0].part}</span></h3><ul className="list">{list.map((w) => <li key={w.id}><Link className="entry" to={`/writing/${w.id}`}><PencilLine /><span className="grow"><strong lang="en">{w.title}</strong></span>{status(w.id) && <span className="soft small num">{status(w.id)}</span>}<ChevronRight className="chev" /></Link></li>)}</ul></section>)}</section>}
        {index.speaking.length > 0 && <section className="stack tight"><h2>Speaking</h2><p className="soft small">Cada juego tiene las cuatro partes del examen, con sus tiempos y respuestas modelo.</p><ul className="list">{index.speaking.map((s) => <li key={s.id}><Link className="entry" to={`/speaking/${s.id}`}><Mic /><span className="grow"><strong lang="en">{s.title}</strong></span><ChevronRight className="chev" /></Link></li>)}</ul></section>}
      </div>
    </div>
  )
}

const CRITERIA = [
  { key: 'C', name: 'Content', es: 'Contenido', items: ['He tratado todos los puntos que pide la tarea.', 'Todo lo que cuento viene a cuento: no hay relleno.', 'Quien lo lea queda informado sin tener que preguntar nada.'] },
  { key: 'CA', name: 'Communicative Achievement', es: 'Eficacia comunicativa', items: ['El texto tiene la forma que corresponde (ensayo, carta, informe…).', 'El registro es el adecuado y no cambia a mitad.', 'Mantengo el interés y expongo ideas complejas con claridad.'] },
  { key: 'O', name: 'Organisation', es: 'Organización', items: ['Cada párrafo desarrolla una idea.', 'Uso conectores variados y no repito siempre los mismos.', 'Se entiende a qué se refiere cada pronombre.'] },
  { key: 'L', name: 'Language', es: 'Lengua', items: ['Hay vocabulario preciso y alguna expresión menos común bien usada.', 'Combino estructuras simples y complejas (inversión, condicionales, pasiva).', 'He revisado tiempos, artículos, preposiciones y ortografía.', 'Tengo entre 220 y 260 palabras.'] },
] as const

export function WritingScreen() {
  const { id = '' } = useParams()
  const w = useWriting(id)
  const entries = useLiveQuery(() => db.writings.where('taskId').equals(id).reverse().sortBy('createdAt'), [id])
  const [open, setOpen] = useState<string | null>(null)
  if (!entries) return <div className="main" />
  const entry = entries.find((e) => e.id === open) ?? entries[0]
  return <WritingTask key={entry?.id ?? 'new'} w={w} entry={entry} entries={entries} open={setOpen} />
}

function WritingTask({ w, entry, entries, open }: { w: Writing; entry?: WritingEntry; entries: WritingEntry[]; open: (id: string) => void }) {
  const claude = useClaude()
  const [text, setText] = useState(entry?.text ?? '')
  const [timing, setTiming] = useState(false)
  const [reply, setReply] = useState(''), [problem, setProblem] = useState('')
  const [tab, setTab] = useState<'guion' | 'frases' | 'modelo' | 'lista'>('guion')
  const live = useRef<WritingEntry>(entry ?? { id: crypto.randomUUID(), taskId: w.id, text: '', seconds: 0, createdAt: Date.now(), updatedAt: Date.now() })
  const [seconds, setSeconds] = useState(live.current.seconds)
  const dirty = useRef(false), timer = useRef(0)
  const flush = () => { clearTimeout(timer.current); timer.current = 0; if (dirty.current) { dirty.current = false; void db.writings.put({ ...live.current }) } }
  const save = (p: Partial<WritingEntry>, now = false) => {
    live.current = { ...live.current, ...p, updatedAt: Date.now() }
    dirty.current = true
    if (now) flush(); else if (!timer.current) timer.current = window.setTimeout(flush, 500)
  }
  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', hide); addEventListener('pagehide', flush)
    return () => { flush(); document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', flush) }
  }, []) // eslint-disable-line
  useTicker(timing, () => { setSeconds((s) => s + 1); save({ seconds: live.current.seconds + 1 }) })
  const words = countRunning(text)
  const checks = entry?.checks ?? []
  const limit = 45 * 60

  return (
    <div className="main">
      <Bar title={w.title} sub={`Writing, parte ${w.part} · ${TYPES[w.type]}`} />
      <div className="writer">
        <div className="stack" data-select>
          <section className="card stack en" lang="en" aria-label="Enunciado">
            {w.task.map((t, i) => <p key={i}>{t}</p>)}
            {w.notes && <div className="exs"><p><strong>{w.notes.title}</strong></p><ul>{w.notes.points.map((x) => <li key={x}>• {x}</li>)}</ul><p className="small">Some opinions expressed in the discussion:</p>{w.notes.opinions.map((x) => <p key={x} className="small"><em>{x}</em></p>)}</div>}
            <p>{w.instruction}</p>
          </section>
          <div className="filters" role="group" aria-label="Ayudas">
            {([['guion', 'Guion'], ['frases', 'Expresiones'], ...(w.model ? [['modelo', 'Modelo'] as const] : []), ['lista', 'Autoevaluación']] as const).map(([k, n]) => <button key={k} type="button" className={`btn ${tab === k ? 'primary' : ''}`} aria-pressed={tab === k} onClick={() => setTab(k)}>{n}</button>)}
          </div>
          {tab === 'guion' && <ol className="stack">{w.plan.map((p, i) => <li key={i}><h3>{p.title}</h3><p><Md>{p.text}</Md></p></li>)}</ol>}
          {tab === 'frases' && <div className="stack">{w.phrases.map((p) => <section key={p.use}><h3>{p.use}</h3><ul className="exs en" lang="en">{p.items.map((x) => <li key={x}>{x}</li>)}</ul></section>)}</div>}
          {tab === 'modelo' && w.model && <Model w={w} />}
          {tab === 'lista' && <div className="stack">{CRITERIA.map((c) => <fieldset key={c.key} style={{ border: 0, padding: 0, margin: 0 }}><legend><strong lang="en">{c.name}</strong> <span className="soft">({c.es})</span></legend>{c.items.map((t, i) => { const k = `${c.key}${i}`; return <label key={k} className="row" style={{ minHeight: 44, flexWrap: 'nowrap' }}><input type="checkbox" style={{ width: 20, height: 20, flex: 'none', accentColor: 'var(--brand)' }} checked={checks.includes(k)} onChange={(e) => save({ checks: e.target.checked ? [...checks, k] : checks.filter((x) => x !== k) }, true)} /><span>{t}</span></label> })}</fieldset>)}</div>}
        </div>
        <div className="stack editor">
          <div className="row">
            <span className={`tag num ${words >= 220 && words <= 260 ? 'ok' : ''}`} aria-live="off">{words} palabras</span><span className="soft small">de 220 a 260</span><span className="grow" />
            <span className={`num ${seconds > limit ? 'error' : ''}`}>{clock(seconds)}</span>
            <Ico label={timing ? 'Parar el cronómetro' : 'Poner en marcha el cronómetro (45 minutos por texto)'} pressed={timing} onClick={() => setTiming(!timing)}>{timing ? <Pause /> : <Timer />}</Ico>
          </div>
          <textarea className="field en" rows={16} lang="en" spellCheck={false} value={text} aria-label="Tu texto" placeholder="Write your answer here" onChange={(e) => { setText(e.target.value); save({ text: e.target.value }) }} />
          <div className="row">
            <button type="button" className="btn primary" disabled={words < 30} onClick={() => { flush(); void claude.send(writingPrompt(w, text, words)) }}><ExternalLink />Corregir con Claude</button>
            {entry && <button type="button" className="btn quiet" onClick={async () => { flush(); const now = Date.now(), id = crypto.randomUUID(); await db.writings.add({ id, taskId: w.id, text: '', seconds: 0, createdAt: now, updatedAt: now }); open(id) }}><Plus />Nueva versión</button>}
          </div>
          {entry?.marks && <Result entry={entry} />}
          <details open={!!text && !entry?.marks}><summary>{entry?.marks ? 'Pegar otra corrección' : 'Pegar la corrección'}</summary>
            <div className="stack tight">
              <p className="soft small">Copia la respuesta entera de Claude y pégala aquí. La app lee la última línea, la que empieza por NOTAS.</p>
              <textarea className="field" rows={5} value={reply} aria-label="Respuesta de Claude" onChange={(e) => { setReply(e.target.value); setProblem('') }} />
              {problem && <p className="error">{problem}</p>}
              <button type="button" className="btn" style={{ justifySelf: 'start' }} disabled={!reply.trim()} onClick={() => {
                const marks = parseMarks(reply)
                if (!marks) return setProblem('No encuentro la línea de notas. Debe tener este formato: NOTAS: C=4; CA=3; O=4; L=3')
                save({ marks, feedback: reply.trim() }, true); setReply(''); notify('Corrección guardada en tu progreso.')
              }}><ClipboardCheck />Guardar la corrección</button>
            </div>
          </details>
          {entries.length > 1 && <section className="stack tight"><h2>Tus versiones</h2><ul className="list">{entries.map((e) => <li key={e.id}><button type="button" className="entry" aria-current={e.id === entry?.id} onClick={() => { flush(); open(e.id) }}><span className="grow">{day(e.createdAt)}<br /><span className="soft small">{countRunning(e.text)} palabras</span></span>{e.marks && <span className="num">{marksTotal(e)}/20</span>}</button></li>)}</ul></section>}
        </div>
      </div>
      {claude.fallback}
      <SelectionBar />
    </div>
  )
}

function Result({ entry }: { entry: WritingEntry }) {
  const t = marksTotal(entry)
  return <section className="card stack tight">
    <h2>Corrección</h2>
    <dl className="pair" style={{ gridTemplateColumns: 'repeat(4, auto)', justifyContent: 'start', gap: '.25rem 1.2rem' }}>{CRITERIA.map((c) => <div key={c.key}><dt className="soft small" title={c.es}>{c.es.split(' ')[0]}</dt><dd className="num"><strong>{String(entry.marks![c.key]).replace('.', ',')}</strong>/5</dd></div>)}</dl>
    <p><Estimate skill="writing" fraction={t / 20} />. <span className="soft small">{ESTIMATE_NOTE} Además, la nota la pone una IA y no un examinador.</span></p>
    <details><summary>Ver la corrección completa</summary><div style={{ whiteSpace: 'pre-wrap' }}>{entry.feedback}</div></details>
  </section>
}

function Model({ w }: { w: Writing }) {
  const m = w.model!
  const heading = (t: string) => w.type !== 'letter' && w.type !== 'essay' && t.length < 80 && !/[.!?,:]$/.test(t)
  const parts = (t: string) => {
    const hits = m.comments.map((c, i) => ({ i, at: t.indexOf(c.quote), len: c.quote.length })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)
    const out: React.ReactNode[] = []
    let at = 0
    for (const h of hits) { if (h.at < at) continue; out.push(t.slice(at, h.at), <mark key={h.i} className="ev">{t.slice(h.at, h.at + h.len)}<sup className="n"> {h.i + 1}</sup></mark>); at = h.at + h.len }
    return [...out, t.slice(at)]
  }
  return <div className="stack"><p className="soft small">Escribe antes tu versión: te servirá más.</p><div className="prose" lang="en">{m.text.map((t, i) => <p key={i}>{heading(t) ? <strong>{parts(t)}</strong> : parts(t)}</p>)}</div><ol className="stack tight">{m.comments.map((c, i) => <li key={i}><span className="n">{i + 1}</span> <Md>{c.note}</Md></li>)}</ol></div>
}

// --------------------------------------------------------------- Speaking

export function SpeakingScreen() {
  const { id = '' } = useParams()
  const s = useSpeaking(id)
  const [part, setPart] = useState(1)
  return (
    <div className="main">
      <Bar title={s.title} sub="Speaking" />
      <div className="stack" style={{ maxWidth: '52rem' }} data-select>
        <div className="seg" role="group" aria-label="Parte" style={{ justifySelf: 'start' }}>{[1, 2, 3, 4].map((p) => <button key={p} type="button" aria-pressed={part === p} onClick={() => setPart(p)}>Parte {p}</button>)}</div>
        <SpeakingPart key={part} s={s} part={part} />
        <Recorder key={`r${part}`} />
        <details><summary>Expresiones útiles</summary><div className="stack">{s.phrases.map((p) => <section key={p.use}><h3>{p.use}</h3><ul className="exs en" lang="en">{p.items.map((x) => <li key={x}>{x}</li>)}</ul></section>)}</div></details>
      </div>
      <SelectionBar />
    </div>
  )
}

function SpeakingPart({ s, part }: { s: Speaking; part: number }) {
  const [turn, setTurn] = useState(0)
  if (part === 1) return <><p>Entrevista. Dos minutos entre los dos candidatos: respuestas de dos o tres frases, con algún detalle.</p><Countdown steps={[['Entrevista', 120]]} /><ul className="exs en" lang="en">{s.part1.questions.map((q) => <li key={q}>{q}</li>)}</ul><ModelAnswer q={s.part1.model.q} a={s.part1.model.a} /></>
  if (part === 2) {
    const t = s.part2[turn]
    return <>
      <p>Turno largo. Eliges dos fotografías y hablas un minuto; después, el otro candidato responde a una pregunta en unos 30 segundos.</p>
      <div className="seg" role="group" aria-label="Candidato" style={{ justifySelf: 'start' }}>{s.part2.map((_, i) => <button key={i} type="button" aria-pressed={turn === i} onClick={() => setTurn(i)}>Candidato {'AB'[i]}</button>)}</div>
      <div className="card en" lang="en"><p>{t.instruction}</p><ul style={{ marginTop: '.5rem' }}>{t.prompts.map((p) => <li key={p}><strong>• {p}</strong></li>)}</ul></div>
      <div className="photos">{t.photos.map((p) => <figure key={p.file}><img src={`${import.meta.env.BASE_URL}photos/${p.file}`} alt={p.alt} loading="lazy" /><figcaption>Foto: <a href={p.source} target="_blank" rel="noopener noreferrer">{p.author}</a>, {p.license}</figcaption></figure>)}</div>
      <Countdown key={turn} steps={[['Tu turno', 60], ['Respuesta del otro candidato', 30]]} />
      <p className="card en" lang="en"><span className="soft small" lang="es">Pregunta para el otro candidato</span><br />{t.followUp}</p>
      <ModelAnswer key={`m${turn}`} a={t.model} more={t.followUpModel} />
    </>
  }
  if (part === 3) return <><p>Tarea colaborativa. Quince segundos para leer, dos minutos de conversación y uno para decidir. Si practicas sin pareja, defiende las dos posturas.</p><Countdown steps={[['Lectura', 15], ['Conversación', 120], ['Decisión', 60]]} /><div className="card stack en" lang="en"><p>{s.part3.instruction}</p><p><strong>{s.part3.question}</strong></p><ul className="filters">{s.part3.prompts.map((p) => <li key={p} className="card" style={{ padding: '.5rem .8rem' }}>{p}</li>)}</ul></div><p className="card en" lang="en"><span className="soft small" lang="es">Para el último minuto</span><br />{s.part3.decision}</p><details><summary>Ver una conversación modelo</summary><div className="stack tight en" lang="en">{s.part3.model.map((t, i) => <p key={i}><b>{t.who}:</b> {t.t}</p>)}</div></details></>
  return <><p>Debate sobre el tema de la parte 3. Unos cinco minutos: razona, pon ejemplos y contesta a lo que diga el otro.</p><Countdown steps={[['Debate', 300]]} /><ul className="exs en" lang="en">{s.part4.questions.map((q) => <li key={q}>{q}</li>)}</ul><ModelAnswer q={s.part4.model.q} a={s.part4.model.a} /></>
}
function ModelAnswer({ q, a, more }: { q?: string; a: string; more?: string }) {
  return <details><summary>Ver una respuesta modelo</summary><div className="stack tight en" lang="en">{q && <p><strong>{q}</strong></p>}<p>{a}</p>{more && <p><span className="soft small" lang="es">Respuesta del otro candidato: </span>{more}</p>}</div></details>
}

function Countdown({ steps }: { steps: [string, number][] }) {
  const [i, setI] = useState(0), [left, setLeft] = useState(steps[0][1]), [on, setOn] = useState(false)
  useEffect(() => {
    if (!on) return
    const end = Date.now() + left * 1000
    const t = setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(s)
      if (s === 0) { clearInterval(t); setOn(false); navigator.vibrate?.(200); if (i + 1 < steps.length) { setI(i + 1); setLeft(steps[i + 1][1]); notify(`Ahora: ${steps[i + 1][0].toLowerCase()}.`) } else notify('Tiempo.') }
    }, 200)
    return () => clearInterval(t)
  }, [on, i]) // eslint-disable-line
  return <div className="card row"><span className="grow"><span className="soft small">{steps[i][0]}</span><br /><span className="clock" role="timer">{clock(left)}</span></span>
    <Ico label="Reiniciar" onClick={() => { setOn(false); setI(0); setLeft(steps[0][1]) }}><RotateCcw /></Ico>
    <button type="button" className="btn primary" disabled={left === 0} onClick={() => setOn(!on)}>{on ? <><Pause />Pausar</> : <><Play />Empezar</>}</button></div>
}

function Recorder() {
  const [state, setState] = useState<'idle' | 'on' | 'error'>('idle')
  const [url, setUrl] = useState('')
  const rec = useRef<MediaRecorder | null>(null), last = useRef('')
  useEffect(() => () => { if (rec.current?.state === 'recording') rec.current.stop(); rec.current?.stream.getTracks().forEach((t) => t.stop()); URL.revokeObjectURL(last.current) }, [])
  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices) return <p className="soft">Este navegador no permite grabar.</p>
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(stream), chunks: Blob[] = []
      r.ondataavailable = (e) => chunks.push(e.data)
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); URL.revokeObjectURL(last.current); last.current = URL.createObjectURL(new Blob(chunks, { type: r.mimeType })); setUrl(last.current); setState('idle') }
      rec.current = r; r.start(); setState('on')
    } catch { setState('error') }
  }
  return <section className="card stack tight">
    <div className="row"><button type="button" className={`btn ${state === 'on' ? 'danger' : ''}`} onClick={() => (state === 'on' ? rec.current!.stop() : void start())}>{state === 'on' ? <><Square />Parar</> : <><Mic />{url ? 'Grabar otra vez' : 'Grabarme'}</>}</button>{state === 'on' && <span role="status">Grabando…</span>}</div>
    {url && state !== 'on' && <><audio controls src={url} style={{ width: '100%' }} /><a href={url} download="speaking" className="btn quiet" style={{ justifySelf: 'start' }}>Guardar en el dispositivo</a></>}
    {state === 'error' && <p className="error">No hay permiso para usar el micrófono. Actívalo en los ajustes del navegador.</p>}
    <p className="soft small">La grabación no sale de tu dispositivo ni se sube a ningún sitio. Se borra al cambiar de parte o salir.</p>
  </section>
}
