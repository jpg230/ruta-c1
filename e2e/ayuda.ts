import { expect, type Page } from '@playwright/test'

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
