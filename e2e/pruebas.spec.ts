import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Exercise, LevelTest } from '../src/content/schema.ts'
import { partMax } from '../src/lib/scoring.ts'
import { answer, key, questionsTab, read } from './ayuda.ts'

type Index = { exercises: { id: string }[]; levelTest: boolean }
const index = JSON.parse(readFileSync('src/generated/index.json', 'utf8')) as Index
const parts = (paper: 'rue' | 'lis', n: number) => Array.from({ length: paper === 'rue' ? 8 : 4 }, (_, i) => `${paper}${i + 1}-m${n}`)
const ready = (paper: 'rue' | 'lis', n: number) => parts(paper, n).every((id) => index.exercises.some((e) => e.id === id))
const tab = (page: Page, n: number) => page.getByRole('group', { name: 'Parte del examen' }).getByRole('button').nth(n - 1).click()
const numbers = process.env.TODOS ? [1, 2, 3] : [1]

for (const n of numbers) test(`simulacro ${n} de Reading: todo bien da 78 puntos y desglosa las partes`, async ({ page }) => {
  test.skip(!ready('rue', n), 'sin contenido todavía')
  test.setTimeout(240_000)
  await page.goto('./#/examen')
  await page.getByRole('link', { name: new RegExp(`Reading and Use of English\\s*Simulacro ${n}`) }).click()
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()
  for (const [i, id] of parts('rue', n).entries()) {
    const ex = read<Exercise>(`exercises/${id}`)
    await tab(page, i + 1)
    if (ex.part !== 'rue7' && ex.part !== 'rue1') await questionsTab(page)
    for (const { n: q, a } of key(ex)) await answer(page, ex, q, a)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    // Salir y volver a mitad: nada se pierde.
    if (i === 3) { await page.goto('./#/'); await page.getByRole('link', { name: /Seguir el simulacro/ }).click(); await expect(page.locator('.mockparts button').first()).toContainText('8/8') }
  }
  await page.getByRole('button', { name: 'Terminar', exact: true }).click()
  await expect(page.getByText('Has respondido a todo.')).toBeVisible()
  await page.getByRole('button', { name: 'Terminar y corregir' }).click()
  await expect(page.getByText('50/50')).toBeVisible()
  await expect(page.getByText('28/28')).toBeVisible()
  await expect(page.locator('a[href*="/intento/"]')).toHaveCount(8)
  await page.locator('a[href*="/intento/"]').first().click()
  await expect(page.locator('.scoreline summary')).toContainText(`${partMax('rue1')} de ${partMax('rue1')}`)
  await expect(page.getByRole('link', { name: 'Repetir' })).toHaveCount(0)
  await page.goto('./#/progreso')
  await expect(page.getByRole('link', { name: new RegExp(`Simulacro ${n}`) })).toHaveCount(1)
  await page.goto('./#/examen/reading')
  await expect(page.locator(`a[href*="-m${n}"]`)).toHaveCount(0)
})

test('simulacro de Reading: al acabarse el tiempo se corrige solo', async ({ page }) => {
  test.skip(!ready('rue', 1), 'sin contenido todavía')
  await page.clock.install()
  await page.goto('./#/simulacro/rue-m1')
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()
  await expect(page.locator('.mockparts')).toBeVisible()
  // Se adelanta el tiempo gastado en vez de simular hora y media segundo a segundo.
  await page.waitForTimeout(1000)
  await page.goto('./#/examen'); await page.waitForTimeout(500)
  await page.evaluate(() => new Promise<void>((ok) => {
    const r = indexedDB.open('ruta-c1')
    r.onsuccess = () => {
      const s = r.result.transaction('drafts', 'readwrite').objectStore('drafts'), g = s.get('rue-m1')
      g.onsuccess = () => { s.put({ ...g.result, seconds: 80 * 60 - 3 }).onsuccess = () => { r.result.close(); ok() } }
    }
  }))
  await page.goto('./#/simulacro/rue-m1')
  await expect(page.locator('.mockparts')).toBeVisible()
  const soon = page.getByText('Quedan diez minutos.')
  for (let i = 0; i < 5 && !(await soon.isVisible()); i++) await page.clock.runFor(1000)
  await expect(soon).toBeVisible()
  for (let i = 0; i < 21; i++) { await page.clock.runFor(30_000); await page.waitForTimeout(100) }
  await expect(page).toHaveURL(/resultado/)
  await expect(page.getByText('0/50')).toBeVisible()
})

test('simulacro de Listening: pasa solo a la parte siguiente y no deja controlar el audio', async ({ page }) => {
  test.skip(!ready('lis', 1), 'sin audios todavía')
  await page.clock.install()
  await page.goto('./#/simulacro/lis-m1')
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()
  await expect(page.locator('.mockparts button').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Guion' })).toHaveCount(0)
  await expect(page.locator('.player input[type=range]')).toHaveCount(0)
  await page.clock.runFor(1500)
  // Se coloca en el último paso de la parte 1: cuatro por extracto, más el repaso.
  await page.goto('./#/')
  await page.evaluate(() => new Promise<void>((ok) => { const r = indexedDB.open('ruta-c1'); r.onsuccess = () => { const s = r.result.transaction('drafts', 'readwrite').objectStore('drafts'), g = s.get('lis-m1'); g.onsuccess = () => { s.put({ ...g.result, step: 12 }).onsuccess = () => { r.result.close(); ok() } } } }))
  await page.goto('./#/simulacro/lis-m1')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByText('Repasa tus respuestas')).toBeVisible()
  await page.clock.runFor(31_000)
  await expect(page.locator('.mockparts button').nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Lee las preguntas')).toBeVisible()
})

test('prueba de nivel: se ofrece al empezar, recuerda dónde ibas y dice qué estudiar', async ({ page }) => {
  test.skip(!index.levelTest, 'sin audios todavía')
  const t = JSON.parse(readFileSync('content/level-test.json', 'utf8')) as LevelTest
  await page.goto('./')
  await page.getByRole('link', { name: /No sabes por dónde empezar/ }).click()
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()
  const pick = (n: number, l: string) => page.getByRole('group', { name: `Opciones de la pregunta ${n}`, exact: true }).getByRole('button').nth('ABCD'.indexOf(l)).click()
  for (const [i, q] of t.language.entries()) {
    if (q.topic === 'passive') { await page.getByRole('button', { name: 'No la sé' }).click(); continue }
    await pick(q.n, q.answer)
    if (i === 9) { await page.waitForTimeout(600); await page.reload(); await expect(page.getByText(`10/${t.language.length}`)).toBeVisible() }
    await page.getByRole('button', { name: 'Siguiente' }).click()
  }
  for (const q of t.reading.questions) await pick(q.n, q.answer)
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await page.getByRole('button', { name: 'Escuchar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Escuchar otra vez' })).toBeDisabled()
  for (const q of t.listening[0].questions) await pick(q.n, q.answer)
  await page.getByRole('button', { name: 'Siguiente' }).click()
  for (const q of t.listening[1].questions) await pick(q.n, q.answer)
  await page.getByRole('button', { name: 'Ver el resultado' }).click()
  await expect(page.getByRole('heading', { name: 'Por dónde empezar' })).toBeVisible()
  await expect(page.locator('ol.list a')).toHaveCount(3)
  await expect(page.locator('ol.list a').first()).toHaveAttribute('href', /passive/)
  await page.goto('./#/')
  await expect(page.getByRole('link', { name: /Lo que salió en tu prueba/ })).toBeVisible()
})

test('Writing: todas las tareas abren, con sus notas del modelo en su sitio', async ({ page }) => {
  const list = JSON.parse(readFileSync('src/generated/index.json', 'utf8')).writing as { id: string; model: boolean }[]
  await page.goto('./#/expresion')
  await expect(page.locator('a[href*="/writing/"]')).toHaveCount(list.length)
  for (const w of list.filter((x) => x.model)) {
    const data = read<{ model: { comments: unknown[] } }>(`writing/${w.id}`)
    await page.goto(`./#/writing/${w.id}`)
    await page.getByRole('button', { name: 'Modelo' }).click()
    await expect(page.locator('.prose mark')).toHaveCount(data.model.comments.length)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
})

test('Speaking: todos los juegos muestran sus seis fotos', async ({ page }) => {
  const list = JSON.parse(readFileSync('src/generated/index.json', 'utf8')).speaking as { id: string }[]
  for (const s of list) {
    await page.goto(`./#/speaking/${s.id}`)
    await page.getByRole('button', { name: 'Parte 2' }).click()
    for (const c of ['Candidato A', 'Candidato B']) {
      await page.getByRole('button', { name: c }).click()
      await expect(page.locator('.photos img')).toHaveCount(3)
      for (const img of await page.locator('.photos img').all()) { await img.scrollIntoViewIfNeeded(); await expect.poll(() => img.evaluate((x: HTMLImageElement) => x.naturalWidth)).toBeGreaterThan(0) }
    }
  }
})
