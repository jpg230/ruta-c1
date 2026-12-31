import { expect, test, type Browser, type Page } from '@playwright/test'

const device = async (b: Browser) => { const p = await (await b.newContext()).newPage(); await p.goto('./#/ajustes'); return p }
/** Entra con la ventana de Google del emulador: la primera vez crea la persona; después la elige de la lista. */
async function enter(page: Page, email: string) {
  const button = page.getByRole('button', { name: 'Entrar con Google' })
  await expect(button).toBeEnabled()
  const [popup] = await Promise.all([page.waitForEvent('popup'), button.click()])
  await popup.waitForLoadState()
  const known = popup.getByText(email)
  if (await known.count()) await known.first().click()
  else {
    await popup.getByRole('button', { name: /Add new account/i }).click()
    await popup.locator('#email-input').fill(email)
    await popup.getByRole('button', { name: /Sign in with/i }).click()
  }
}
const inside = (page: Page, email: string) => expect(page.getByText(`Has entrado como ${email}`)).toBeVisible()
const synced = (page: Page) => expect(page.getByText(/Sincronizado:/)).toBeVisible({ timeout: 60_000 })
async function verbs(page: Page) {
  // Un repaso añadido basta como progreso visible.
  await page.goto('./#/gramatica/phrasal')
  await page.getByRole('button', { name: /Añadir .* al repaso|Añadir al repaso/ }).first().click()
}

test('entrar incorpora lo hecho sin cuenta, llega a otro dispositivo y otra persona no lo ve', async ({ browser }) => {
  const phone = await device(browser)
  await verbs(phone)
  await phone.goto('./#/ajustes')
  await enter(phone, 'ana@example.com'); await inside(phone, 'ana@example.com')
  const t = Date.now(); await synced(phone); console.log(`primera sincronización: ${Date.now() - t} ms`)

  const computer = await device(browser)
  await enter(computer, 'ana@example.com'); await inside(computer, 'ana@example.com'); await synced(computer)
  await computer.goto('./#/repaso')
  await expect(computer.getByText('Tus tarjetas (1)')).toBeVisible()

  const other = await device(browser)
  await enter(other, 'luis@example.com'); await inside(other, 'luis@example.com'); await synced(other)
  await other.goto('./#/repaso')
  await expect(other.getByText(/Tus tarjetas \(1\)/)).toHaveCount(0)

  // Al recargar sigue dentro.
  await computer.goto('./#/ajustes'); await computer.reload(); await inside(computer, 'ana@example.com')
})

test('sin conexión se sigue trabajando y se sube al volver', async ({ browser }) => {
  const a = await device(browser)
  await enter(a, 'eva@example.com'); await synced(a)
  await a.goto('./#/gramatica/phrasal'); await expect(a.getByRole('heading', { name: 'Phrasal verbs' })).toBeVisible()
  await a.context().setOffline(true)
  await a.getByRole('button', { name: /Añadir .* al repaso|Añadir al repaso/ }).first().click()
  await a.waitForTimeout(9000)
  await a.context().setOffline(false)
  await a.waitForTimeout(3000)
  const b = await device(browser)
  await enter(b, 'eva@example.com'); await synced(b)
  await b.goto('./#/repaso')
  await expect(b.getByText('Tus tarjetas (1)')).toBeVisible()
})

test('en un dispositivo compartido, avisa antes de cambiar de cuenta y no mezcla', async ({ browser }) => {
  const p = await device(browser)
  await verbs(p); await p.goto('./#/ajustes')
  await enter(p, 'marta@example.com'); await synced(p)
  await p.getByRole('button', { name: 'Cerrar sesión' }).click()
  await enter(p, 'pablo@example.com')
  await expect(p.getByRole('dialog', { name: /otra cuenta/ })).toBeVisible()
  await p.getByRole('button', { name: 'Quitarlo y cargar el mío' }).click()
  await inside(p, 'pablo@example.com')
  await p.goto('./#/repaso')
  await expect(p.getByText(/Tus tarjetas \(1\)/)).toHaveCount(0)
})

test('borrar todo también vacía la cuenta y los demás dispositivos', async ({ browser }) => {
  const a = await device(browser)
  await verbs(a); await a.goto('./#/ajustes')
  await enter(a, 'sara@example.com'); await synced(a)
  const b = await device(browser)
  await enter(b, 'sara@example.com'); await synced(b)
  await a.getByRole('button', { name: 'Borrar todo' }).click()
  await expect(a.getByText('y también lo que hay en tu cuenta')).toBeVisible()
  await a.getByRole('dialog').getByRole('button', { name: 'Borrar todo' }).click()
  await a.waitForTimeout(3000)
  await b.getByRole('button', { name: 'Sincronizar' }).click(); await b.waitForTimeout(2000)
  await b.goto('./#/repaso')
  await expect(b.getByText(/Tus tarjetas \(1\)/)).toHaveCount(0)
})
