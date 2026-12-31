import { useEffect, useState } from 'react'
import { LogIn, LogOut, RefreshCw } from 'lucide-react'
import { accounts, enterAccount, leaveAccount, prepareAccount, switchAccount, syncNow, unsynced, useAccount } from '../lib/account.ts'
import { day, Dialog } from '../ui/base.tsx'

const PROBLEMS = { conexion: 'Sin conexión. Se sincronizará solo cuando vuelva.', permiso: 'La cuenta no tiene permiso para guardar. Cierra la sesión y vuelve a entrar.', otro: 'No se ha podido sincronizar. Se volverá a intentar.' }

export function AccountSection() {
  const a = useAccount()
  const [ready, setReady] = useState(false), [error, setError] = useState(''), [left, setLeft] = useState(0)
  // Se carga antes de pulsar: los navegadores solo dejan abrir la ventana de Google si responde a un toque.
  useEffect(() => { if (accounts) prepareAccount().then(() => setReady(true), () => setError('Hace falta conexión para entrar.')) }, [])
  useEffect(() => { if (a.status === 'other') void unsynced().then(setLeft) }, [a.status])
  if (!accounts) return null
  return (
    <section className="stack tight"><h2>Cuenta</h2>
      {a.status !== 'in' && <><p>La app funciona entera sin cuenta. Si entras con Google, tu progreso se guarda y lo tienes igual en el móvil y en el ordenador. Lo que ya hayas hecho aquí se incorpora.</p>
        <button type="button" className="btn primary" style={{ justifySelf: 'start' }} disabled={!ready} onClick={() => { setError(''); enterAccount().catch((e) => { const c = String(e?.code ?? ''); if (!/closed-by-user|cancelled/.test(c)) setError(/blocked/.test(c) ? 'El navegador ha bloqueado la ventana de Google. Permítela y vuelve a probar.' : 'No se ha podido entrar. Comprueba la conexión y vuelve a probar.') }) }}><LogIn />Entrar con Google</button></>}
      {a.status === 'in' && <><p>Has entrado como <strong>{a.email}</strong>.<br /><span className="soft small" role="status">{a.busy ? 'Sincronizando…' : a.problem ? PROBLEMS[a.problem] : a.at ? `Sincronizado: ${day(a.at)}, ${new Date(a.at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}` : ''}</span></p>
        <div className="row"><button type="button" className="btn" disabled={a.busy} onClick={() => void syncNow()}><RefreshCw />Sincronizar</button><button type="button" className="btn" onClick={() => void leaveAccount()}><LogOut />Cerrar sesión</button></div>
        <p className="soft small">Los ejercicios a medias se quedan en cada dispositivo hasta que los terminas. Al cerrar sesión, tu progreso sigue aquí y en tu cuenta.</p></>}
      {error && <p className="error">{error}</p>}
      <Dialog open={a.status === 'other'} onClose={() => void leaveAccount()} title="Aquí hay progreso de otra cuenta">
        <p>Este dispositivo guarda el progreso de otra persona. Para cargar el tuyo hay que quitarlo de aquí; en su cuenta seguirá guardado.</p>
        {left > 0 && <p className="error">Ojo: {left === 1 ? 'hay 1 cambio suyo' : `hay ${left} cambios suyos`} sin subir. Si te importan, cancela y que entre primero con su cuenta.</p>}
        <div className="row"><button type="button" className={`btn ${left ? 'danger' : 'primary'}`} onClick={() => void switchAccount()}>Quitarlo y cargar el mío</button><button type="button" className="btn" onClick={() => void leaveAccount()}>Cancelar</button></div>
      </Dialog>
    </section>
  )
}
