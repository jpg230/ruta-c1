// Capturas de todas las pantallas, para revisarlas a ojo:  npm run capturas
import { test, type Page } from '@playwright/test'
import { finishExam, start } from './ayuda.ts'

test.skip(!process.env.CAPTURAS, 'solo con CAPTURAS=1')
test.setTimeout(600_000)

const routes = ['/', '/gramatica', '/gramatica/tema/conditionals', '/gramatica/verbos', '/gramatica/verbos/prueba', '/gramatica/phrasal', '/examen', '/examen/reading', '/examen/listening', '/expresion', '/writing/essay-001', '/speaking/speaking-001', '/repaso', '/repaso/sesion', '/progreso', '/ajustes', '/ejercicio/rue8-002']
const running = ['rue1-001', 'rue2-001', 'rue3-001', 'rue4-001', 'rue5-001', 'rue6-001', 'rue7-001', 'rue8-001', 'lis1-001', 'lis2-001', 'lis3-001', 'lis4-001']

for (const theme of ['light', 'dark'] as const) test(`capturas ${theme}`, async ({ page }, info) => {
  const shot = async (p: Page, name: string) => { await p.waitForTimeout(250); await p.screenshot({ path: `capturas/${info.project.name}-${theme}/${name}.png` }) }
  await page.addInitScript((t) => localStorage.setItem('ajustes', JSON.stringify({ theme: t, size: 'm' })), theme)
  await page.goto('./')
  for (const id of running) {
    await page.goto(`./#/ejercicio/${id}`)
    if (!(await page.getByRole('button', { name: /A tu ritmo|Práctica/ }).isVisible({ timeout: 5000 }).catch(() => false))) await page.waitForTimeout(600)
    if (!(await page.getByRole('button', { name: /A tu ritmo|Práctica/ }).isVisible())) continue
    await start(page)
    await shot(page, `hacer-${id}`)
    const qs = page.getByRole('button', { name: /^(Preguntas|Párrafos)$/ })
    if (await qs.isVisible()) { await qs.click(); await shot(page, `hacer-${id}-b`) }
    await finishExam(page)
    await shot(page, `corregir-${id}`)
    const text = page.getByRole('button', { name: /^(Texto|Transcripción)$/ })
    if (await text.isVisible()) { await text.click(); await shot(page, `corregir-${id}-b`) }
  }
  for (const r of routes) { await page.goto(`./#${r}`); await page.waitForTimeout(400); await shot(page, r.slice(1).replace(/\//g, '-') || 'inicio') }
})

for (const theme of ['light', 'dark'] as const) test(`capturas de simulacros y nivel ${theme}`, async ({ page }, info) => {
  const shot = async (name: string) => { await page.waitForTimeout(400); await page.screenshot({ path: `capturas/${info.project.name}-${theme}/${name}.png` }) }
  await page.addInitScript((t) => localStorage.setItem('ajustes', JSON.stringify({ theme: t, size: 'm' })), theme)
  for (const id of ['rue-m1', 'lis-m1']) {
    await page.goto(`./#/simulacro/${id}`)
    const go = page.getByRole('button', { name: 'Empezar', exact: true })
    if (!(await go.isVisible({ timeout: 5000 }).catch(() => false))) await page.waitForTimeout(800)
    if (!(await go.isVisible())) continue
    await shot(`simulacro-${id}`)
    await go.click(); await shot(`simulacro-${id}-hacer`)
    await page.getByRole('button', { name: 'Terminar', exact: true }).click(); await shot(`simulacro-${id}-terminar`)
    await page.getByRole('button', { name: 'Terminar y corregir' }).click()
    await page.waitForURL(/resultado/); await shot(`simulacro-${id}-resultado`)
  }
  await page.goto('./#/examen'); await shot('examen-con-simulacros')
  await page.goto('./#/nivel'); await shot('nivel')
  const go = page.getByRole('button', { name: /Empezar/ })
  if (!(await go.isVisible())) return
  await go.click(); await shot('nivel-hacer')
})
