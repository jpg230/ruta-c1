import { useCallback, useEffect, useRef, useState } from 'react'
import { Pause, Play, RotateCcw, ScrollText } from 'lucide-react'
import { audioUrl } from '../lib/audio.ts'
import { index } from '../lib/content.ts'
import { clock, Ico } from './base.tsx'

export type AudioCtl = ReturnType<typeof useAudio>

/** Un único reproductor por pantalla, con carga completa antes de sonar. */
export function useAudio() {
  const el = useRef<HTMLAudioElement | null>(null)
  if (!el.current && typeof Audio !== 'undefined') { el.current = new Audio(); el.current.preload = 'auto' }
  const [id, setId] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [rate, setRateState] = useState(1)
  const stopAt = useRef<number | null>(null)
  const loaded = useRef('')
  const alive = useRef(true)

  useEffect(() => {
    const a = el.current!
    alive.current = true
    const on = () => setPlaying(true), off = () => setPlaying(false)
    const tick = () => {
      setTime(a.currentTime)
      if (stopAt.current !== null && a.currentTime >= stopAt.current) { stopAt.current = null; a.pause() }
    }
    a.addEventListener('play', on); a.addEventListener('pause', off); a.addEventListener('ended', off); a.addEventListener('timeupdate', tick)
    return () => { alive.current = false; a.pause(); a.removeEventListener('play', on); a.removeEventListener('pause', off); a.removeEventListener('ended', off); a.removeEventListener('timeupdate', tick) }
  }, [])

  const load = useCallback(async (next: string) => {
    const a = el.current!
    if (loaded.current === next) return
    a.pause()
    setId(next); setStatus('loading'); setTime(0)
    try {
      a.src = await audioUrl(next)
      loaded.current = next
      setStatus('ready')
    } catch (e) { loaded.current = ''; setStatus('error'); throw e }
  }, [])
  const play = useCallback(async (next: string, from?: number, to?: number) => {
    const a = el.current!
    try {
      await load(next)
      if (!alive.current) return
      stopAt.current = to ?? null
      if (from !== undefined) a.currentTime = from
      a.playbackRate = a.defaultPlaybackRate
      await a.play()
    } catch { /* el estado de error ya se muestra; una pausa durante la carga no es un fallo */ }
  }, [load])
  const pause = useCallback(() => el.current!.pause(), [])
  const seek = useCallback((t: number) => { stopAt.current = null; el.current!.currentTime = Math.max(0, t); setTime(Math.max(0, t)) }, [])
  const setRate = useCallback((r: number) => { el.current!.defaultPlaybackRate = r; el.current!.playbackRate = r; setRateState(r) }, [])
  /** iOS exige que el primer play nazca de un toque: así los siguientes pueden ser automáticos. */
  const unlock = useCallback(async (next: string) => {
    const a = el.current!
    await load(next)
    a.muted = true
    try { await a.play(); a.pause() } finally { a.muted = false; a.currentTime = 0 }
  }, [load])
  return { el, id, status, playing, time, rate, load, play, pause, seek, setRate, unlock }
}

const RATES = [0.75, 0.9, 1, 1.1, 1.25]

export function Player({ ctl, audio, script }: { ctl: AudioCtl; audio: string; script?: { open: string[]; toggle: (audio: string) => void } }) {
  const open = script?.open.includes(audio)
  const mine = ctl.id === audio
  const total = index.audio[audio]?.seconds ?? 0
  const time = mine ? ctl.time : 0
  const playing = mine && ctl.playing
  return (
    <div className="player" data-no-swipe>
      <Ico className="play" label={playing ? 'Pausar' : 'Reproducir'} disabled={mine && ctl.status === 'loading'} onClick={() => (playing ? ctl.pause() : void ctl.play(audio))}>
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </Ico>
      <Ico label="Retroceder 5 segundos" disabled={!mine} onClick={() => ctl.seek(ctl.time - 5)}><RotateCcw /></Ico>
      <input type="range" min={0} max={Math.max(1, total)} step={1} value={Math.min(time, total)} disabled={!mine || ctl.status !== 'ready'} aria-label="Posición del audio" aria-valuetext={`${clock(time)} de ${clock(total)}`} onChange={(e) => ctl.seek(+e.target.value)} />
      <span className="small num">{clock(time)} / {clock(total)}</span>
      <select aria-label="Velocidad" value={ctl.rate} onChange={(e) => ctl.setRate(+e.target.value)}>
        {RATES.map((r) => <option key={r} value={r}>{String(r).replace('.', ',')}×</option>)}
      </select>
      {script && <button type="button" className={`btn ${open ? 'primary' : ''}`} aria-pressed={open} title={open ? 'Ocultar el guion' : 'Leer el guion mientras escuchas'} onClick={() => script.toggle(audio)}><ScrollText />Guion</button>}
      {mine && ctl.status === 'loading' && <span className="small soft">Descargando…</span>}
      {mine && ctl.status === 'error' && <span className="small error">No se ha podido cargar el audio. Comprueba la conexión y vuelve a intentarlo.</span>}
    </div>
  )
}
