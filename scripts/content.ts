// Valida todo el contenido y genera el índice que usa la app.
//   node scripts/content.ts                valida y genera src/generated/index.json
//   node scripts/content.ts --report       añade extensiones y reparto de letras
//   node scripts/content.ts --blind DIR    exporta los ejercicios SIN soluciones para la revisión a ciegas
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs'
import { join, basename } from 'node:path'
import { z } from 'zod'
import { Exercise, Grammar, Verb, Phrasal, Term, Family, Confusable, Writing, Speaking, LevelTest } from '../src/content/schema.ts'
import { countRunning, countWords, fullAnswers, scoreExercise, scoreGrammar, questionsOf, total, partMax, normalise } from '../src/lib/scoring.ts'

const root = join(import.meta.dirname, '..')
const args = process.argv.slice(2)
const errors: string[] = []
const warnings: string[] = []
const err = (id: string, m: string) => errors.push(`${id}: ${m}`)
const warn = (id: string, m: string) => warnings.push(`${id}: ${m}`)

function load<T>(dir: string, schema: z.ZodType<T>): T[] {
  const path = join(root, 'content', dir)
  if (!existsSync(path)) return []
  return readdirSync(path).filter((f) => f.endsWith('.json')).sort().flatMap((f) => {
    let data: unknown
    try { data = JSON.parse(readFileSync(join(path, f), 'utf8')) } catch (e) { err(f, `JSON no válido: ${(e as Error).message}`); return [] }
    const r = schema.safeParse(data)
    if (!r.success) { err(f, z.prettifyError(r.error)); return [] }
    if ((r.data as { id: string }).id !== basename(f, '.json')) err(f, 'el id no coincide con el nombre del archivo')
    return [r.data]
  })
}
function loadList<T extends { id: string }>(file: string, schema: z.ZodType<T>): T[] {
  const path = join(root, 'content/lists', file)
  if (!existsSync(path)) return []
  const r = z.array(schema).safeParse(JSON.parse(readFileSync(path, 'utf8')))
  if (!r.success) { err(file, z.prettifyError(r.error)); return [] }
  return r.data
}

const exercises = load('exercises', Exercise)
const grammar = load('grammar', Grammar).sort((a, b) => a.order - b.order)
const writing = load('writing', Writing)
const speaking = load('speaking', Speaking)
const verbs = loadList('irregular-verbs.json', Verb)
const phrasals = loadList('phrasal-verbs.json', Phrasal)
const terms = { collocations: loadList('collocations.json', Term), connectors: loadList('connectors.json', Term), vocabulary: loadList('vocabulary.json', Term) }
const families = loadList('word-families.json', Family)
const confusables = loadList('confusables.json', Confusable)

// ------------------------------------------------------------- Comprobaciones

const seen = new Set<string>()
for (const x of [...exercises, ...grammar, ...writing, ...speaking]) { if (seen.has(x.id)) err(x.id, 'id repetido'); seen.add(x.id) }
for (const list of [verbs, phrasals, ...Object.values(terms), families, confusables]) { const s = new Set<string>(); for (const x of list) { if (s.has(x.id)) err(x.id, 'id repetido'); s.add(x.id) } }

const bold = (s: string) => [...s.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1].toLowerCase())
for (const [name, list] of Object.entries(terms)) {
  const words = new Set<string>()
  for (const x of list) {
    if (!bold(x.example).length) err(`${name} ${x.id}`, 'el ejemplo no marca la expresión en negrita')
    if (words.has(x.en.toLowerCase())) err(`${name} ${x.id}`, 'entrada repetida'); words.add(x.en.toLowerCase())
  }
}
for (const x of families) {
  const all = [x.noun, x.verb, x.adj, x.adv].flatMap((f) => f ?? []).map((w) => w.toLowerCase()), b = bold(x.example)
  if (new Set(all).size < 2) err(x.id, 'familia con menos de dos formas')
  if (b.length !== 1 || !all.some((w) => b[0].startsWith(w.slice(0, -1))))    // admite plurales y tiempos verbales
    err(x.id, `la negrita del ejemplo («${b}») no es una forma de la familia`)
  if (b[0] === x.base.toLowerCase()) err(x.id, 'el ejemplo usa la palabra de partida')
}
for (const x of confusables) for (const i of x.items) if (bold(i.example).length !== 1) err(x.id, `«${i.en}»: el ejemplo debe marcar una palabra en negrita`)

/** Extensión admitida (palabras), a partir de las muestras oficiales. */
const LENGTH: Record<string, [number, number]> = {
  rue1: [145, 215], rue2: [145, 215], rue3: [140, 210], rue5: [650, 850], rue6: [480, 640], rue7: [720, 920], rue8: [560, 760],
  lis2: [430, 600], lis3: [650, 860], lis4: [450, 640],
}
/** Partes en las que un texto o párrafo solo puede usarse una vez. */
const topics = new Set(grammar.map((g) => g.id))
const letters: Record<string, Record<string, number>> = {}
const lengths: Record<string, number> = {}

const strip = (t: string) => t.replace(/\{\{\d+\}\}/g, 'x')
function corpus(ex: Exercise): string[] {
  switch (ex.part) {
    case 'rue1': case 'rue2': case 'rue3': return ex.text
    case 'rue4': return ex.questions.map((q) => q.lead)
    case 'rue5': return ex.text
    case 'rue6': case 'rue8': return ex.sections.map((s) => s.body)
    case 'rue7': return [...ex.text.filter((t) => typeof t === 'string'), ...ex.options.map((o) => o.body)]
    case 'lis1': return ex.extracts.flatMap((e) => e.script.map((t) => t.t))
    default: return ex.script.map((t) => t.t)
  }
}

for (const ex of exercises) {
  const body = corpus(ex)
  const qs = questionsOf(ex) as (ReturnType<typeof questionsOf>[number] & { answer?: string; options?: string[]; others?: unknown; evidence?: string[]; stem?: string })[]
  qs.forEach((q, i) => { if (q.n !== i + 1) err(ex.id, `numeración: se esperaba ${i + 1} y hay ${q.n}`) })
  for (const q of qs) if (q.grammar && !topics.has(q.grammar)) err(ex.id, `pregunta ${q.n}: el tema «${q.grammar}» no existe`)

  if ('text' in ex && ex.part !== 'rue5' && ex.part !== 'rue7') {
    const gaps = [...ex.text.join(' ').matchAll(/\{\{(\d+)\}\}/g)].map((m) => +m[1])
    if (gaps.join() !== '0,1,2,3,4,5,6,7,8') err(ex.id, `huecos incorrectos: ${gaps}`)
  }
  if (ex.part === 'rue7') {
    const gaps = ex.text.filter((t) => typeof t === 'number')
    if (gaps.join() !== '1,2,3,4,5,6') err(ex.id, `huecos incorrectos: ${gaps}`)
    if (new Set(qs.map((q) => q.answer)).size !== 6) err(ex.id, 'hay un párrafo repetido en la solución')
    const sizes = ex.options.map((o) => countRunning(o.body))
    if (Math.max(...sizes) > 1.6 * Math.min(...sizes)) warn(ex.id, `párrafos de extensión desigual: ${sizes}`)
  }
  if (ex.part === 'lis4') for (const half of [qs.slice(0, 5), qs.slice(5)]) if (new Set(half.map((q) => q.answer)).size !== 5) err(ex.id, 'una opción se repite en la misma tarea')

  // Explicación de todas las opciones incorrectas
  for (const q of qs) {
    if (q.answer) {
      ;((letters[ex.part] ??= {})[q.answer] ??= 0), letters[ex.part][q.answer]++
      if (q.options) {
        const all = q.options.map((_, i) => 'ABCDEFGH'[i])
        if (!all.includes(q.answer)) err(ex.id, `pregunta ${q.n}: la respuesta ${q.answer} no existe`)
        const missing = all.filter((l) => l !== q.answer && !(q.others as Record<string, string>)[l])
        if (missing.length) err(ex.id, `pregunta ${q.n}: falta explicar ${missing}`)
        if ((q.others as Record<string, string>)[q.answer]) err(ex.id, `pregunta ${q.n}: la correcta aparece entre las incorrectas`)
        if (new Set(q.options.map(normalise)).size !== q.options.length) err(ex.id, `pregunta ${q.n}: opciones repetidas`)
      }
    }
    for (const e of q.evidence ?? []) if (!body.some((t) => t.includes(e))) err(ex.id, `pregunta ${q.n}: la cita no está en el texto: «${e}»`)
    // La opción correcta no puede repetir tres palabras seguidas del original
    if (['rue5', 'lis1', 'lis3'].includes(ex.part) && q.options) {
      const correct = normalise(q.options['ABCDEFGH'.indexOf(q.answer!)]).split(' ')
      const source = normalise(body.join(' '))
      for (let i = 0; i + 4 <= correct.length; i++) { const g = correct.slice(i, i + 4).join(' '); if (source.includes(g)) warn(ex.id, `pregunta ${q.n}: la correcta repite «${g}»`) }
    }
  }

  if (ex.part === 'rue4') for (const q of ex.questions) {
    const full = fullAnswers(q)
    if (!full.length) err(ex.id, `pregunta ${q.n}: ninguna respuesta cumple el límite de 3 a 6 palabras`)
    for (const a of full) if (!normalise(a).split(' ').includes(normalise(q.key))) err(ex.id, `pregunta ${q.n}: «${a}» no contiene ${q.key}`)
    const n = countWords(`${q.sets[0].first[0]} ${q.sets[0].second[0]}`)
    if (n < 3 || n > 6) err(ex.id, `pregunta ${q.n}: la respuesta modelo tiene ${n} palabras`)
  }
  if (ex.part === 'lis2') for (const q of ex.questions) {
    if (countWords(q.answers[0]) > 3) err(ex.id, `pregunta ${q.n}: respuesta de más de tres palabras`)
    if (!normalise(body.join(' ')).includes(normalise(q.answers[0]))) err(ex.id, `pregunta ${q.n}: la respuesta no se oye tal cual`)
  }

  // La propia solución tiene que obtener la máxima puntuación
  const key = Object.fromEntries(ex.part === 'rue4'
    ? ex.questions.map((q) => [q.n, fullAnswers(q)[0] ?? ''])
    : qs.map((q) => [q.n, q.answer ?? (q as unknown as { answers: string[] }).answers[0]]))
  const t = total(scoreExercise(ex, key))
  if (t.score !== partMax(ex.part)) err(ex.id, `la solución obtiene ${t.score} de ${partMax(ex.part)}`)

  lengths[ex.id] = body.reduce((n, t2) => n + countRunning(strip(t2)), 0)
  const range = LENGTH[ex.part]
  if (range && (lengths[ex.id] < range[0] || lengths[ex.id] > range[1])) err(ex.id, `extensión de ${lengths[ex.id]} palabras, fuera de ${range.join('-')}`)
}

for (const [part, count] of Object.entries(letters)) {
  const n = Object.values(count).reduce((a, b) => a + b, 0)
  for (const [l, c] of Object.entries(count)) if (n >= 8 && c / n > 0.45) warn(part, `la letra ${l} es correcta en ${c} de ${n}`)
}

// Textos repetidos: secuencias de ocho palabras compartidas entre ejercicios
const shingles = new Map<string, string>()
for (const x of [...exercises.map((e) => ({ id: e.id, t: corpus(e) })), ...grammar.map((g) => ({ id: g.id, t: g.exercises.map((q) => ('prompt' in q ? q.prompt : q.lead)) }))]) {
  for (const t of x.t) {
    const w = normalise(strip(t)).split(' ')
    for (let i = 0; i + 8 <= w.length; i++) {
      const g = w.slice(i, i + 8).join(' '), prev = shingles.get(g)
      if (prev && prev !== x.id) { err(x.id, `texto repetido con ${prev}: «${g}»`); break }
      shingles.set(g, x.id)
    }
  }
}

for (const g of grammar) {
  g.exercises.forEach((q, i) => {
    if (q.n !== i + 1) err(g.id, `numeración en el ejercicio ${i + 1}`)
    if (q.type === 'choice') for (const [j] of q.options.entries()) { const l = 'ABCD'[j]; if (l !== q.answer && !q.others[l]) err(g.id, `ejercicio ${q.n}: falta explicar ${l}`) }
    if (q.type === 'gap' && (q.prompt.match(/___/g) ?? []).length !== 1) err(g.id, `ejercicio ${q.n}: debe tener un hueco ___`)
  })
  const key = Object.fromEntries(g.exercises.map((q) => [q.n, q.type === 'choice' ? q.answer : q.answers[0]]))
  if (total(scoreGrammar(g.exercises, key)).score !== g.exercises.length) err(g.id, 'la solución no obtiene la máxima puntuación')
}
for (const w of writing) if (w.model) {
  const n = w.model.text.reduce((a, t) => a + countRunning(t), 0)
  if (n < 220 || n > 260) err(w.id, `el modelo tiene ${n} palabras`)
  for (const c of w.model.comments) if (!w.model.text.some((t) => t.includes(c.quote))) err(w.id, `cita ausente: «${c.quote}»`)
}
for (const s of speaking) for (const p of s.part2.flatMap((x) => x.photos)) if (!existsSync(join(root, 'public/photos', p.file))) warn(s.id, `falta la foto ${p.file}`)

// Audios
const manifestPath = join(root, 'public/audio/manifest.json')
const manifest: Record<string, { seconds: number; hash: string; turns: number[] }> = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {}
// Un Listening sin audio no se enseña en la app: se avisa y se deja fuera del índice.
const silent = new Set<string>()
for (const ex of exercises) {
  const ids = ex.part === 'lis1' ? ex.extracts.map((e) => e.audio) : 'audio' in ex ? [ex.audio] : []
  for (const src of ex.part === 'lis1' ? ex.extracts : 'speakers' in ex ? [ex] : []) for (const s of Object.values(src.speakers))
    if (!existsSync(join(root, 'tools/audio/voces', `${s.voice}.wav`))) err(ex.id, `no existe la voz ${s.voice}`)
  for (const a of ids) if (!manifest[a] || !existsSync(join(root, 'public/audio', `${a}.mp3`))) silent.add(ex.id)
}
if (silent.size) warn('listening', `sin audio y por tanto ocultos: ${[...silent].join(', ')}`)

// Prueba de nivel
const level = LevelTest.parse(JSON.parse(readFileSync(join(root, 'content/level-test.json'), 'utf8')))
const LISTS = ['phrasal', 'collocations', 'confusiones']
const levelItems = [...level.language, ...level.reading.questions, ...level.listening.flatMap((x) => x.questions)]
levelItems.forEach((q, i) => {
  if (q.n !== i + 1) err('level-test', `la pregunta ${q.n} debería ser la ${i + 1}`)
  if ('ABCD'.indexOf(q.answer) >= q.options.length) err('level-test', `${q.n}: letra fuera de rango`)
  if ('topic' in q && !LISTS.includes(q.topic) && !grammar.some((g) => g.id === q.topic)) err('level-test', `${q.n}: no existe el tema ${q.topic}`)
})
const levelReady = level.listening.every((x) => manifest[x.audio] && existsSync(join(root, 'public/audio', `${x.audio}.mp3`)))
if (!levelReady) warn('level-test', 'faltan sus audios: la prueba de nivel no se mostrará')

// Simulacros: cada uno completo y todo su contenido marcado como reservado
for (const ex of exercises) if (/-m\d$/.test(ex.id) !== !!ex.mock) err(ex.id, 'los simulacros llevan "mock": true y un id terminado en -m1, -m2 o -m3')

// ------------------------------------------------------------------ Salidas

if (args[0] === '--blind') {
  mkdirSync(args[1], { recursive: true })
  const drop = new Set(['why', 'others', 'evidence', 'answer', 'answers', 'grammar', 'sets', 'spare', 'voice', 'level'])
  const clean = (v: unknown): unknown => Array.isArray(v) ? v.map(clean) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !drop.has(k)).map(([k, x]) => [k, k === 'example' ? x : clean(x)])) : v
  for (const ex of exercises) writeFileSync(join(args[1], `${ex.id}.json`), JSON.stringify(clean(ex), null, 1))
  writeFileSync(join(args[1], 'level-test.json'), JSON.stringify(clean(level), null, 1))
  for (const g of grammar) writeFileSync(join(args[1], `grammar-${g.id}.json`), JSON.stringify(clean({ id: g.id, exercises: g.exercises }), null, 1))
}

//   node scripts/content.ts --check FILE   compara con la clave las respuestas de una revisión a ciegas
if (args[0] === '--check') {
  const given = JSON.parse(readFileSync(args[1], 'utf8')) as Record<string, Record<string, string | string[]>>
  let same = 0, all = 0
  for (const [id, answers] of Object.entries(given)) {
    if (id === 'level-test') { for (const q of levelItems) { all++; if ([answers[q.n]].flat()[0] === q.answer) same++; else console.log(`DISTINTA  ${id} ${q.n}: «${answers[q.n]}»`) } continue }
    const ex = exercises.find((e) => e.id === id), g = grammar.find((x) => `grammar-${x.id}` === id || x.id === id)
    if (!ex && !g) { console.log(`?? ${id}`); continue }
    const items = ex ? questionsOf(ex) : g!.exercises
    for (const q of items) {
      const mine = [answers[q.n] ?? ''].flat()
      const mark = (a: string) => ex ? scoreExercise(ex, { [q.n]: a }).find((m) => m.n === q.n)! : scoreGrammar(g!.exercises, { [q.n]: a }).find((m) => m.n === q.n)!
      const results = mine.map((a) => ({ a, ok: mark(a).points === mark(a).max }))
      all++
      if (results[0]?.ok) same++; else console.log(`DISTINTA  ${id} ${q.n}: «${mine[0]}»`)
      const extra = results.slice(1).filter((r) => !r.ok).map((r) => r.a)
      if (extra.length) console.log(`no admitidas  ${id} ${q.n}: ${extra.join(' | ')}`)
    }
  }
  console.log(`${same} de ${all} coinciden con la clave`)
}

if (args[0] === '--report') {
  console.table(lengths)
  console.table(letters)
}

const strings = new Intl.Collator('es')
const index = {
  exercises: exercises.filter((e) => !silent.has(e.id)).map((e) => ({ id: e.id, part: e.part, title: e.title, level: e.level, topic: e.topic, ...(e.mock ? { mock: true } : {}), ...('text' in e || 'sections' in e ? { words: lengths[e.id] } : {}) })),
  grammar: grammar.map((g) => ({ id: g.id, title: g.title, summary: g.summary, keywords: g.keywords, exercises: g.exercises.length })),
  writing: writing.map((w) => ({ id: w.id, part: w.part, type: w.type, title: w.title, model: !!w.model })),
  speaking: speaking.map((s) => ({ id: s.id, title: s.title })),
  counts: { verbs: verbs.length, phrasals: phrasals.length, collocations: terms.collocations.length, connectors: terms.connectors.length, vocabulary: terms.vocabulary.length, families: families.length, confusables: confusables.length },
  audio: manifest,
  levelTest: levelReady,
  phrasalTopics: [...new Set(phrasals.map((p) => p.topic))].sort(strings.compare),
}
mkdirSync(join(root, 'src/generated'), { recursive: true })
writeFileSync(join(root, 'src/generated/index.json'), JSON.stringify(index))

for (const w of warnings) console.warn('aviso  ' + w)
for (const e of errors) console.error('ERROR  ' + e)
console.log(`${exercises.length} ejercicios de examen, ${grammar.length} temas de gramática (${grammar.reduce((n, g) => n + g.exercises.length, 0)} ejercicios), ${verbs.length} verbos, ${phrasals.length} phrasal verbs, ${terms.collocations.length} collocations, ${families.length} familias, ${confusables.length} grupos de palabras confusas, ${terms.connectors.length} conectores, ${terms.vocabulary.length} de vocabulario, ${writing.length} de Writing, ${speaking.length} de Speaking.`)
if (errors.length) { console.error(`${errors.length} errores.`); process.exit(1) }
