import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Copy, Download, ExternalLink, FileDown, FileUp, Trash2, X } from 'lucide-react'
import { index, exerciseInfo, loadExercise, loadGrammar, topicInfo } from '../lib/content.ts'
import { db, deleteEverything, exportProgress, importProgress, toggleFlag } from '../lib/db.ts'
import { downloadAudio, savedAudios } from '../lib/audio.ts'
import { copyText } from '../lib/claude.ts'
import { setSettings, useSettings, type Settings as S } from '../lib/settings.ts'
import { describe, describeGrammar } from '../exam/describe.ts'
import { canInstall, install, useInstall } from '../lib/install.ts'
import { AccountSection } from './Account.tsx'
import { useAccount, wipeAccount } from '../lib/account.ts'
import { Bar, Dialog, Ico, notify } from '../ui/base.tsx'

/** Descarga de los audios para usarlos sin conexión, solo si se pide. */
export function DownloadAudios() {
  const ids = Object.keys(index.audio)
  const [saved, setSaved] = useState<Set<string> | null>(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false)
  useEffect(() => void savedAudios().then(setSaved), [])
  if (!ids.length || !saved) return null
  const left = ids.filter((i) => !saved.has(i))
  const mb = (left.reduce((s, i) => s + index.audio[i].seconds, 0) * 8000) / 1e6
  if (!left.length) return <p className="soft small row"><Check style={{ width: 18 }} />Los audios ya están en este dispositivo.</p>
  return <div className="stack tight"><button type="button" className="btn" style={{ justifySelf: 'start' }} disabled={busy} onClick={async () => {
    setBusy(true); setFailed(false)
    try { for (const id of left) { await downloadAudio(id); setSaved(await savedAudios()) } } catch { setFailed(true) } finally { setBusy(false) }
  }}><Download />{busy ? `Descargando… ${ids.length - left.length} de ${ids.length}` : `Descargar los audios (${Math.max(1, Math.round(mb))} MB)`}</button>{failed && <p className="error">No se han podido descargar todos. Comprueba la conexión y vuelve a intentarlo.</p>}</div>
}

function Choice<K extends keyof S>({ name, label, options }: { name: K; label: string; options: [S[K], string][] }) {
  const s = useSettings()
  return <div className="stack tight"><h3>{label}</h3><div className="seg" role="group" aria-label={label} style={{ justifySelf: 'start' }}>{options.map(([v, n]) => <button key={v} type="button" aria-pressed={s[name] === v} onClick={() => setSettings({ [name]: v } as Partial<S>)}>{n}</button>)}</div></div>
}

export default function Settings() {
  const flags = useLiveQuery(() => db.flags.filter((f) => !f.deleted).toArray())
  const [ask, setAsk] = useState(false), [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const inst = useInstall(), account = useAccount()
  async function save() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(await exportProgress())], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `ruta-c1-${new Date().toISOString().slice(0, 10)}.json` })
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  async function copyFlags() {
    const parts = await Promise.all((flags ?? []).map(async (f) => {
      try {
        const g = topicInfo.has(f.ref) ? await loadGrammar(f.ref) : null
        const d = g ? describeGrammar(g, g.exercises.find((q) => q.n === f.n)!) : describe(await loadExercise(f.ref), f.n)
        return `${f.ref}, pregunta ${f.n}\n${d.question}\nRespuesta de la app: ${d.correct}\nExplicación: ${d.why}`
      } catch { return `${f.ref}, pregunta ${f.n}` }
    }))
    notify((await copyText(`Preguntas dudosas de Ruta C1\n\n${parts.join('\n\n')}`)) ? 'Lista copiada.' : 'El navegador no ha dejado copiar la lista.')
  }
  return (
    <div className="main">
      <Bar title="Ajustes" />
      <div className="stack" style={{ gap: '1.8rem', maxWidth: '44rem' }}>
        <AccountSection />
        <section className="stack"><h2>Lectura</h2>
          <Choice name="theme" label="Aspecto" options={[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']]} />
          <Choice name="size" label="Tamaño de letra" options={[['s', 'Pequeña'], ['m', 'Media'], ['l', 'Grande'], ['xl', 'Muy grande']]} />
        </section>
        {inst !== 'installed' && <section className="stack tight"><h2>Instalar la app</h2>
          {canInstall() ? <button type="button" className="btn primary" style={{ justifySelf: 'start' }} onClick={() => void install()}><Download />Instalar Ruta C1</button>
            : <ul className="md dots stack tight"><li><b>Android (Chrome):</b> menú ⋮ → «Añadir a pantalla de inicio» → «Instalar».</li><li><b>iPhone (Safari):</b> botón Compartir → «Añadir a pantalla de inicio».</li><li><b>Ordenador (Chrome o Edge):</b> icono de instalar a la derecha de la barra de direcciones.</li></ul>}
        </section>}
        <section className="stack tight"><h2>Sin conexión</h2><p>La teoría, las listas y los ejercicios de texto funcionan siempre. Los audios se guardan al usarlos.</p><DownloadAudios /></section>
        <section className="stack tight"><h2>Tus datos</h2><p>{account.status === 'in' ? 'El progreso se guarda en este dispositivo y en tu cuenta. Puedes exportar una copia por seguridad; al importarla se suma a lo que ya haya.' : 'El progreso se guarda solo en este dispositivo. Exporta una copia para llevarlo a otro o por seguridad; al importarla se suma a lo que ya haya.'}</p>
          <div className="row"><button type="button" className="btn" onClick={() => void save()}><FileDown />Exportar</button><button type="button" className="btn" onClick={() => file.current!.click()}><FileUp />Importar</button><button type="button" className="btn danger" onClick={() => setAsk(true)}><Trash2 />Borrar todo</button></div>
          <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Archivo de progreso" onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try { const n = await importProgress(await f.text()); setError(''); notify(n ? `Copia importada: ${n} ${n === 1 ? 'intento nuevo' : 'intentos nuevos'}.` : 'Copia importada. No había intentos nuevos.') } catch (x) { setError((x as Error).message) }
          }} />{error && <p className="error">{error}</p>}
        </section>
        {!!flags?.length && <section className="stack tight"><h2>Preguntas dudosas</h2><ul className="list">{flags.map((f) => <li key={f.id} className="entry" style={{ paddingRight: '.25rem' }}><span className="grow"><strong>{exerciseInfo.get(f.ref)?.title ?? topicInfo.get(f.ref)?.title ?? f.ref}</strong><br /><span className="soft small">{f.ref}, pregunta {f.n}</span></span><Ico label="Quitar la marca" onClick={() => void toggleFlag(f.ref, f.n)}><X /></Ico></li>)}</ul><button type="button" className="btn" style={{ justifySelf: 'start' }} onClick={() => void copyFlags()}><Copy />Copiar la lista</button></section>}
        <section className="stack tight"><h2>Muestras oficiales</h2><p>Cambridge ofrece pruebas de muestra gratuitas. Te conviene hacer alguna antes del examen.</p><a className="btn" style={{ justifySelf: 'start' }} href="https://www.cambridgeenglish.org/exams-and-tests/qualifications/advanced/preparation/#sample-tests" target="_blank" rel="noopener noreferrer"><ExternalLink />Ir a las muestras de Cambridge</a></section>
        <section className="stack tight small soft"><h2 style={{ color: 'var(--ink)' }}>Acerca de</h2><p>Ruta C1 es un proyecto independiente y gratuito. No está vinculado a Cambridge University Press & Assessment ni cuenta con su respaldo. Los textos, las preguntas y los audios son originales, y las puntuaciones son orientativas.</p><p>Voces de los audios: sintéticas, creadas con Qwen3-TTS (Apache 2.0) y Chatterbox (MIT) a partir de muestras adaptadas del corpus <a href="https://doi.org/10.7488/ds/2645" target="_blank" rel="noreferrer">CSTR VCTK</a> de la Universidad de Edimburgo (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>). Tipografías: Atkinson Hyperlegible Next y Literata (OFL). Iconos: Lucide (ISC). Las fotografías llevan su autoría al pie.</p></section>
      </div>
      <Dialog open={ask} onClose={() => setAsk(false)} title="¿Borrar todos tus datos?">
        <p>Se eliminan los intentos, las correcciones, el repaso, los textos y los audios guardados en este dispositivo{account.status === 'in' && ', y también lo que hay en tu cuenta y en tus otros dispositivos'}. No se puede deshacer. Si quieres conservarlos, exporta antes una copia.</p>
        <div className="row"><button type="button" className="btn danger" onClick={async () => { try { await wipeAccount() } catch { setAsk(false); return setError('Sin conexión no se puede borrar lo guardado en la cuenta. No se ha borrado nada.') } await deleteEverything(); location.hash = '#/'; location.reload() }}><Trash2 />Borrar todo</button><button type="button" className="btn" onClick={() => setAsk(false)}>Cancelar</button></div>
      </Dialog>
    </div>
  )
}
