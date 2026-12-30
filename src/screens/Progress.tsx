import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight } from 'lucide-react'
import { db } from '../lib/db.ts'
import { exerciseInfo, index, mocks, topicInfo } from '../lib/content.ts'
import { partFraction, skillFraction, topicStatus } from '../lib/stats.ts'
import { PARTS, PART_IDS, type Skill } from '../lib/scoring.ts'
import type { Attempt } from '../lib/types.ts'
import { SKILL_NAMES } from '../exam/info.ts'
import { Bar, clock, day, Meter, pct } from '../ui/base.tsx'
import { Estimate, ESTIMATE_NOTE } from './AttemptView.tsx'
import { marksTotal } from './Expression.tsx'

export default function Progress() {
  const data = useLiveQuery(async () => ({
    attempts: await db.attempts.orderBy('finishedAt').reverse().toArray(),
    opened: new Set((await db.topics.toArray()).map((t) => t.id)),
    writings: (await db.writings.toArray()).filter((w) => w.marks).sort((a, b) => b.updatedAt - a.updatedAt),
  }))
  const [more, setMore] = useState(15)
  if (!data) return <div className="main" />
  const { attempts, opened, writings } = data
  const history = attempts.filter((a) => !a.session)
  const skills = (['reading', 'uoe', 'listening'] as Skill[]).map((s) => ({ s, r: skillFraction(s, attempts) })).filter((x) => x.r)
  const written = writings.slice(0, 3), writingF = written.length ? written.reduce((s, w) => s + marksTotal(w) / 20, 0) / written.length : null
  if (!attempts.length && !writings.length) return <div className="main"><Bar title="Progreso" back={false} /><p className="card">Cuando termines tu primer ejercicio verás aquí los resultados por destreza y por parte, y podrás volver a cada corrección.</p></div>
  return (
    <div className="main">
      <Bar title="Progreso" back={false} />
      <div className="stack" style={{ gap: '1.6rem' }}>
        {(skills.length > 0 || writingF !== null) && <section className="stack tight"><h2>Por destreza</h2>
          <div className="pair">
            {skills.map(({ s, r }) => <div key={s} className="card stack tight"><div className="row"><h3 className="grow">{SKILL_NAMES[s]}</h3><span className="num">{pct(r!.fraction)}</span></div><Trend attempts={attempts.filter((a) => a.part && PARTS[a.part].skill === s)} label={SKILL_NAMES[s]} /><p className="small"><Estimate skill={s} fraction={r!.fraction} /></p>{r!.missing.length > 0 && <p className="small soft">Aún sin datos de {r!.missing.length === 1 ? 'la parte' : 'las partes'} {r!.missing.map((p) => PARTS[p].number).join(', ')}.</p>}</div>)}
            {writingF !== null && <div className="card stack tight"><div className="row"><h3 className="grow">Writing</h3><span className="num">{pct(writingF)}</span></div><p className="small"><Estimate skill="writing" fraction={writingF} /></p></div>}
          </div>
          <p className="soft small">{ESTIMATE_NOTE} Cuenta la media de los tres últimos intentos de cada parte.</p>
        </section>}
        {attempts.some((a) => a.part) && <section className="stack tight"><h2>Por parte del examen</h2><ul className="list">{PART_IDS.map((p) => { const f = partFraction(p, attempts); return f === null ? null : <li key={p} className="entry" style={{ minHeight: 52 }}><span className="grow">{PARTS[p].paper === 'rue' ? 'Reading' : 'Listening'} {PARTS[p].number} <span className="soft small" lang="en">{PARTS[p].name}</span><Meter value={f} label={PARTS[p].name} /></span><span className="num">{pct(f)}</span></li> })}</ul></section>}
        {attempts.some((a) => a.kind === 'grammar') && <section className="stack tight"><h2>Temas de gramática</h2><ul className="list">{index.grammar.filter((g) => attempts.some((a) => a.ref === g.id)).map((g) => { const last = attempts.find((a) => a.ref === g.id)!, f = last.score / last.max; return <li key={g.id}><Link className="entry" to={`/gramatica/tema/${g.id}`}><span className="grow">{g.title}<Meter value={f} label={g.title} /></span><span className="num">{pct(f)}</span>{topicStatus(g.id, attempts, opened) === 'dominado' ? <span className="tag ok">Dominado</span> : <span className="tag go">Flojo</span>}<ChevronRight className="chev" /></Link></li> })}</ul></section>}
        {writings.length > 0 && <section className="stack tight"><h2>Textos corregidos</h2><ul className="list">{writings.map((w) => <li key={w.id}><Link className="entry" to={`/writing/${w.taskId}`}><span className="grow">{index.writing.find((x) => x.id === w.taskId)?.title ?? 'Writing'}<br /><span className="soft small">{day(w.updatedAt)}</span></span><span className="num">{String(marksTotal(w)).replace('.', ',')}/20</span><ChevronRight className="chev" /></Link></li>)}</ul></section>}
        {history.length > 0 && <section className="stack tight"><h2>Historial</h2><ul className="list">{history.slice(0, more).map((a) => <AttemptRow key={a.id} a={a} />)}</ul>{history.length > more && <button type="button" className="btn" style={{ justifySelf: 'start' }} onClick={() => setMore(more + 30)}>Ver más</button>}</section>}
      </div>
    </div>
  )
}

function AttemptRow({ a }: { a: Attempt }) {
  if (a.kind === 'mock' || a.kind === 'level') {
    const m = mocks.find((x) => x.id === a.ref)
    return <li><Link className="entry" to={a.kind === 'mock' ? `/resultado/${a.id}` : `/nivel/${a.id}`}><span className="grow"><strong>{a.kind === 'level' ? 'Prueba de nivel' : `Simulacro ${m?.number ?? ''}: ${m?.title ?? 'retirado'}`}</strong><br /><span className="soft small">{day(a.finishedAt)} · {clock(a.seconds)}</span></span><span className="num">{a.score}/{a.max}</span><ChevronRight className="chev" /></Link></li>
  }
  const title = a.kind === 'exam' ? exerciseInfo.get(a.ref)?.title : a.kind === 'grammar' ? topicInfo.get(a.ref)?.title : 'Prueba de verbos irregulares'
  const sub = a.part ? `${PARTS[a.part].paper === 'rue' ? 'Reading' : 'Listening'} ${PARTS[a.part].number}` : 'Gramática'
  const body = <><span className="grow"><strong>{title ?? 'Contenido retirado'}</strong><br /><span className="soft small">{sub} · {day(a.finishedAt)} · {clock(a.seconds)}{a.mode !== 'ritmo' && (a.mode === 'crono' ? ' · cronometrado' : ' · modo examen')}{a.helped && ' · con guion'}</span></span><span className="num">{a.score}/{a.max}</span></>
  return <li>{title && a.kind !== 'verbs' ? <Link className="entry" to={`/intento/${a.id}`}>{body}<ChevronRight className="chev" /></Link> : <div className="entry">{body}</div>}</li>
}

/** Evolución: el porcentaje de los últimos doce intentos, en orden. Una sola serie, así que no lleva leyenda. */
function Trend({ attempts, label }: { attempts: Attempt[]; label: string }) {
  const points = attempts.slice(0, 12).reverse()
  const [hover, setHover] = useState<number | null>(null)
  if (points.length < 2) return null
  const W = 300, H = 76, x = (i: number) => 6 + (i * (W - 12)) / (points.length - 1), y = (a: Attempt) => 8 + (1 - a.score / a.max) * (H - 16)
  const at = points[hover ?? points.length - 1]
  return <figure>
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Evolución de ${label}: ${points.map((a) => pct(a.score / a.max)).join(', ')}`} onPointerLeave={() => setHover(null)}>
      {[0, 0.5, 1].map((f) => <line key={f} x1={0} x2={W} y1={8 + f * (H - 16)} y2={8 + f * (H - 16)} stroke="var(--line)" strokeWidth={1} />)}
      <polyline points={points.map((a, i) => `${x(i)},${y(a)}`).join(' ')} fill="none" stroke="var(--brand)" strokeWidth={2} strokeLinejoin="round" />
      {points.map((a, i) => <g key={a.id} onPointerEnter={() => setHover(i)}><rect x={x(i) - W / points.length / 2} y={0} width={W / points.length} height={H} fill="transparent" /><circle cx={x(i)} cy={y(a)} r={hover === i ? 5.5 : 4} fill="var(--brand)" stroke="var(--surface)" strokeWidth={2} /></g>)}
    </svg>
    <figcaption className="small soft">{hover === null ? 'Último' : day(at.finishedAt)}: {pct(at.score / at.max)}, parte {PARTS[at.part!].number}</figcaption>
  </figure>
}
