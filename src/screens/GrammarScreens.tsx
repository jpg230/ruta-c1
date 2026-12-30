import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Check, ChevronRight, ClipboardCheck, RotateCw, Search, Volume2, X } from 'lucide-react'
import type { Block, Grammar, Phrasal, Verb } from '../content/schema.ts'
import { index, loadGrammar, loadPhrasals, loadVerbs, useGrammar, usePhrasals, useVerbs } from '../lib/content.ts'
import { canSpeak, speak } from '../lib/audio.ts'
import { db, openTopic, saveAttempt, toggleCard } from '../lib/db.ts'
import { matches } from '../lib/scoring.ts'
import { topicStatus, type TopicStatus } from '../lib/stats.ts'
import { Bar, Ico, Md, notify } from '../ui/base.tsx'
import { SelectionBar } from '../ui/words.tsx'

const STATUS: Record<TopicStatus, [string, string]> = { 'sin-ver': ['Sin ver', ''], 'en-marcha': ['En marcha', 'go'], dominado: ['Dominado', 'ok'] }
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function GrammarHome() {
  const [text, setText] = useState('')
  const q = plain(useDeferredValue(text).trim())
  const data = useLiveQuery(async () => ({ attempts: await db.attempts.where('kind').equals('grammar').toArray(), opened: new Set((await db.topics.toArray()).map((t) => t.id)) }))
  const [all, setAll] = useState<{ grammar: Grammar[]; verbs: Verb[]; phrasals: Phrasal[] } | null>(null)
  useEffect(() => { if (q && !all) void Promise.all([Promise.all(index.grammar.map((g) => loadGrammar(g.id))), loadVerbs(), loadPhrasals()]).then(([grammar, verbs, phrasals]) => setAll({ grammar, verbs, phrasals })) }, [q, all])
  const found = useMemo(() => {
    if (!q || !all) return null
    const has = (...s: string[]) => plain(s.join(' ')).includes(q)
    return {
      topics: all.grammar.flatMap((g) => {
        if (has(g.title, g.summary, ...g.keywords)) return [{ g, where: g.summary }]
        const s = g.sections.find((x) => has(x.title, JSON.stringify(x.blocks)))
        return s ? [{ g, where: s.title }] : g.mistakes.some((m) => has(m.bad, m.good, m.why)) ? [{ g, where: 'Errores típicos' }] : []
      }),
      verbs: all.verbs.filter((v) => has(v.base, ...v.past, ...v.participle, v.es)),
      phrasals: all.phrasals.filter((p) => has(`${p.verb} ${p.particle}`, p.es, p.def)),
    }
  }, [q, all])
  return (
    <div className="main">
      <Bar title="Gramática y vocabulario" back={false} />
      <div className="stack">
        <div className="search"><Search /><input className="field" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Buscar en temas y listas" aria-label="Buscar en temas y listas" /></div>
        {found ? (
          <div className="stack" aria-live="polite">
            {!found.topics.length && !found.verbs.length && !found.phrasals.length && <p>No hay resultados para «{text}».</p>}
            {found.topics.length > 0 && <section className="stack tight"><h2>Temas</h2><ul className="list">{found.topics.map(({ g, where }) => <li key={g.id}><Link className="entry" to={`/gramatica/tema/${g.id}`}><span className="grow"><strong>{g.title}</strong><br /><span className="soft small">{where}</span></span><ChevronRight className="chev" /></Link></li>)}</ul></section>}
            {found.verbs.length > 0 && <section className="stack tight"><h2>Verbos irregulares</h2><ul className="list">{found.verbs.map((v) => <VerbRow key={v.id} v={v} />)}</ul></section>}
            {found.phrasals.length > 0 && <section className="stack tight"><h2>Phrasal verbs</h2><ul className="list">{found.phrasals.map((p) => <PhrasalRow key={p.id} p={p} />)}</ul></section>}
          </div>
        ) : (
          <>
            <section className="stack tight"><h2>Temas</h2><ul className="list">{index.grammar.map((g) => {
              const [name, cls] = STATUS[data ? topicStatus(g.id, data.attempts, data.opened) : 'sin-ver']
              return <li key={g.id}><Link className="entry" to={`/gramatica/tema/${g.id}`}><span className="grow"><strong>{g.title}</strong><br /><span className="soft small">{g.summary}</span></span><span className={`tag ${cls}`}>{name}</span><ChevronRight className="chev" /></Link></li>
            })}</ul></section>
            <section className="stack tight"><h2>Listas</h2><ul className="list">
              <li><Link className="entry" to="/gramatica/verbos"><span className="grow"><strong>Verbos irregulares</strong><br /><span className="soft small">{index.counts.verbs} verbos, por patrón y con prueba</span></span><ChevronRight className="chev" /></Link></li>
              <li><Link className="entry" to="/gramatica/phrasal"><span className="grow"><strong>Phrasal verbs</strong><br /><span className="soft small">{index.counts.phrasals} de nivel B2 a C1</span></span><ChevronRight className="chev" /></Link></li>
            </ul></section>
          </>
        )}
      </div>
    </div>
  )
}

function Blocks({ blocks }: { blocks: Block[] }) {
  return <>{blocks.map((b, i) => {
    switch (b.type) {
      case 'p': return <p key={i}><Md>{b.text}</Md></p>
      case 'note': return <p key={i} className="notice"><Md>{b.text}</Md></p>
      case 'list': return <ul key={i} className="dots">{b.items.map((t, j) => <li key={j}><Md>{t}</Md></li>)}</ul>
      case 'examples': return <ul key={i} className="exs">{b.items.map((x, j) => <li key={j}><span className="en" lang="en"><Md>{x.en}</Md></span>{x.es && <><br /><span className="soft small">{x.es}</span></>}</li>)}</ul>
      case 'table': return <div key={i} className="scroll" tabIndex={0} role="region" aria-label={b.caption ?? 'Tabla'}><table>{b.caption && <caption>{b.caption}</caption>}<thead><tr>{b.head.map((h, j) => <th key={j} scope="col">{h}</th>)}</tr></thead><tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}><Md>{c}</Md></td>)}</tr>)}</tbody></table></div>
    }
  })}</>
}

export function Topic() {
  const { id = '' } = useParams()
  const g = useGrammar(id)
  const draft = useLiveQuery(() => db.drafts.get(id), [id])
  useEffect(() => void openTopic(id), [id])
  const go = <Link className="btn primary" to={`/gramatica/tema/${id}/ejercicios`}><ClipboardCheck />{draft ? 'Seguir con los ejercicios' : `Hacer los ${g.exercises.length} ejercicios`}</Link>
  return (
    <div className="main">
      <Bar title={g.title} sub={g.summary} />
      <article className="stack md" style={{ gap: '1.6rem' }} data-select>
        <div className="row">{go}</div>
        {g.sections.map((s, i) => <section key={i} className="stack"><h2>{s.title}</h2><Blocks blocks={s.blocks} /></section>)}
        <section className="stack"><h2>Errores típicos</h2><ul className="fixes">{g.mistakes.map((m, i) => <li key={i} className="card stack tight"><p className="bad" lang="en"><X />{m.bad}</p><p className="fine" lang="en"><Check />{m.good}</p><p className="soft"><Md>{m.why}</Md></p></li>)}</ul></section>
        <section className="stack"><h2>En el examen</h2><ul className="dots">{g.exam.map((t, i) => <li key={i}><Md>{t}</Md></li>)}</ul></section>
        <div className="row">{go}</div>
      </article>
      <SelectionBar />
    </div>
  )
}

// ----------------------------------------------------------------- Listas

function RowActions({ say, card }: { say: string; card: string }) {
  const c = useLiveQuery(() => db.cards.get(card), [card]), saved = !!c && !c.deleted
  return <div className="acts2">
    {canSpeak && <Ico label={`Escuchar ${say}`} onClick={() => speak(say)}><Volume2 /></Ico>}
    <Ico label={saved ? 'Quitar del repaso' : 'Añadir al repaso'} pressed={saved} onClick={() => { void toggleCard(card); notify(saved ? 'Quitado del repaso.' : 'Añadido al repaso.') }}><RotateCw /></Ico>
  </div>
}
function VerbRow({ v }: { v: Verb }) {
  return <li className="word"><RowActions say={`${v.base}, ${v.past.join(' or ')}, ${v.participle.join(' or ')}`} card={`iv:${v.id}`} />
    <p className="forms" lang="en">{v.base} · {v.past.join(' / ')} · {v.participle.join(' / ')}</p>
    <p><span className="ipa small">/{v.ipa.join('/ · /')}/</span> {v.es}</p>
    <p className="small"><span className="en" lang="en"><Md>{v.example}</Md></span>{v.note && <><br /><span className="soft"><Md>{v.note}</Md></span></>}</p></li>
}
const SEP = { si: 'Separable', no: 'No separable', intransitivo: 'Sin objeto' }
function PhrasalRow({ p }: { p: Phrasal }) {
  return <li className="word"><RowActions say={`${p.verb} ${p.particle}`} card={`pv:${p.id}`} />
    <p><span className="forms" lang="en">{p.verb} {p.particle}</span> <span className="tag">{SEP[p.separable]}</span>{p.register !== 'neutro' && <> <span className="tag">{p.register === 'formal' ? 'Formal' : 'Informal'}</span></>}</p>
    <p>{p.es} <span className="soft small" lang="en">({p.def})</span></p>
    <p className="small"><span className="en" lang="en"><Md>{p.example}</Md></span>{p.note && <><br /><span className="soft"><Md>{p.note}</Md></span></>}</p></li>
}
function Select({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}><option value="">{label}</option>{options.map((o) => <option key={o}>{o}</option>)}</select>
}
const uniq = (a: string[]) => [...new Set(a)].sort((x, y) => x.localeCompare(y, 'es'))

export function Verbs() {
  const list = useVerbs()
  const [text, setText] = useState(''), [pattern, setPattern] = useState('')
  const q = plain(text.trim())
  const shown = list.filter((v) => (!pattern || v.pattern === pattern) && (!q || plain([v.base, ...v.past, ...v.participle, v.es].join(' ')).includes(q)))
  const groups = pattern || q ? [['', shown] as const] : uniq(list.map((v) => v.pattern)).map((p) => [p, shown.filter((v) => v.pattern === p)] as const)
  return (
    <div className="main">
      <Bar title="Verbos irregulares" sub={`${shown.length} verbos`}><Link className="btn" to={`/gramatica/verbos/prueba${pattern ? `?patron=${encodeURIComponent(pattern)}` : ''}`}><ClipboardCheck />Ponme a prueba</Link></Bar>
      <div className="stack">
        <div className="search"><Search /><input className="field" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Verbo o significado" aria-label="Buscar verbo" /></div>
        <div className="filters"><Select label="Todos los patrones" value={pattern} options={uniq(list.map((v) => v.pattern))} onChange={setPattern} /></div>
        {shown.length ? groups.map(([name, items]) => <section key={name} className="stack tight">{name && <h2>{name}</h2>}<ul className="list">{items.map((v) => <VerbRow key={v.id} v={v} />)}</ul></section>) : <p>Ningún verbo coincide.</p>}
      </div>
    </div>
  )
}

export function VerbTest() {
  const list = useVerbs()
  const [params] = useSearchParams()
  const pattern = params.get('patron')
  const deal = () => list.filter((v) => !pattern || v.pattern === pattern).map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).slice(0, 10).map((x) => x[1])
  const [set, setSet] = useState(deal)
  const [i, setI] = useState(0), [past, setPast] = useState(''), [part, setPart] = useState(''), [seen, setSeen] = useState(false), [good, setGood] = useState<boolean[]>([])
  const [from, setFrom] = useState(Date.now())
  const v = set[i]
  const okPast = !!v && matches(past, v.past), okPart = !!v && matches(part, v.participle)
  async function next() {
    const all = [...good, okPast && okPart]
    setGood(all); setPast(''); setPart(''); setSeen(false); setI(i + 1)
    if (i + 1 === set.length) {
      const now = Date.now(), marks = all.map((g, n) => ({ n: n + 1, points: g ? 1 : 0, max: 1 }))
      await saveAttempt({ id: crypto.randomUUID(), kind: 'verbs', ref: 'verbos', mode: 'ritmo', startedAt: from, finishedAt: now, seconds: Math.round((now - from) / 1000), answers: {}, marks, score: all.filter(Boolean).length, max: all.length }, set.filter((_, n) => !all[n]).map((x) => `iv:${x.id}`))
    }
  }
  if (!v) return (
    <div className="main"><Bar title="Prueba de verbos" /><div className="stack" style={{ maxWidth: '34rem' }}>
      <div className="card scorebox"><p><span className="big-n">{good.filter(Boolean).length}</span> de {set.length}</p>{good.includes(false) && <p className="soft">Los fallos ya están en tu repaso.</p>}</div>
      <ul className="list">{set.map((x, n) => <li key={x.id} className="entry">{good[n] ? <Check color="var(--ok)" aria-label="Bien" /> : <X color="var(--bad)" aria-label="Mal" />}<span lang="en">{x.base} · {x.past.join(' / ')} · {x.participle.join(' / ')}</span></li>)}</ul>
      <div className="row"><button type="button" className="btn primary" onClick={() => { setSet(deal()); setI(0); setGood([]); setFrom(Date.now()) }}>Otros diez</button><Link className="btn" to="/gramatica/verbos" replace>Ver la lista</Link></div>
    </div></div>
  )
  const inp = (label: string, val: string, on: (s: string) => void, ok: boolean, right: string[]) => (
    <label className="lbl">{label}<input className={`field ${seen ? (ok ? 'good-in' : 'wrong-in') : ''}`} lang="en" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} readOnly={seen} value={val} onChange={(e) => on(e.target.value)} />{seen && <span>{ok ? 'Correcto' : 'Es'}: <strong lang="en">{right.join(' / ')}</strong></span>}</label>
  )
  return (
    <div className="main">
      <Bar title="Prueba de verbos" sub={`${i + 1} de ${set.length}`} />
      <form className="card stack" style={{ maxWidth: '34rem' }} key={i} onSubmit={(e) => { e.preventDefault(); if (seen) void next(); else setSeen(true) }}>
        <p><strong lang="en" style={{ fontSize: '1.4rem' }}>{v.base}</strong> <span className="soft">{v.es}</span></p>
        {inp('Pasado', past, setPast, okPast, v.past)}{inp('Participio', part, setPart, okPart, v.participle)}
        {seen && <p className="en" lang="en"><Md>{v.example}</Md></p>}
        <div className="row"><button className="btn primary">{seen ? <>Siguiente<ArrowRight /></> : <><Check />Comprobar</>}</button>{seen && canSpeak && <Ico label="Escuchar" onClick={() => speak(`${v.base}, ${v.past[0]}, ${v.participle[0]}`)}><Volume2 /></Ico>}</div>
      </form>
    </div>
  )
}

export function Phrasals() {
  const list = usePhrasals()
  const [text, setText] = useState(''), [verb, setVerb] = useState(''), [particle, setParticle] = useState(''), [topic, setTopic] = useState('')
  const q = plain(text.trim())
  const shown = list.filter((p) => (!verb || p.verb === verb) && (!particle || p.particle.split(' ').includes(particle)) && (!topic || p.topic === topic) && (!q || plain(`${p.verb} ${p.particle} ${p.es} ${p.def}`).includes(q)))
  return (
    <div className="main">
      <Bar title="Phrasal verbs" sub={`${shown.length} de ${list.length}`} />
      <div className="stack">
        <div className="search"><Search /><input className="field" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Phrasal verb o significado" aria-label="Buscar phrasal verb" /></div>
        <div className="filters"><Select label="Verbo" value={verb} options={uniq(list.map((p) => p.verb))} onChange={setVerb} /><Select label="Partícula" value={particle} options={uniq(list.flatMap((p) => p.particle.split(' ')))} onChange={setParticle} /><Select label="Tema" value={topic} options={index.phrasalTopics} onChange={setTopic} />
          {(verb || particle || topic || text) && <button type="button" className="btn quiet" onClick={() => { setVerb(''); setParticle(''); setTopic(''); setText('') }}><X />Quitar filtros</button>}</div>
        {shown.length ? <ul className="list">{shown.map((p) => <PhrasalRow key={p.id} p={p} />)}</ul> : <p>Ninguno coincide con los filtros.</p>}
      </div>
    </div>
  )
}
