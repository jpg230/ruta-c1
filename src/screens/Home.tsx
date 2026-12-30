import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpenText, ChevronRight, Compass, Headphones, Mic, PencilLine, Play, RotateCw, Settings, SpellCheck } from 'lucide-react'
import { db } from '../lib/db.ts'
import { exerciseInfo, index, mocks, practice, topicInfo } from '../lib/content.ts'
import { nextExercise, suggestion, weakest } from '../lib/stats.ts'
import { PARTS } from '../lib/scoring.ts'
import type { PartId } from '../content/schema.ts'
import { Bar, clock, pct } from '../ui/base.tsx'
import { SKILL_NAMES } from '../exam/info.ts'
import { useDue } from './Review.tsx'

export default function Home() {
  const data = useLiveQuery(async () => ({
    drafts: await db.drafts.orderBy('updatedAt').reverse().toArray(),
    attempts: await db.attempts.toArray(),
    topics: await db.topics.orderBy('updatedAt').reverse().toArray(),
  }))
  const due = useDue()
  if (!data) return <div className="main" />
  const { drafts, attempts, topics } = data
  const weak = weakest(attempts, index.grammar.map((g) => g.id))
  const next = (part: PartId) => `/ejercicio/${nextExercise(practice.filter((e) => e.part === part).map((e) => e.id), attempts)}`
  const draft = drafts.find((d) => exerciseInfo.has(d.id) || topicInfo.has(d.id) || mocks.some((m) => m.id === d.id) || (d.id === 'nivel' && index.levelTest))
  const mock = mocks.find((m) => m.id === draft?.id)
  const level = attempts.filter((a) => a.kind === 'level').sort((a, b) => b.finishedAt - a.finishedAt)[0]
  const practised = attempts.some((a) => a.kind !== 'level')
  const fresh = suggestion(practice.filter((e) => e.part.startsWith('rue')), attempts)
  const resume = draft?.kind === 'mock'
    ? { to: `/simulacro/${draft.id}`, top: 'Seguir el simulacro', title: `Simulacro ${mock!.number}. ${mock!.title}`, sub: `${clock(draft.seconds)} de ${mock!.minutes} min` }
    : draft?.kind === 'level'
    ? { to: '/nivel', top: 'Seguir la prueba de nivel', title: 'Prueba de nivel', sub: clock(draft.seconds) }
    : draft
    ? { to: draft.kind === 'grammar' ? `/gramatica/tema/${draft.id}/ejercicios` : `/ejercicio/${draft.id}`, top: 'Seguir donde lo dejé', title: (exerciseInfo.get(draft.id) ?? topicInfo.get(draft.id))!.title,
        sub: `${draft.kind === 'grammar' ? 'Gramática' : `${PARTS[exerciseInfo.get(draft.id)!.part].name}`} · ${Object.values(draft.answers).filter(Boolean).length} respuestas · ${clock(draft.seconds)}` }
    : topics[0] && topicInfo.has(topics[0].id) && !attempts.some((a) => a.ref === topics[0].id)
      ? { to: `/gramatica/tema/${topics[0].id}`, top: 'Seguir donde lo dejé', title: topicInfo.get(topics[0].id)!.title, sub: 'Gramática' }
      : fresh ? { to: `/ejercicio/${fresh.id}`, top: practised ? 'Tu siguiente ejercicio' : 'Empieza por aquí', title: fresh.title, sub: PARTS[fresh.part].name } : null
  return (
    <div className="main">
      <Bar title="Ruta C1" back={false}><Link className="ico" to="/ajustes" aria-label="Ajustes" title="Ajustes"><Settings /></Link></Bar>
      <div className="stack">
        {resume && <Link className="resume" to={resume.to}><Play fill="currentColor" /><span className="grow"><span className="small">{resume.top}</span><strong>{resume.title}</strong><span className="small">{resume.sub}</span></span><ChevronRight /></Link>}
        {index.levelTest && !practised && draft?.kind !== 'level' && <Link className="card entry" to={level ? `/nivel/${level.id}` : '/nivel'}><Compass /><span className="grow"><strong>{level ? 'Por dónde empezar' : '¿No sabes por dónde empezar?'}</strong><br /><span className="soft small">{level ? 'Lo que salió en tu prueba de nivel' : 'Prueba de nivel, unos 20 minutos'}</span></span><ChevronRight className="chev" /></Link>}
        <Link className="card entry" to="/repaso"><RotateCw /><span className="grow"><strong>Repasos de hoy</strong><br /><span className="soft small">{due ? `${due} ${due === 1 ? 'tarjeta pendiente' : 'tarjetas pendientes'}` : 'Nada pendiente'}</span></span>{due > 0 && <span className="badge">{due}</span>}<ChevronRight className="chev" /></Link>
        <nav className="big" aria-label="Práctica principal">
          <Link to="/gramatica"><SpellCheck /><strong>Gramática</strong><span className="soft small">Temas y listas</span></Link>
          <Link to="/examen/reading"><BookOpenText /><strong>Reading</strong><span className="soft small">y Use of English</span></Link>
          {practice.some((e) => e.part.startsWith('lis')) && <Link to="/examen/listening"><Headphones /><strong>Listening</strong><span className="soft small">Cuatro partes</span></Link>}
        </nav>
        {(index.writing.length > 0 || index.speaking.length > 0) && <div className="pair">
          {index.writing.length > 0 && <Link className="card entry" to="/expresion"><PencilLine /><strong className="grow">Writing</strong><ChevronRight className="chev" /></Link>}
          {index.speaking.length > 0 && <Link className="card entry" to="/expresion"><Mic /><strong className="grow">Speaking</strong><ChevronRight className="chev" /></Link>}
        </div>}
        {weak.length > 0 && <section className="stack tight"><h2>Lo que más te cuesta</h2><ul className="list">{weak.map((w) => (
          <li key={w.id}><Link className="entry" to={w.kind === 'topic' ? `/gramatica/tema/${w.id}/ejercicios` : next(w.id as PartId)}><Compass /><span className="grow"><strong>{w.kind === 'topic' ? topicInfo.get(w.id)!.title : PARTS[w.id as PartId].name}</strong><br /><span className="soft small">{w.kind === 'topic' ? 'Gramática' : `${SKILL_NAMES[PARTS[w.id as PartId].skill]}, parte ${PARTS[w.id as PartId].number}`}</span></span><span className="num">{pct(w.fraction)}</span><ChevronRight className="chev" /></Link></li>
        ))}</ul></section>}
      </div>
    </div>
  )
}
