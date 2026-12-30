// Navegación: volver siempre lleva a algún sitio de la app y la pantalla se recuerda al reabrir.
import { useEffect } from 'react'
import { useLocation, useNavigate, type NavigateFunction } from 'react-router-dom'

const KEY = 'pantalla'

/** Antes de arrancar: recupera la última pantalla y deja Inicio debajo, para que «atrás» no cierre la app. */
export function prepareHistory() {
  if (history.state?.idx != null) return
  const asked = location.hash.replace(/^#/, '')
  const route = asked && asked !== '/' ? asked : localStorage.getItem(KEY) ?? '/'
  const entry = (idx: number) => ({ usr: null, key: Math.random().toString(36).slice(2, 10), idx })
  const base = location.pathname + location.search
  history.replaceState(entry(0), '', `${base}#/`)
  if (route !== '/') history.pushState(entry(1), '', `${base}#${route}`)
}

/** Pantalla superior de cada ruta, por si no hay historial al que volver. */
export function parentOf(path: string): string {
  const parts = path.split('/').filter(Boolean)
  if (['ejercicio', 'intento', 'simulacro', 'resultado'].includes(parts[0])) return '/examen'
  if (parts[0] === 'writing' || parts[0] === 'speaking') return '/expresion'
  if (parts[1] === 'tema') return parts.length > 3 ? `/gramatica/tema/${parts[2]}` : '/gramatica'
  return '/' + parts.slice(0, -1).join('/')
}
export function goBack(navigate: NavigateFunction, path: string) {
  if ((history.state?.idx ?? 0) > 0) navigate(-1)
  else navigate(parentOf(path), { replace: true })
}

export function useRememberScreen() {
  const { pathname } = useLocation()
  useEffect(() => localStorage.setItem(KEY, pathname), [pathname])
}

const scrollsSideways = (el: Element | null): boolean => {
  for (; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
  }
  return false
}

/** Deslizar hacia la derecha vuelve atrás, salvo en campos, selecciones y elementos que se desplazan en horizontal. */
export function useSwipeBack() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  useEffect(() => {
    if (pathname === '/') return
    let x = 0, y = 0, at = 0, active = false
    const start = (e: TouchEvent) => {
      const t = e.touches[0], el = e.target as Element
      // Los primeros píxeles son del gesto propio del sistema.
      active = e.touches.length === 1 && t.clientX > 24 && !el.closest('input, textarea, select, audio, dialog, [data-no-swipe]') && !scrollsSideways(el)
      x = t.clientX; y = t.clientY; at = e.timeStamp
    }
    const end = (e: TouchEvent) => {
      if (!active) return
      active = false
      const t = e.changedTouches[0], dx = t.clientX - x, dy = Math.abs(t.clientY - y)
      if (dx > 80 && dx > 2 * dy && e.timeStamp - at < 700 && getSelection()?.isCollapsed !== false) goBack(navigate, pathname)
    }
    const move = (e: TouchEvent) => { if (e.touches.length > 1) active = false }
    addEventListener('touchstart', start, { passive: true })
    addEventListener('touchmove', move, { passive: true })
    addEventListener('touchend', end, { passive: true })
    return () => { removeEventListener('touchstart', start); removeEventListener('touchmove', move); removeEventListener('touchend', end) }
  }, [navigate, pathname])
}
