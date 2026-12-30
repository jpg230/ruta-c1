import { Component, lazy, Suspense, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import { ChartNoAxesColumn, House, NotebookPen, PencilLine, RotateCw, Settings as Gear, SpellCheck } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { index } from './lib/content.ts'
import { useRememberScreen, useSwipeBack } from './lib/nav.ts'
import { Toaster } from './ui/base.tsx'
import Home from './screens/Home.tsx'
import { useDue } from './screens/Review.tsx'

const Runner = lazy(() => import('./screens/Runner.tsx'))
const AttemptView = lazy(() => import('./screens/AttemptView.tsx'))
const Exam = lazy(() => import('./screens/Exam.tsx'))
const ExamHome = lazy(() => import('./screens/Exam.tsx').then((m) => ({ default: m.ExamHome })))
const GrammarPractice = lazy(() => import('./screens/GrammarPractice.tsx'))
const g = () => import('./screens/GrammarScreens.tsx')
const GrammarHome = lazy(() => g().then((m) => ({ default: m.GrammarHome })))
const Topic = lazy(() => g().then((m) => ({ default: m.Topic })))
const Verbs = lazy(() => g().then((m) => ({ default: m.Verbs })))
const VerbTest = lazy(() => g().then((m) => ({ default: m.VerbTest })))
const Phrasals = lazy(() => g().then((m) => ({ default: m.Phrasals })))
const Terms = lazy(() => g().then((m) => ({ default: m.Terms })))
const Families = lazy(() => g().then((m) => ({ default: m.Families })))
const Confusables = lazy(() => g().then((m) => ({ default: m.Confusables })))
const x = () => import('./screens/Expression.tsx')
const ExpressionHome = lazy(() => x().then((m) => ({ default: m.ExpressionHome })))
const WritingScreen = lazy(() => x().then((m) => ({ default: m.WritingScreen })))
const SpeakingScreen = lazy(() => x().then((m) => ({ default: m.SpeakingScreen })))
const ReviewHome = lazy(() => import('./screens/Review.tsx').then((m) => ({ default: m.ReviewHome })))
const ReviewSession = lazy(() => import('./screens/Review.tsx'))
const Progress = lazy(() => import('./screens/Progress.tsx'))
const Mock = lazy(() => import('./screens/Mock.tsx'))
const MockResult = lazy(() => import('./screens/Mock.tsx').then((m) => ({ default: m.MockResult })))
const LevelTest = lazy(() => import('./screens/LevelTest.tsx'))
const LevelResult = lazy(() => import('./screens/LevelTest.tsx').then((m) => ({ default: m.LevelResult })))
const Settings = lazy(() => import('./screens/Settings.tsx'))

class Guard extends Component<{ children: ReactNode; path: string }, { error?: Error; path: string }> {
  state = { path: this.props.path } as { error?: Error; path: string }
  static getDerivedStateFromError = (error: Error) => ({ error })
  static getDerivedStateFromProps = (p: { path: string }, s: { path: string }) => (p.path !== s.path ? { path: p.path, error: undefined } : null)
  render() {
    if (!this.state.error) return this.props.children
    return <div className="main"><div className="stack" style={{ paddingTop: '2rem' }}><h1>Esta pantalla no se ha podido abrir</h1><p>Puede que falte conexión o que haya una versión nueva. Tu progreso está guardado.</p><div className="row"><button type="button" className="btn primary" onClick={() => location.reload()}>Volver a cargar</button><Link className="btn" to="/">Ir a Inicio</Link></div></div></div>
  }
}

const NAV = [
  { to: '/', name: 'Inicio', icon: <House /> },
  { to: '/gramatica', name: 'Gramática', icon: <SpellCheck /> },
  { to: '/examen', name: 'Examen', icon: <NotebookPen /> },
  { to: '/repaso', name: 'Repaso', icon: <RotateCw /> },
  { to: '/progreso', name: 'Progreso', icon: <ChartNoAxesColumn /> },
]

export default function App() {
  const { pathname } = useLocation()
  const kind = useNavigationType()
  const due = useDue()
  const main = useRef<HTMLElement>(null)
  const positions = useRef(new Map<string, number>())
  useRememberScreen()
  useSwipeBack()
  const focus = /^\/(ejercicio|intento|simulacro|repaso\/sesion|gramatica\/tema\/[^/]+\/ejercicios)/.test(pathname)
  const section = /^\/(ejercicio|intento|simulacro|resultado)/.test(pathname) ? '/examen' : /^\/(writing|speaking)/.test(pathname) ? '/expresion' : pathname
  // Al avanzar se empieza arriba; al volver se recupera la altura.
  useLayoutEffect(() => {
    const y = kind === 'POP' ? positions.current.get(pathname) ?? 0 : 0
    scrollTo(0, y)
    if (y) { let n = 0; const t = setInterval(() => { scrollTo(0, y); if (++n > 8 || Math.abs(scrollY - y) < 2) clearInterval(t) }, 50) }
    main.current?.focus({ preventScroll: true })
    const keep = () => positions.current.set(pathname, scrollY)
    addEventListener('scroll', keep, { passive: true })
    return () => removeEventListener('scroll', keep)
  }, [pathname, kind])
  const on = (to: string) => (to === '/' ? pathname === '/' : section.startsWith(to))
  const badge = due > 0 && <span className="badge"><span className="sr">pendientes: </span>{due > 99 ? '99+' : due}</span>
  const expression = index.writing.length + index.speaking.length > 0
  const item = (to: string, name: string, icon: ReactNode, extra?: ReactNode, cls = '') => <NavLink key={to} to={to} title={name} className={`item ${on(to) ? 'on' : ''} ${cls}`}>{icon}<span className="txt">{name}</span>{extra}</NavLink>
  return (
    <div className={`app ${focus ? 'focus' : ''}`}>
      <nav className="side" aria-label="Secciones">
        <Link to="/" className="brand"><img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" /><span className="txt">Ruta C1</span></Link>
        {NAV.slice(0, 3).map((n) => item(n.to, n.name, n.icon))}
        {expression && item('/expresion', index.speaking.length ? 'Writing y Speaking' : 'Writing', <PencilLine />)}
        {item('/repaso', 'Repaso', <RotateCw />, badge)}{item('/progreso', 'Progreso', <ChartNoAxesColumn />)}{item('/ajustes', 'Ajustes', <Gear />, null, 'last')}
      </nav>
      <main ref={main} tabIndex={-1} style={{ outline: 'none', minWidth: 0 }}>
        <Guard path={pathname}><Suspense fallback={<div className="main" aria-busy="true" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/gramatica" element={<GrammarHome />} />
            <Route path="/gramatica/tema/:id" element={<Topic />} />
            <Route path="/gramatica/tema/:id/ejercicios" element={<GrammarPractice key={pathname} />} />
            <Route path="/gramatica/verbos" element={<Verbs />} />
            <Route path="/gramatica/verbos/prueba" element={<VerbTest />} />
            <Route path="/gramatica/phrasal" element={<Phrasals />} />
            <Route path="/gramatica/familias" element={<Families />} />
            <Route path="/gramatica/confusiones" element={<Confusables />} />
            <Route path="/gramatica/collocations" element={<Terms key="co" list="collocations" />} />
            <Route path="/gramatica/vocabulario" element={<Terms key="vo" list="vocabulary" />} />
            <Route path="/gramatica/conectores" element={<Terms key="cn" list="connectors" />} />
            <Route path="/examen" element={<ExamHome />} />
            <Route path="/examen/:paper" element={<Exam />} />
            <Route path="/ejercicio/:id" element={<Runner key={pathname} />} />
            <Route path="/intento/:id" element={<AttemptView key={pathname} />} />
            <Route path="/simulacro/:id" element={<Mock key={pathname} />} />
            <Route path="/resultado/:id" element={<MockResult />} />
            <Route path="/nivel" element={<LevelTest />} />
            <Route path="/nivel/:id" element={<LevelResult />} />
            <Route path="/expresion" element={<ExpressionHome />} />
            <Route path="/writing/:id" element={<WritingScreen />} />
            <Route path="/speaking/:id" element={<SpeakingScreen />} />
            <Route path="/repaso" element={<ReviewHome />} />
            <Route path="/repaso/sesion" element={<ReviewSession />} />
            <Route path="/progreso" element={<Progress />} />
            <Route path="/ajustes" element={<Settings />} />
            <Route path="*" element={<div className="main"><div className="stack" style={{ paddingTop: '2rem' }}><h1>Esta pantalla no existe</h1><Link className="btn" style={{ justifySelf: 'start' }} to="/" replace>Ir a Inicio</Link></div></div>} />
          </Routes>
        </Suspense></Guard>
      </main>
      {!focus && <nav className="tabs" aria-label="Secciones">{NAV.map((n) => <NavLink key={n.to} to={n.to} className={on(n.to) ? 'on' : ''}>{n.icon}<span>{n.name}</span>{n.to === '/repaso' && badge}</NavLink>)}</nav>}
      <Toaster />
      <Update />
    </div>
  )
}

function Update() {
  const { needRefresh: [ready, set], updateServiceWorker } = useRegisterSW({ onRegisteredSW: (_, r) => { if (r) setInterval(() => void r.update(), 3600_000) } })
  useEffect(() => { void navigator.storage?.persist?.() }, [])
  if (!ready) return null
  return <div className="toast"><span>Hay una versión nueva.</span><button type="button" onClick={() => void updateServiceWorker(true)}>Actualizar</button><button type="button" onClick={() => set(false)}>Luego</button></div>
}
