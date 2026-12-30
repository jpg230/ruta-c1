import { Fragment, useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Check, ChevronRight, ClipboardCheck, RotateCw, Search, Volume2, X } from 'lucide-react'
import type { Block, Confusable, Family, Grammar, Phrasal, Term, Verb } from '../content/schema.ts'
import { familyForms, index, loadConfusables, loadFamilies, loadGrammar, loadPhrasals, loadTerms, loadVerbs, TERM_LISTS, useConfusables, useFamilies, useGrammar, usePhrasals, useTerms, useVerbs, type TermList } from '../lib/content.ts'
import { canSpeak, speak } from '../lib/audio.ts'
import { db, openTopic, saveAttempt, toggleCard } from '../lib/db.ts'
import { matches } from '../lib/scoring.ts'
import { topicStatus, type TopicStatus } from '../lib/stats.ts'
import { Bar, Ico, Md, notify } from '../ui/base.tsx'
import { SelectionBar } from '../ui/words.tsx'

const STATUS: Record<TopicStatus, [string, string]> = { 'sin-ver': ['Sin ver', ''], 'en-marcha': ['En marcha', 'go'], dominado: ['Dominado', 'ok'] }
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const LISTS: { to: string; title: string; about: string }[] = [
  { to: 'verbos', title: 'Verbos irregulares', about: `${index.counts.verbs} verbos, de la A a la Z o por tipos` },
  { to: 'phrasal', title: 'Phrasal verbs', about: `${index.counts.phrasals} de nivel B2 a C1` },
  ...(['collocations', 'vocabulary', 'connectors'] as TermList[]).map((l) => ({ to: { collocations: 'collocations', vocabulary: 'vocabulario', connectors: 'conectores' }[l], title: TERM_LISTS[l].title, about: `${index.counts[l]} ${TERM_LISTS[l].about}` })),
  { to: 'familias', title: 'Familias de palabras', about: `${index.counts.families} familias para Word formation` },
  { to: 'confusiones', title: 'Falsos amigos y palabras que se confunden', about: `${index.counts.confusables} grupos con la diferencia explicada` },
]
type All = { grammar: Grammar[]; verbs: Verb[]; phrasals: Phrasal[]; terms: Record<TermList, Term[]>; families: Family[]; confusables: Confusable[] }
async function loadAll(): Promise<All> {
  const [grammar, verbs, phrasals, collocations, vocabulary, connectors, families, confusables] = await Promise.all([Promise.all(index.grammar.map((g) => loadGrammar(g.id))), loadVerbs(), loadPhrasals(), loadTerms('collocations'), loadTerms('vocabulary'), loadTerms('connectors'), loadFamilies(), loadConfusables()])
  return { grammar, verbs, phrasals, terms: { collocations, vocabulary, connectors }, families, confusables }
}

export function GrammarHome() {
  const [params, setParams] = useSearchParams()
  const lists = params.get('ver') === 'listas'
  const [text, setText] = useState('')
  const q = plain(useDeferredValue(text).trim())
  const data = useLiveQuery(async () => ({ attempts: await db.attempts.where('kind').equals('grammar').toArray(), opened: new Set((await db.topics.toArray()).map((t) => t.id)) }))
  const [all, setAll] = useState<All | null>(null)
  useEffect(() => { if (q && !all) void loadAll().then(setAll) }, [q, all])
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
      terms: (Object.keys(TERM_LISTS) as TermList[]).map((l) => [l, all.terms[l].filter((t) => has(t.en, t.es))] as const).filter(([, t]) => t.length),
      families: all.families.filter((f) => has(f.base, f.es, ...familyForms(f))),
      confusables: all.confusables.filter((c) => has(...c.items.flatMap((i) => [i.en, i.es]))),
    }
  }, [q, all])
  return (
    <div className="main">
      <Bar title="Gramática y vocabulario" back={false} />
      <div className="stack">
        <div className="search"><Search /><input className="field" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Buscar en temas y listas" aria-label="Buscar en temas y listas" /></div>
        {found ? (
          <div className="stack" aria-live="polite">
            {!Object.values(found).some((x) => x.length) && <p>No hay resultados para «{text}».</p>}
            {found.topics.length > 0 && <section className="stack tight"><h2>Temas</h2><ul className="list">{found.topics.map(({ g, where }) => <li key={g.id}><Link className="entry" to={`/gramatica/tema/${g.id}`}><span className="grow"><strong>{g.title}</strong><br /><span className="soft small">{where}</span></span><ChevronRight className="chev" /></Link></li>)}</ul></section>}
            {found.verbs.length > 0 && <section className="stack tight"><h2>Verbos irregulares</h2><div className="lines"><ul>{found.verbs.map((v) => <VerbRow key={v.id} v={v} />)}</ul></div></section>}
            {found.phrasals.length > 0 && <section className="stack tight"><h2>Phrasal verbs</h2><div className="lines"><ul>{found.phrasals.map((p) => <PhrasalRow key={p.id} p={p} />)}</ul></div></section>}
            {found.terms.map(([l, list]) => <section key={l} className="stack tight"><h2>{TERM_LISTS[l].title}</h2><div className="lines"><ul>{list.map((t) => <TermRow key={t.id} t={t} list={l} />)}</ul></div></section>)}
            {found.families.length > 0 && <section className="stack tight"><h2>Familias de palabras</h2><div className="lines"><ul>{found.families.map((f) => <FamilyRow key={f.id} f={f} />)}</ul></div></section>}
            {found.confusables.length > 0 && <section className="stack tight"><h2>Falsos amigos y palabras que se confunden</h2><div className="lines"><ul>{found.confusables.map((c) => <ConfusableRow key={c.id} c={c} />)}</ul></div></section>}
          </div>
        ) : (
          <>
            <div className="seg" role="group" aria-label="Ver" style={{ justifySelf: 'start' }}><button type="button" aria-pressed={!lists} onClick={() => setParams({}, { replace: true })}>Temas ({index.grammar.length})</button><button type="button" aria-pressed={lists} onClick={() => setParams({ ver: 'listas' }, { replace: true })}>Listas ({LISTS.length})</button></div>
            {lists ? <ul className="list">{LISTS.map((l) => <li key={l.to}><Link className="entry" to={`/gramatica/${l.to}`}><span className="grow"><strong>{l.title}</strong><br /><span className="soft small">{l.about}</span></span><ChevronRight className="chev" /></Link></li>)}</ul>
            : <ul className="list">{index.grammar.map((g) => {
              const [name, cls] = STATUS[data ? topicStatus(g.id, data.attempts, data.opened) : 'sin-ver']
              return <li key={g.id}><Link className="entry" to={`/gramatica/tema/${g.id}`}><span className="grow"><strong>{g.title}</strong><br /><span className="soft small">{g.summary}</span></span><span className={`tag ${cls}`}>{name}</span><ChevronRight className="chev" /></Link></li>
            })}</ul>}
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

const wide = window.matchMedia('(min-width: 900px)')
const useWide = () => useSyncExternalStore((f) => { wide.addEventListener('change', f); return () => wide.removeEventListener('change', f) }, () => wide.matches)

function RowActions({ say, card, wide }: { say: string; card: string; wide?: boolean }) {
  const c = useLiveQuery(() => db.cards.get(card), [card]), saved = !!c && !c.deleted
  const toggle = () => { void toggleCard(card); notify(saved ? 'Quitado del repaso.' : 'Añadido al repaso.') }
  const label = saved ? 'Quitar del repaso' : 'Añadir al repaso'
  if (wide) return <div className="row">
    {canSpeak && <button type="button" className="btn quiet" onClick={() => speak(say)}><Volume2 />Escuchar</button>}
    <button type="button" className="btn quiet" aria-pressed={saved} onClick={toggle}><RotateCw />{label}</button>
  </div>
  return <div className="acts2">
    {canSpeak && <Ico label={`Escuchar ${say}`} onClick={() => speak(say)}><Volume2 /></Ico>}
    <Ico label={label} pressed={saved} onClick={toggle}><RotateCw /></Ico>
  </div>
}
/** Fila de lista: lo esencial a la vista y el resto al tocarla. En pantallas anchas los botones están siempre visibles. */
function Row({ kind, say, card, cells, more }: { kind: string; say: string; card: string; cells: ReactNode; more?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const desk = useWide()
  return <li className={`line ${kind}`}>
    <button type="button" className="cells" aria-expanded={open} onClick={() => setOpen(!open)}>{cells}</button>
    {desk && <RowActions say={say} card={card} />}
    {open && <div className="more stack tight">{more}{!desk && <RowActions wide say={say} card={card} />}</div>}
  </li>
}
/** Puntos de corte invisibles para que las palabras largas se partan bien en columnas estrechas. */
const soft = (s: string) => s.replace(/\b(mis|under|over|with|broad)(?=[a-z]{5})/g, '$1\u00ad').replace(/(under)(?=st(?:an|oo)d)/g, '$1\u00ad').replace(/\(se\)/g, '\u200b(se)')
function VerbRow({ v }: { v: Verb }) {
  return <Row kind="verb" say={`${v.base}, ${v.past.join(' or ')}, ${v.participle.join(' or ')}`} card={`iv:${v.id}`}
    cells={<><strong lang="en">{soft(v.base)}</strong><span lang="en">{soft(v.past.join(' / '))}</span><span lang="en">{soft(v.participle.join(' / '))}</span><span className="soft">{soft(v.es)}</span></>}
    more={<><p className="ipa small">/{v.ipa.join('/ · /')}/</p><p className="en" lang="en"><Md>{v.example}</Md></p>{v.note && <p className="soft small"><Md>{v.note}</Md></p>}</>} />
}
const SEP = { si: 'Separable', no: 'No separable', intransitivo: 'Sin objeto' }
function PhrasalRow({ p }: { p: Phrasal }) {
  return <Row kind="phrasal" say={`${p.verb} ${p.particle}`} card={`pv:${p.id}`}
    cells={<><strong lang="en">{p.verb} {p.particle}</strong><span>{p.es}</span><span className="wide en small" lang="en"><Md>{p.example}</Md></span>{p.note && <span className="wide soft small"><Md>{p.note}</Md></span>}</>}
    more={<><p className="small soft" lang="en">{p.def}</p><p className="row"><span className="tag">{SEP[p.separable]}</span>{p.register !== 'neutro' && <span className="tag">{p.register === 'formal' ? 'Formal' : 'Informal'}</span>}</p>{p.use && <p className="small"><Md>{p.use}</Md></p>}</>} />
}
const Tag = ({ register }: { register?: string }) => register ? <> <span className="tag">{register === 'formal' ? 'Formal' : 'Informal'}</span></> : null
function TermRow({ t, list }: { t: Term; list: TermList }) {
  return <Row kind="phrasal" say={t.en.replace(/…/g, ', ')} card={`${TERM_LISTS[list].card}:${t.id}`}
    cells={<><strong lang="en">{t.en}</strong><span>{t.es}<Tag register={t.register} /></span><span className="wide en small" lang="en"><Md>{t.example}</Md></span>{t.note && <span className="wide soft small"><Md>{t.note}</Md></span>}</>} />
}
const KINDS = [['noun', 'sust.'], ['verb', 'verbo'], ['adj', 'adj.'], ['adv', 'adv.']] as const
function FamilyRow({ f }: { f: Family }) {
  return <Row kind="phrasal" say={familyForms(f).join(', ')} card={`wf:${f.id}`}
    cells={<><strong lang="en">{f.base}</strong><span>{f.es}</span><span className="wide forms small">{KINDS.map(([k, name]) => f[k] && <span key={k}><span className="soft">{name}</span> <span lang="en">{f[k].join(', ')}</span></span>)}</span>{f.note && <span className="wide soft small"><Md>{f.note}</Md></span>}</>}
    more={<p className="en" lang="en"><Md>{f.example}</Md></p>} />
}
function ConfusableRow({ c }: { c: Confusable }) {
  return <Row kind="phrasal" say={c.items.map((i) => i.en).join(', ')} card={`cf:${c.id}`}
    cells={<>{c.items.map((i) => <Fragment key={i.en}><strong lang="en">{i.en}</strong><span>{i.es}</span><span className="wide en small" lang="en"><Md>{i.example}</Md></span></Fragment>)}{c.note && <span className="wide soft small"><Md>{c.note}</Md></span>}</>} />
}
function Select({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}><option value="">{label}</option>{options.map((o) => <option key={o}>{o}</option>)}</select>
}
const uniq = (a: string[]) => [...new Set(a)].sort((x, y) => x.localeCompare(y, 'es'))

const VerbHead = () => <div className="vhead" aria-hidden="true"><span>Infinitivo</span><span>Pasado</span><span>Participio</span><span>Español</span></div>
const byBase = (a: Verb, b: Verb) => a.base.localeCompare(b.base, 'en')

export function Verbs() {
  const list = useVerbs()
  const [params, setParams] = useSearchParams()
  const grouped = params.get('orden') === 'tipo'
  const [text, setText] = useState('')
  const q = plain(useDeferredValue(text).trim())
  const shown = useMemo(() => list.filter((v) => !q || plain([v.base, ...v.past, ...v.participle, v.es].join(' ')).includes(q)).sort(byBase), [list, q])
  const order = (tipo: boolean) => setParams(tipo ? { orden: 'tipo' } : {}, { replace: true })
  return (
    <div className="main">
      <Bar title="Verbos irregulares" sub={`${shown.length} verbos`}><Link className="btn" to="/gramatica/verbos/prueba"><ClipboardCheck />Prueba</Link></Bar>
      <div className="stack">
        <div className="search"><Search /><input className="field" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Verbo o significado" aria-label="Buscar verbo" /></div>
        <div className="seg" role="group" aria-label="Orden" style={{ justifySelf: 'start' }}><button type="button" aria-pressed={!grouped} onClick={() => order(false)}>Todos, A-Z</button><button type="button" aria-pressed={grouped} onClick={() => order(true)}>Por tipos</button></div>
        {!shown.length ? <p>Ningún verbo coincide.</p>
          : !grouped ? <div className="lines"><VerbHead /><ul>{shown.map((v) => <VerbRow key={v.id} v={v} />)}</ul></div>
          : uniq(shown.map((v) => v.pattern)).map((name) => <section key={name} className="stack tight">
            <div className="row between"><h2>{name}</h2><Link className="btn quiet" to={`/gramatica/verbos/prueba?patron=${encodeURIComponent(name)}`} aria-label={`Ponme a prueba: ${name}`}><ClipboardCheck />Prueba</Link></div>
            <div className="lines"><VerbHead /><ul>{shown.filter((v) => v.pattern === name).map((v) => <VerbRow key={v.id} v={v} />)}</ul></div>
          </section>)}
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
  const q = plain(useDeferredValue(text).trim())
  const shown = useMemo(() => list.filter((p) => (!verb || p.verb === verb) && (!particle || p.particle.split(' ').includes(particle)) && (!topic || p.topic === topic) && (!q || plain(`${p.verb} ${p.particle} ${p.es} ${p.def}`).includes(q))).sort((a, b) => `${a.verb} ${a.particle}`.localeCompare(`${b.verb} ${b.particle}`, 'en')), [list, verb, particle, topic, q])
  return (
    <div className="main">
      <Bar title="Phrasal verbs" sub={`${shown.length} de ${list.length}`} />
      <div className="stack">
        <div className="search"><Search /><input className="field" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Phrasal verb o significado" aria-label="Buscar phrasal verb" /></div>
        <div className="filters three"><Select label="Verbo" value={verb} options={uniq(list.map((p) => p.verb))} onChange={setVerb} /><Select label="Partícula" value={particle} options={uniq(list.flatMap((p) => p.particle.split(' ')))} onChange={setParticle} /><Select label="Tema" value={topic} options={index.phrasalTopics} onChange={setTopic} />
          {(verb || particle || topic || text) && <button type="button" className="btn quiet" onClick={() => { setVerb(''); setParticle(''); setTopic(''); setText('') }}><X />Quitar filtros</button>}</div>
        {shown.length ? <div className="lines"><ul>{shown.map((p) => <PhrasalRow key={p.id} p={p} />)}</ul></div> : <p>Ninguno coincide con los filtros.</p>}
      </div>
    </div>
  )
}

/** Buscador y filtro comunes a las listas agrupadas. */
function Grouped<T>({ title, list, group, hay, filter, row }: { title: string; list: T[]; group: (x: T) => string; hay: (x: T) => string; filter: string; row: (x: T) => ReactNode }) {
  const [text, setText] = useState(''), [only, setOnly] = useState('')
  const q = plain(useDeferredValue(text).trim())
  const groups = useMemo(() => [...new Set(list.map(group))], [list]) // eslint-disable-line
  const shown = useMemo(() => list.filter((x) => (!only || group(x) === only) && (!q || plain(hay(x)).includes(q))), [list, only, q]) // eslint-disable-line
  return (
    <div className="main">
      <Bar title={title} sub={`${shown.length} de ${list.length}`} />
      <div className="stack">
        <div className="search"><Search /><input className="field" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Inglés o español" aria-label="Buscar en la lista" /></div>
        {groups.length > 1 && <div className="filters"><Select label={filter} value={only} options={groups} onChange={setOnly} />{(only || text) && <button type="button" className="btn quiet" onClick={() => { setOnly(''); setText('') }}><X />Quitar filtros</button>}</div>}
        {!shown.length && <p>Nada coincide con la búsqueda.</p>}
        {groups.map((g) => { const xs = shown.filter((x) => group(x) === g); return xs.length > 0 && <section key={g} className="stack tight">{groups.length > 1 && <h2>{g}</h2>}<div className="lines"><ul>{xs.map(row)}</ul></div></section> })}
      </div>
    </div>
  )
}
export function Terms({ list }: { list: TermList }) {
  return <Grouped title={TERM_LISTS[list].title} list={useTerms(list)} group={(t) => t.topic} hay={(t) => `${t.en} ${t.es}`} filter={TERM_LISTS[list].filter} row={(t) => <TermRow key={t.id} t={t} list={list} />} />
}
export function Families() {
  return <Grouped title="Familias de palabras" list={useFamilies()} group={() => ''} hay={(f) => `${f.base} ${f.es} ${familyForms(f).join(' ')}`} filter="" row={(f) => <FamilyRow key={f.id} f={f} />} />
}
export function Confusables() {
  return <Grouped title="Falsos amigos y palabras que se confunden" list={useConfusables()} group={(c) => c.kind} hay={(c) => c.items.map((i) => `${i.en} ${i.es}`).join(' ')} filter="Tipo" row={(c) => <ConfusableRow key={c.id} c={c} />} />
}
