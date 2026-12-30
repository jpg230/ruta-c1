import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { goBack } from '../lib/nav.ts'
import { CLAUDE_URL, copyText } from '../lib/claude.ts'

export function Bar({ title, sub, back = true, children }: { title: ReactNode; sub?: ReactNode; back?: boolean; children?: ReactNode }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  useEffect(() => { if (typeof title === 'string') document.title = title === 'Ruta C1' ? title : `${title} · Ruta C1` }, [title])
  return (
    <header className="bar">
      {back && <Ico label="Volver" onClick={() => goBack(navigate, pathname)}><ArrowLeft /></Ico>}
      <div className="titles"><h1>{title}</h1>{sub && <div className="sub">{sub}</div>}</div>
      {children}
    </header>
  )
}

export function Ico({ label, onClick, pressed, disabled, className = '', children }: { label: string; onClick?: () => void; pressed?: boolean; disabled?: boolean; className?: string; children: ReactNode }) {
  return <button type="button" className={`ico ${className}`} aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>{children}</button>
}

/** Negrita y cursiva mínimas: **así** y *así*. */
export function Md({ children }: { children: string }) {
  // La cursiva puede contener negrita: *had **known***
  return <>{children.split(/(\*(?:\*\*[^*]+\*\*|[^*])+\*|\*\*[^*]+\*\*)/g).map((s, i) =>
    /^\*\*[^*]+\*\*$/.test(s) ? <strong key={i}>{s.slice(2, -2)}</strong> : s.startsWith('*') && s.length > 2 ? <em key={i} lang="en"><Md>{s.slice(1, -1)}</Md></em> : s)}</>
}

export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose() }}>
      {open && <div className="stack"><h2>{title}</h2>{children}</div>}
    </dialog>
  )
}

// --------------------------------------------------------------- Avisos
type Toast = { id: number; text: string; action?: ReactNode }
let toast: Toast | null = null
const subs = new Set<() => void>()
let timer = 0
export function notify(text: string, action?: ReactNode) {
  toast = { id: Date.now(), text, action }
  subs.forEach((s) => s())
  clearTimeout(timer)
  timer = window.setTimeout(() => { toast = null; subs.forEach((s) => s()) }, action ? 9000 : 3500)
}
export function Toaster() {
  const t = useSyncExternalStore((s) => (subs.add(s), () => subs.delete(s)), () => toast)
  return <div role="status" aria-live="polite">{t && <div className="toast" key={t.id}><span>{t.text}</span>{t.action}</div>}</div>
}

/** Copia el texto y abre una conversación nueva en Claude para pegarlo. */
export function useClaude() {
  const [manual, setManual] = useState('')
  const send = useCallback(async (text: string) => {
    if (!(await copyText(text))) return setManual(text)
    const w = window.open(CLAUDE_URL, '_blank')
    if (w) w.opener = null
    notify('Copiado. Pégalo en la conversación.', <a href={CLAUDE_URL} target="_blank" rel="noopener noreferrer">Abrir Claude</a>)
  }, [])
  const fallback = (
    <Dialog open={!!manual} onClose={() => setManual('')} title="Copia este texto">
      <p>El navegador no ha dejado copiarlo automáticamente. Selecciónalo, cópialo y pégalo en Claude.</p>
      <textarea className="field" rows={8} readOnly value={manual} onFocus={(e) => e.target.select()} aria-label="Texto para Claude" />
      <a className="btn primary" href={CLAUDE_URL} target="_blank" rel="noopener noreferrer">Abrir Claude</a>
    </Dialog>
  )
  return { send, fallback }
}

export const clock = (s: number) => `${s < 0 ? '−' : ''}${Math.floor(Math.abs(s) / 60)}:${String(Math.floor(Math.abs(s) % 60)).padStart(2, '0')}`
export const day = (t: number) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
export const pct = (f: number) => `${Math.round(f * 100)} %`
export function Meter({ value, label }: { value: number; label: string }) {
  return <div className="meter" role="img" aria-label={`${label}: ${pct(value)}`}><span style={{ width: `${value * 100}%` }} /></div>
}
