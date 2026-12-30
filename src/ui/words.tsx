// Selección de texto: subrayar en los ejercicios y mandar palabras al repaso en la corrección y la teoría.
import { useEffect, useState } from 'react'
import { Highlighter, RotateCw } from 'lucide-react'
import { db, toggleCard } from '../lib/db.ts'
import type { Highlight } from '../lib/types.ts'
import { Dialog, notify } from './base.tsx'

type Sel = { text: string; context: string; marks: Highlight[] }

function read(): Sel | null {
  const s = getSelection()
  if (!s || s.isCollapsed || !s.rangeCount) return null
  const range = s.getRangeAt(0)
  const holder = (range.commonAncestorContainer instanceof Element ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement)
  if (!holder?.closest('[data-select]')) return null
  const text = s.toString().replace(/\s+/g, ' ').trim()
  if (!text) return null
  const paras = [...(holder.closest('[data-select]') as Element).querySelectorAll<HTMLElement>('[data-p]')].filter((p) => range.intersectsNode(p))
  const marks = paras.flatMap((p): Highlight[] => {
    const r = document.createRange()
    r.selectNodeContents(p)
    const size = r.toString().length
    let start = 0, end = size
    if (p.contains(range.startContainer)) { r.setEnd(range.startContainer, range.startOffset); start = r.toString().length }
    r.selectNodeContents(p)
    if (p.contains(range.endContainer)) { r.setEnd(range.endContainer, range.endOffset); end = r.toString().length }
    return end > start ? [{ key: p.dataset.p!, start, end }] : []
  })
  const block = holder.closest('p, li, td, [data-p], .turn, .q')?.textContent ?? ''
  const sentence = block.match(/[^.!?…]+[.!?…]*['’”"]?/g)?.find((x) => x.includes(text)) ?? block
  return { text, context: sentence.trim().slice(0, 300), marks }
}

export function SelectionBar({ onHighlight, words = true }: { onHighlight?: (h: Highlight[]) => void; words?: boolean }) {
  const [sel, setSel] = useState<Sel | null>(null)
  const [word, setWord] = useState<Sel | null>(null)
  useEffect(() => {
    let t = 0
    const change = () => { clearTimeout(t); t = window.setTimeout(() => setSel(read()), 120) }
    document.addEventListener('selectionchange', change)
    return () => { clearTimeout(t); document.removeEventListener('selectionchange', change) }
  }, [])
  const canWord = words && sel && sel.text.length <= 60
  const canMark = onHighlight && sel && sel.marks.length > 0
  return (
    <>
      {(canWord || canMark) && !word && (
        <div className="selbar" onPointerDown={(e) => e.preventDefault()}>
          {canMark && <button type="button" onClick={() => { onHighlight!(sel!.marks); getSelection()?.removeAllRanges(); setSel(null) }}><Highlighter />Subrayar</button>}
          {canWord && <button type="button" onClick={() => { setWord(sel); getSelection()?.removeAllRanges(); setSel(null) }}><RotateCw />Al repaso</button>}
        </div>
      )}
      <WordDialog word={word} onClose={() => setWord(null)} />
    </>
  )
}

export function WordDialog({ word, onClose }: { word: { text: string; context: string } | null; onClose: () => void }) {
  return (
    <Dialog open={!!word} onClose={onClose} title="Añadir al repaso">
      {word && (
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const text = String(f.get('text')).trim()
          if (!text) return
          const id = `w:${text.toLowerCase()}`
          const old = await db.cards.get(id)
          if (old && !old.deleted) notify('Esa palabra ya estaba en tu repaso.')
          else { await toggleCard(id, { text, note: String(f.get('note')).trim(), context: word.context }); notify('Añadida al repaso.') }
          onClose()
        }}>
          <label className="lbl">Palabra o expresión<input className="field" name="text" defaultValue={word.text} lang="en" autoComplete="off" /></label>
          <label className="lbl">Significado o nota<input className="field" name="note" autoComplete="off" placeholder="Lo que quieras recordar" /></label>
          {word.context && <p className="small soft en" lang="en">{word.context}</p>}
          <div className="row"><button className="btn primary">Guardar</button><button type="button" className="btn quiet" onClick={onClose}>Cancelar</button></div>
        </form>
      )}
    </Dialog>
  )
}
