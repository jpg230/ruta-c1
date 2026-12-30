import { use, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Play, Trash2, Volume2 } from 'lucide-react'
import { db, gradeCard, toggleCard } from '../lib/db.ts'
import { exerciseInfo, index, loadExercise, familyForms, loadConfusables, loadFamilies, loadGrammar, loadPhrasals, loadTerms, loadVerbs, TERM_LISTS, topicInfo, type TermList } from '../lib/content.ts'
import { canSpeak, speak } from '../lib/audio.ts'
import { interval, preview, type Grade } from '../lib/srs.ts'
import { matches, PARTS, scoreExercise, scoreGrammar } from '../lib/scoring.ts'
import type { Card } from '../lib/types.ts'
import type { Exercise, Grammar, Phrasal, Verb } from '../content/schema.ts'
import { describe, describeGrammar, type Described } from '../exam/describe.ts'
import { LETTERS } from '../exam/info.ts'
import { Bar, Ico, Md } from '../ui/base.tsx'
import { useAudio } from '../ui/audio.tsx'

/** Tarjetas pendientes; se recalcula cada minuto. */
export function useDue(): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t) }, [])
  return useLiveQuery(() => db.cards.where('memory.due').belowOrEqual(now + 1000).filter((c) => !c.deleted).count(), [now]) ?? 0
}

type Face =
  | { type: 'question'; d: Described; label: string; link: string; ex?: Exercise; check: (a: string) => boolean }
  | { type: 'verb'; v: Verb } | { type: 'phrasal'; p: Phrasal } | { type: 'word' } | { type: 'gone' }
  /** Entrada de las demás listas: se completa la frase de ejemplo. */
  | { type: 'gap'; title: string; sub: string; prompt: string; en?: boolean; help?: string; example: string; answers: string[]; full: string; note?: string }

const bold = (s: string) => [...s.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1]).join(' ')
const blank = (s: string) => s.replace(/\*\*[^*]+\*\*/g, '_____')
async function faceOf(id: string): Promise<Face> {
  const [kind, ref, n] = id.split(':')
  if (kind === 'q' && exerciseInfo.has(ref)) {
    const ex = await loadExercise(ref)
    return { type: 'question', ex, d: describe(ex, +n), label: `${PARTS[ex.part].name} · ${ex.title}`, link: `/ejercicio/${ref}`, check: (a) => { const m = scoreExercise(ex, { [n]: a }).find((x) => x.n === +n)!; return m.points === m.max } }
  }
  if (kind === 'g' && topicInfo.has(ref)) {
    const g: Grammar = await loadGrammar(ref), q = g.exercises.find((x) => x.n === +n)
    if (q) return { type: 'question', d: describeGrammar(g, q), label: g.title, link: `/gramatica/tema/${ref}`, check: (a) => scoreGrammar([q], { [n]: a })[0].points === 1 }
  }
  if (kind === 'iv') { const v = (await loadVerbs()).find((x) => x.id === ref); if (v) return { type: 'verb', v } }
  if (kind === 'pv') { const p = (await loadPhrasals()).find((x) => x.id === ref); if (p) return { type: 'phrasal', p } }
  const list = (Object.keys(TERM_LISTS) as TermList[]).find((l) => TERM_LISTS[l].card === kind)
  if (list) { const t = (await loadTerms(list)).find((x) => x.id === ref); if (t) return { type: 'gap', title: t.en, sub: t.es, prompt: t.es, example: t.example, answers: [t.en, bold(t.example)], full: t.en, note: t.note } }
  if (kind === 'wf') { const w = (await loadFamilies()).find((x) => x.id === ref); if (w) return { type: 'gap', title: w.base, sub: w.es, prompt: w.base.toUpperCase(), en: true, help: 'Completa la frase con una palabra de esta familia.', example: w.example, answers: [bold(w.example)], full: familyForms(w).join(', '), note: w.note } }
  if (kind === 'cf') {
    const c = (await loadConfusables()).find((x) => x.id === ref)
    if (c) { const i = c.items[Math.floor(Math.random() * c.items.length)], names = c.items.map((x) => x.en).join(' / '); return { type: 'gap', title: names, sub: c.kind, prompt: names, en: true, help: 'Completa la frase con la adecuada, en la forma que corresponda.', example: i.example, answers: [bold(i.example)], full: `${i.en}: ${i.es}`, note: c.note } }
  }
  return { type: kind === 'w' ? 'word' : 'gone' }
}
const faces = new Map<string, Promise<Face>>()
const face = (id: string) => { let f = faces.get(id); if (!f) { f = faceOf(id); f.catch(() => faces.delete(id)); faces.set(id, f) } return f }

export function ReviewHome() {
  const due = useDue()
  const cards = useLiveQuery(() => db.cards.filter((c) => !c.deleted).toArray())
  const next = cards?.filter((c) => c.memory.due > Date.now()).sort((a, b) => a.memory.due - b.memory.due)[0]
  return (
    <div className="main">
      <Bar title="Repaso" back={false} />
      <div className="stack" style={{ maxWidth: '40rem' }}>
        {due > 0 ? <Link className="resume" to="/repaso/sesion"><Play fill="currentColor" /><span className="grow"><strong>Repasar ahora</strong><span className="small">{due} {due === 1 ? 'tarjeta' : 'tarjetas'}</span></span></Link>
          : <p className="card">{cards?.length ? <>No hay nada pendiente.{next && <> La próxima tarjeta sale en {interval(next.memory.due - Date.now())}.</>}</> : 'Aquí entran solos los fallos de cualquier ejercicio. También puedes añadir palabras, phrasal verbs y verbos irregulares con el botón de repaso.'}</p>}
        {!!cards?.length && <section className="stack tight"><h2>Tus tarjetas ({cards.length})</h2><ul className="list">{cards.sort((a, b) => b.createdAt - a.createdAt).slice(0, 100).map((c) => <CardRow key={c.id} card={c} />)}</ul></section>}
      </div>
    </div>
  )
}
function CardRow({ card }: { card: Card }) {
  const f = use(face(card.id))
  const [title, sub] = f.type === 'question' ? [f.d.question.split('\n')[0], f.label] : f.type === 'verb' ? [f.v.base, f.v.es] : f.type === 'phrasal' ? [`${f.p.verb} ${f.p.particle}`, f.p.es] : f.type === 'gap' ? [f.title, f.sub] : f.type === 'word' ? [card.word?.text ?? '', card.word?.note ?? ''] : ['Contenido retirado', '']
  const wait = card.memory.due - Date.now()
  return <li className="entry" style={{ paddingRight: '.25rem' }}><span className="grow"><strong>{title}</strong><br /><span className="soft small">{sub}{sub && ' · '}{wait <= 0 ? 'pendiente' : `en ${interval(wait)}`}</span></span><Ico label="Quitar del repaso" onClick={() => void toggleCard(card.id)}><Trash2 /></Ico></li>
}

export default function ReviewSession() {
  const [queue, setQueue] = useState<Card[] | null>(null)
  const [done, setDone] = useState(0)
  useEffect(() => { void db.cards.where('memory.due').belowOrEqual(Date.now()).filter((c) => !c.deleted).toArray().then((c) => setQueue(c.sort((a, b) => a.memory.due - b.memory.due))) }, [])
  if (!queue) return <div className="main" />
  const card = queue[0]
  if (!card) return <div className="main"><Bar title="Repaso" /><div className="stack"><p className="card">{done ? `Has repasado ${done} ${done === 1 ? 'tarjeta' : 'tarjetas'}. No queda nada pendiente por ahora.` : 'No hay nada pendiente.'}</p><Link className="btn" style={{ justifySelf: 'start' }} to="/repaso" replace>Ver mis tarjetas</Link></div></div>
  const grade = async (g: Grade) => {
    await gradeCard(card, g)
    const again = g === 1 ? await db.cards.get(card.id) : undefined
    setQueue([...queue.slice(1), ...(again ? [again] : [])])
    setDone(done + 1)
  }
  return (
    <div className="main">
      <Bar title="Repaso" sub={`Quedan ${queue.length}`} />
      <CardFace key={card.id + done} card={card} onGrade={grade} onGone={() => { void toggleCard(card.id); setQueue(queue.slice(1)) }} />
    </div>
  )
}

function CardFace({ card, onGrade, onGone }: { card: Card; onGrade: (g: Grade) => void; onGone: () => void }) {
  const f = use(face(card.id))
  const [seen, setSeen] = useState(false), [value, setValue] = useState(''), [second, setSecond] = useState('')
  const ctl = useAudio()
  const times = preview(card, Date.now())
  useEffect(() => { if (f.type === 'gone') onGone() }, [f]) // eslint-disable-line
  if (f.type === 'gone') return null
  const say = f.type === 'verb' ? `${f.v.base}, ${f.v.past[0]}, ${f.v.participle[0]}` : f.type === 'phrasal' ? `${f.p.verb} ${f.p.particle}` : f.type === 'gap' ? f.example.replace(/\*/g, '') : f.type === 'word' ? card.word!.text : ''
  const right = f.type === 'question' ? f.check(value) : f.type === 'verb' ? matches(value, f.v.past) && matches(second, f.v.participle) : f.type === 'phrasal' ? matches(value, [`${f.p.verb} ${f.p.particle}`]) : f.type === 'gap' ? matches(value, f.answers) : false
  const clip = f.type === 'question' && f.ex?.part.startsWith('lis') ? clipOf(f.ex, f.d) : null
  const field = (label: string, v: string, set: (s: string) => void, focus = true) => <input className={`field ${seen && v ? (right ? 'good-in' : 'wrong-in') : ''}`} aria-label={label} placeholder={label} lang="en" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus={focus && matchMedia('(pointer: fine)').matches} readOnly={seen} value={v} onChange={(e) => set(e.target.value)} />
  return (
    <form className="stack" style={{ maxWidth: '44rem' }} onSubmit={(e) => { e.preventDefault(); setSeen(true) }}>
      <div className="card stack">
        {f.type === 'question' && <>
          <p className="soft small"><Link to={f.link}>{f.label}</Link></p>
          {f.d.context && !f.d.spoiler && <p className="en" lang="en" style={{ whiteSpace: 'pre-line', lineHeight: 1.65 }}>{f.d.context}</p>}
          <p lang="en" style={{ whiteSpace: 'pre-line', fontWeight: 650 }}><Md>{f.d.question}</Md></p>
          {clip && <button type="button" className="btn" style={{ justifySelf: 'start' }} onClick={() => void ctl.play(clip.audio, clip.from, clip.to)}><Volume2 />Escuchar el fragmento</button>}
          {ctl.status === 'error' && <p className="error">No se ha podido cargar el audio. Comprueba la conexión.</p>}
          {f.d.spoiler && f.ex && 'sections' in f.ex && !seen && <details><summary>Ver los textos</summary><div className="stack en" lang="en">{f.ex.sections.map((s) => <p key={s.id}><b>{s.id}</b> {s.body}</p>)}</div></details>}
          {f.d.options ? <div className="options" lang="en">{f.d.options.map((o, i) => { const l = LETTERS[i]; return <div key={l} className={`opt ${seen ? (l === f.d.answer ? 'good' : l === value ? 'wrong' : '') : ''}`}><button type="button" className="pick" disabled={seen} onClick={() => { setValue(l); setSeen(true) }}><span className="l">{l}</span><span>{o}</span></button></div> })}</div> : field('Tu respuesta', value, setValue)}
          {seen && <div className="stack tight">
            {value && <p className={`verdict ${right ? 'good' : 'wrong'}`}>{right ? 'Correcta' : 'Incorrecta'}</p>}
            {!f.d.options && <p>Respuesta: <strong lang="en">{f.d.accepted!.slice(0, 4).join(' / ')}</strong></p>}
            {f.d.evidence.length > 0 && f.d.spoiler && <p className="exs en" lang="en">{f.d.evidence.join(' […] ')}</p>}
            <p><Md>{f.d.why}</Md></p>
            <div className="others">{f.d.others.map((o, i) => <p key={i}>{o.letter && <b>{o.letter}: </b>}<Md>{o.text}</Md></p>)}</div>
          </div>}
        </>}
        {f.type === 'verb' && <><p><strong lang="en" style={{ fontSize: '1.4rem' }}>{f.v.base}</strong> <span className="soft">{f.v.es}</span></p>{field('Pasado', value, setValue)}{field('Participio', second, setSecond, false)}{seen && <><p lang="en"><strong>{f.v.past.join(' / ')} · {f.v.participle.join(' / ')}</strong></p><p className="en" lang="en"><Md>{f.v.example}</Md></p></>}</>}
        {f.type === 'phrasal' && <><p style={{ fontSize: '1.15rem', fontWeight: 650 }}>{f.p.es}</p><p className="soft" lang="en">{f.p.def}</p><p className="en" lang="en"><Md>{seen ? f.p.example : blank(f.p.example)}</Md></p>{field('Phrasal verb', value, setValue)}{seen && <p><strong lang="en" style={{ fontSize: '1.2rem' }}>{f.p.verb} {f.p.particle}</strong>{f.p.note && <><br /><Md>{f.p.note}</Md></>}</p>}</>}
        {f.type === 'gap' && <><p lang={f.en ? 'en' : undefined} style={{ fontSize: '1.15rem', fontWeight: 650 }}>{f.prompt}</p>{f.help && <p className="soft small">{f.help}</p>}<p className="en" lang="en"><Md>{seen ? f.example : blank(f.example)}</Md></p>{field('Tu respuesta', value, setValue)}{seen && <p><strong lang="en">{f.full}</strong>{f.note && <><br /><Md>{f.note}</Md></>}</p>}</>}
        {f.type === 'word' && <><p lang="en" style={{ fontSize: '1.4rem', fontWeight: 700 }}>{card.word!.text}</p>{card.word!.context && <p className="en soft" lang="en">{card.word!.context}</p>}{seen && <p>{card.word!.note || 'No escribiste ninguna nota.'}</p>}</>}
        {say && seen && canSpeak && <button type="button" className="btn quiet" style={{ justifySelf: 'start' }} onClick={() => speak(say)}><Volume2 />Escuchar</button>}
      </div>
      {seen ? <div className="stack tight"><p className="soft small">¿Cómo te ha ido?</p><div className="mcs">{([[1, 'Mal'], [2, 'Difícil'], [3, 'Bien'], [4, 'Fácil']] as const).map(([g, name]) => <button key={g} type="button" className="btn" onClick={() => onGrade(g)}>{name}<small>{interval(times[g] - Date.now())}</small></button>)}</div></div>
        : <button className="btn primary" style={{ justifySelf: 'start' }}>Ver la respuesta</button>}
    </form>
  )
}

/** Fragmento de audio que contiene la respuesta: el turno de la prueba y el anterior. */
function clipOf(ex: Exercise, d: Described) {
  const tracks = ex.part === 'lis1' ? ex.extracts : 'script' in ex ? [ex] : []
  for (const t of tracks) {
    const i = t.script.findIndex((x) => d.evidence.some((e) => x.t.includes(e))), starts = index.audio[t.audio]?.turns
    if (i >= 0 && starts) return { audio: t.audio, from: ex.part === 'lis4' ? starts[i] : starts[Math.max(0, i - 1)], to: starts[i + 1] }
  }
  return null
}
