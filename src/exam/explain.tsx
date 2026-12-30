import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { BookOpen, Check, CircleSlash2, Flag, MessageCircleQuestion, Quote, RotateCw, X } from 'lucide-react'
import type { Exercise } from '../content/schema.ts'
import { db, toggleCard, toggleFlag } from '../lib/db.ts'
import { topicInfo } from '../lib/content.ts'
import type { Answers, Mark } from '../lib/scoring.ts'
import { askPrompt } from '../lib/claude.ts'
import { Ico, Md, notify, useClaude } from '../ui/base.tsx'
import { givenText, toCopy, type Described } from './describe.ts'

/** Corrección de una pregunta: respuesta, porqué, porqué no las demás y acciones. */
export function Explain({ d, mark, answers, flagRef, cardId, ex, showGiven = true, onEvidence, children }: {
  d: Described; mark?: Mark; answers: Answers; flagRef: string; cardId: string; ex?: Exercise; showGiven?: boolean; onEvidence?: () => void; children?: React.ReactNode
}) {
  const claude = useClaude()
  const card = useLiveQuery(() => db.cards.get(cardId), [cardId])
  const flag = useLiveQuery(() => db.flags.get(`${flagRef}:${d.n}`), [flagRef, d.n])
  const saved = !!card && !card.deleted, flagged = !!flag && !flag.deleted
  const good = mark && mark.points === mark.max, half = mark && mark.points > 0 && !good
  const mine = givenText(d, answers)
  const accepted = d.accepted && [...new Set(d.accepted)]
  const [all, setAll] = useState(false)
  return (
    <div className="explain">
      {mark && (
        <div className={`verdict ${good ? 'good' : half ? 'half' : 'wrong'}`}>
          {good ? <Check /> : half ? <CircleSlash2 /> : <X />}
          {good ? 'Correcta' : half ? `Media respuesta: ${mark.points} de ${mark.max} puntos` : mine ? 'Incorrecta' : 'Sin responder'}
        </div>
      )}
      {showGiven && !good && mine && <p>Tu respuesta: <span lang="en">{mine}</span></p>}
      {(!good || (accepted && accepted.length > 1)) && (
        <p>{good ? 'También valen' : 'Respuesta correcta'}: <strong lang="en">{accepted ? (all || accepted.length < 4 ? accepted.join(' / ') : accepted[0]) : d.brief ?? d.correct}</strong>{' '}
          {accepted && accepted.length >= 4 && <button type="button" className="btn quiet" onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver las ${accepted.length} variantes`}</button>}
        </p>
      )}
      <p><Md>{d.why}</Md></p>
      {children}
      {d.others.length > 0 && (
        <div className="others">
          {d.others.map((o, i) => <p key={i}>{o.letter && <b>{o.letter}: </b>}<Md>{o.text}</Md></p>)}
        </div>
      )}
      <div className="acts">
        {onEvidence && d.evidence.length > 0 && <button type="button" className="btn quiet" onClick={onEvidence}><Quote />Ver la prueba</button>}
        <button type="button" className="btn quiet" onClick={() => void claude.send(askPrompt(toCopy(d, answers, ex)))}><MessageCircleQuestion />Preguntar a Claude</button>
        {d.grammar && topicInfo.has(d.grammar) && <Link className="btn quiet" to={`/gramatica/tema/${d.grammar}`}><BookOpen />{topicInfo.get(d.grammar)!.title}</Link>}
        <button type="button" className="btn quiet" aria-pressed={saved} onClick={() => { void toggleCard(cardId); notify(saved ? 'Quitada del repaso.' : 'Añadida al repaso.') }}><RotateCw />{saved ? 'En tu repaso' : 'Al repaso'}</button>
        <Ico label={flagged ? 'Quitar la marca de dudosa' : 'Marcar como dudosa'} pressed={flagged} onClick={() => { void toggleFlag(flagRef, d.n); notify(flagged ? 'Marca quitada.' : 'Marcada como dudosa. La tienes en Ajustes.') }}><Flag /></Ico>
      </div>
      {claude.fallback}
    </div>
  )
}
