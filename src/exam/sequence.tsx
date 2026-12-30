import { useEffect, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { clock } from '../ui/base.tsx'
import type { AudioCtl } from '../ui/audio.tsx'
import type { Step } from './info.ts'

/** Modo examen: tiempo de lectura y dos escuchas seguidas, sin controles. */
export function Sequence({ steps, ctl, step, setStep }: { steps: Step[]; ctl: AudioCtl; step: number; setStep: (n: number) => void }) {
  const [running, setRunning] = useState(false)
  const [left, setLeft] = useState(0)
  const now = steps[step]
  const { el, play } = ctl

  useEffect(() => {
    if (!running || !now) return
    if (now.type === 'wait') {
      const end = Date.now() + now.seconds * 1000
      setLeft(now.seconds)
      const t = setInterval(() => {
        const s = Math.ceil((end - Date.now()) / 1000)
        setLeft(Math.max(0, s))
        if (s <= 0) { clearInterval(t); setStep(step + 1) }
      }, 250)
      return () => clearInterval(t)
    }
    document.getElementById(`ex${now.extract}`)?.scrollIntoView({ block: 'start' })
    const a = el.current!, ended = () => setStep(step + 1)
    a.addEventListener('ended', ended)
    void play(now.audio, 0)
    return () => a.removeEventListener('ended', ended)
  }, [running, step]) // eslint-disable-line

  if (!now) return <div className="player"><strong>Audio terminado.</strong> <span className="soft">Cuando quieras, corrige.</span></div>
  return (
    <div className="player" style={{ marginBottom: '.5rem' }}>
      {running ? (now.type === 'play' ? <Play /> : <Pause />) : null}
      <span className="grow"><strong>{running ? now.label : step ? 'Escucha interrumpida' : 'Listo para empezar'}</strong>{now.type === 'play' && running && now.of > 1 && ` · extracto ${now.extract + 1}`}<br />
        <span className="small soft num">{ctl.status === 'error' ? <span className="error">No se ha podido cargar el audio. Comprueba la conexión.</span> : running ? (now.type === 'wait' ? clock(left) : ctl.status === 'loading' ? 'Cargando…' : 'Sonando') : 'Los tiempos son los de la prueba y no se puede pausar.'}</span></span>
      {(!running || ctl.status === 'error') && <button type="button" className="btn primary" onClick={async () => {
        try { await ctl.unlock(now.type === 'play' ? now.audio : steps.find((s) => s.type === 'play')!.audio); setRunning(false); setTimeout(() => setRunning(true)) } catch { /* se muestra el error */ }
      }}><Play />{step ? 'Continuar' : 'Empezar'}</button>}
    </div>
  )
}
