import { expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Exercise } from '../src/content/schema.ts'
import { describe as describeQ } from '../src/exam/describe.ts'
import { questionsOf } from '../src/lib/scoring.ts'

export async function start(page: Page, name: RegExp = /A tu ritmo|Práctica/) {
  await page.getByRole('button', { name }).click()
  await expect(page.locator('.runner')).toBeVisible()
}
export async function finishExam(page: Page) {
  await page.getByRole('button', { name: 'Corregir', exact: true }).first().click()
  const dialog = page.getByRole('dialog')
  if (await dialog.isVisible().catch(() => false)) await dialog.getByRole('button', { name: 'Corregir' }).click()
  await expect(page).toHaveURL(/#\/intento\//)
  await expect(page.locator('.explain').first()).toBeAttached()
}
/** Cierra y vuelve a abrir la app como si se hubiera matado el proceso: misma base de datos, historial nuevo. */
export async function reopen(page: Page) {
  const next = await page.context().newPage()
  await page.close()
  await next.goto('./')
  return next
}

export const read = <T,>(f: string) => JSON.parse(readFileSync(`content/${f}.json`, 'utf8')) as T
export const key = (ex: Exercise) => questionsOf(ex).map((q) => { const d = describeQ(ex, q.n); return { n: q.n, a: d.answer ?? d.accepted![0] } })

export async function answer(page: Page, ex: Exercise, n: number, a: string) {
  const input = page.locator(`input[data-gap="${n}"]`)
  if (await input.count()) return input.fill(a)
  if (ex.part === 'rue7') {
    await page.locator('.slot').nth(n - 1).click()
    await page.locator('.para', { has: page.locator('.n', { hasText: new RegExp(`^${a}$`) }) }).click()
    return
  }
  if (ex.part === 'rue1') await page.getByRole('button', { name: new RegExp(`^Hueco ${n}[,:]`) }).click()
  const q = page.locator(`[data-q="${n}"]`)
  if (await q.locator('select').count()) await q.locator('select').selectOption(a)
  else await q.getByRole('button', { name: new RegExp(`^${a}(\\b|$)`) }).first().click()
}
export const questionsTab = async (page: Page) => { const b = page.getByRole('button', { name: 'Preguntas' }); if (await b.isVisible()) await b.click() }
