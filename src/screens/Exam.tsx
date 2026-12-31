import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpenText, ChevronRight, Compass, Headphones } from 'lucide-react'
import { db } from '../lib/db.ts'
import { index, practice } from '../lib/content.ts'
import { partMax, PARTS, PART_IDS } from '../lib/scoring.ts'
import type { PartId } from '../content/schema.ts'
import { Bar } from '../ui/base.tsx'
import { DownloadAudios } from './Settings.tsx'
import { MockList } from './Mock.tsx'

export function ExamHome() {
  return (
    <div className="main">
      <Bar title="Práctica de examen" back={false} />
      <div className="stack" style={{ gap: '1.6rem' }}>
      <nav className="big" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))' }}>
        <Link to="/examen/reading"><BookOpenText /><span><strong>Reading and Use of English</strong><br /><span className="soft small">Ocho partes, 56 preguntas</span></span></Link>
        {practice.some((e) => e.part.startsWith('lis')) && <Link to="/examen/listening"><Headphones /><span><strong>Listening</strong><br /><span className="soft small">Cuatro partes, 30 preguntas</span></span></Link>}
      </nav>
      <MockList />
      {index.levelTest && <Link className="card entry" to="/nivel"><Compass /><span className="grow"><strong>Prueba de nivel</strong><br /><span className="soft small">20 minutos para saber por dónde empezar</span></span><ChevronRight className="chev" /></Link>}
      </div>
    </div>
  )
}

export default function Exam() {
  const { paper } = useParams(), [params, setParams] = useSearchParams()
  const listening = paper === 'listening'
  const data = useLiveQuery(async () => ({ attempts: await db.attempts.where('kind').equals('exam').toArray(), drafts: new Set((await db.drafts.toArray()).map((d) => d.id)) }))
  const parts = PART_IDS.filter((p) => PARTS[p].paper === (listening ? 'listening' : 'rue') && practice.some((e) => e.part === p))
  const current = parts.find((p) => PARTS[p].number === Number(params.get('parte'))) ?? parts[0]
  const done = new Set(data?.attempts.map((a) => a.ref))
  return (
    <div className="main">
      <Bar title={listening ? 'Listening' : 'Reading and Use of English'} />
      <div className="stack" style={{ gap: '1.6rem' }}>
        {listening && <DownloadAudios />}
        <div className="seg parts" role="group" aria-label="Parte del examen">{parts.map((p) => {
          const all = practice.filter((e) => e.part === p), n = all.filter((e) => done.has(e.id)).length
          return <button key={p} type="button" aria-pressed={p === current} title={PARTS[p].name} onClick={() => setParams({ parte: String(PARTS[p].number) }, { replace: true })}><span><span className="sr">Parte </span>{PARTS[p].number}</span> <small>{n}/{all.length}<span className="sr"> hechos</span></small></button>
        })}</div>
        {[current].map((p) => (
          <section key={p} aria-labelledby={p}>
            <h2 id={p}>Parte {PARTS[p].number}. <span lang="en">{PARTS[p].name}</span></h2>
            <p className="soft small">{PARTS[p].questions} preguntas · {partMax(p)} puntos · {PARTS[p].minutes} min</p>
            <ol className="trail">{practice.filter((e) => e.part === p).map((e) => {
              const mine = data?.attempts.filter((a) => a.ref === e.id) ?? [], best = mine.reduce((m, a) => Math.max(m, a.score), 0)
              return <li key={e.id} className={mine.length ? 'done' : ''}><Link className="entry" to={`/ejercicio/${e.id}`}><span className="grow"><strong lang={e.part === 'rue4' ? 'es' : 'en'}>{e.title}</strong><br /><span className="soft small">{e.topic}</span></span>
                {data?.drafts.has(e.id) && <span className="tag go">A medias</span>}{e.level === 'exigente' && <span className="tag hard">Exigente</span>}{mine.length > 0 && <span className="num soft">{best}/{partMax(p as PartId)}</span>}<ChevronRight className="chev" /></Link></li>
            })}</ol>
          </section>
        ))}
      </div>
    </div>
  )
}
