import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { RotateCcw } from 'lucide-react'
import { db } from '../lib/db.ts'
import { useExercise } from '../lib/content.ts'
import { cambridge, cefr, PARTS } from '../lib/scoring.ts'
import type { Attempt } from '../lib/types.ts'
import type { ExamCtx } from '../exam/ctx.ts'
import { ExamView } from '../exam/views.tsx'
import { SKILL_NAMES } from '../exam/info.ts'
import { Bar, clock, day } from '../ui/base.tsx'
import { Player, useAudio } from '../ui/audio.tsx'
import { SelectionBar } from '../ui/words.tsx'
import { GrammarReview } from './GrammarPractice.tsx'

export default function AttemptView() {
  const { id = '' } = useParams()
  const a = useLiveQuery(async () => (await db.attempts.get(id)) ?? null, [id])
  if (a === undefined) return <div className="main" />
  if (a === null) return <div className="main"><Bar title="Corrección" /><p>Este intento ya no está en el dispositivo.</p></div>
  return a.kind === 'grammar' ? <GrammarReview attempt={a} /> : <ExamReview attempt={a} />
}

/** Texto de la estimación, siempre con su aviso. */
export function Estimate({ skill, fraction }: { skill: keyof typeof SKILL_NAMES; fraction: number }) {
  const s = cambridge(skill, fraction)
  return <>Estimación en {SKILL_NAMES[skill]}: <strong className="num">{s ?? 'por debajo de 142'}</strong>{s !== null && ` (${cefr(s)})`}</>
}
export const ESTIMATE_NOTE = 'Es orientativa: la tabla de Cambridge está pensada para sus pruebas de práctica completas.'

function ExamReview({ attempt }: { attempt: Attempt }) {
  const ex = useExercise(attempt.ref)
  const ctl = useAudio()
  const p = PARTS[ex.part]
  const [current, setCurrent] = useState(attempt.marks.find((m) => m.points < m.max)?.n ?? 1)
  const [tab, setTab] = useState<ExamCtx['tab']>('preguntas')
  const scroll = useMemo(() => new Map<string, number>(), [])
  const c: ExamCtx = {
    ex, answers: attempt.answers, set: () => {}, current, setCurrent, marks: attempt.marks, discarded: {}, discard: () => {}, highlights: [], unhighlight: () => {}, tab, setTab,
    scroll: { get: (k) => scroll.get(k) ?? 0, set: (k, v) => void scroll.set(k, v) },
  }
  return (
    <div className="main runner">
      <div>
        <Bar title={ex.title} sub={`Parte ${p.number} · ${day(attempt.finishedAt)} · ${clock(attempt.seconds)}`}>
          {!attempt.session && <Link className="btn" to={`/ejercicio/${ex.id}`} replace><RotateCcw />Repetir</Link>}
        </Bar>
        <details className="scoreline">
          <summary><span className="num">{attempt.score} de {attempt.max} puntos</span></summary>
          <p className="small soft" style={{ paddingBottom: '.6rem' }}>{attempt.helped ? 'Lo hiciste con el guion a la vista, así que no cuenta en tu nivel estimado.' : <><Estimate skill={p.skill} fraction={attempt.score / attempt.max} />. {ESTIMATE_NOTE}</>} Los fallos ya están en tu repaso. Selecciona cualquier palabra para añadirla también.</p>
        </details>
      </div>
      <ExamView c={c} ctl={ctl} player={(audio) => <Player ctl={ctl} audio={audio} />} />
      <SelectionBar />
    </div>
  )
}
