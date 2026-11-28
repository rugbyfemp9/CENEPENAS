// "Reportar un problema": the button in the desktop sidebar and in Mi perfil, the form,
// what it sends to the report-problem function, and the ./#reportar link.
import { test, expect } from '@playwright/test';
import { setupApp, openApp, goToSection, USERS, VIEWPORTS, relevantErrors } from './support/app.js';

const modal = (page) => page.locator('#report-problem-modal');
const reportCalls = (backend) => backend.functionCalls.filter((c) => c.name === 'report-problem');

test('from the sidebar: the current section comes chosen, and the note is sent', async ({ page }) => {
  const { backend, errors } = await setupApp(page, { user: USERS.player });
  await openApp(page);
  await goToSection(page, 'multas');

  await page.locator('#sidebar-report').click();
  await expect(modal(page)).toHaveClass(/active/);
  await expect(modal(page).locator('h3')).toHaveText('Reportar un problema');
  await expect(page.locator('#report-section')).toHaveValue('multas');

  await page.locator('#report-text').fill('Al pagar una multa se queda cargando');
  await modal(page).getByRole('button', { name: 'Enviar' }).click();

  await expect(page.locator('#report-thanks')).toBeVisible();
  const calls = reportCalls(backend);
  expect(calls).toHaveLength(1);
  expect(calls[0].body).toMatchObject({ text: 'Al pagar una multa se queda cargando', section: 'multas' });
  expect(calls[0].body.device).toMatch(/^Web · 1280x720 · Mozilla/);
  // Sent with the user's session, so the function knows who reported it.
  expect(calls[0].authorization).toMatch(/^Bearer /);

  await modal(page).getByRole('button', { name: 'Cerrar' }).click();
  await expect(modal(page)).not.toHaveClass(/active/);
  expect(relevantErrors(errors)).toEqual([]);
});

test('subpages count as their section, and other places as "Otro"', async ({ page }) => {
  await setupApp(page, { user: USERS.player });
  await openApp(page);

  await goToSection(page, 'tercer-historial');
  await page.locator('#sidebar-report').click();
  await expect(page.locator('#report-section')).toHaveValue('tercer');
  await modal(page).getByRole('button', { name: 'Cancelar' }).click();

  await goToSection(page, 'test');
  await page.locator('#sidebar-report').click();
  await expect(page.locator('#report-section')).toHaveValue('otro');
  await expect(page.locator('#report-section option:checked')).toHaveText('Otro / no lo sé');
});

test('a note that is too short is not sent', async ({ page }) => {
  const { backend } = await setupApp(page, { user: USERS.player });
  await openApp(page);

  await page.locator('#sidebar-report').click();
  await page.locator('#report-text').fill('  mal ');
  await modal(page).getByRole('button', { name: 'Enviar' }).click();

  await expect(page.locator('#report-message')).toHaveText('Escribe un poco más para que se entienda qué ha pasado.');
  expect(reportCalls(backend)).toEqual([]);
});

test('if sending fails, the note stays in the form with a message', async ({ page }) => {
  const { backend } = await setupApp(page, { user: USERS.player });
  backend.functionResponses['report-problem'] = { status: 500, body: { error: 'server_error' } };
  await openApp(page);

  await page.locator('#sidebar-report').click();
  await page.locator('#report-text').fill('La galería no carga las fotos');
  await modal(page).getByRole('button', { name: 'Enviar' }).click();

  await expect(page.locator('#report-message')).toHaveText('No se ha podido enviar. Revisa la conexión e inténtalo otra vez.');
  await expect(page.locator('#report-text')).toHaveValue('La galería no carga las fotos');

  // The daily limit gets its own message.
  backend.functionResponses['report-problem'] = { status: 429, body: { error: 'daily_limit' } };
  await modal(page).getByRole('button', { name: 'Enviar' }).click();
  await expect(page.locator('#report-message')).toContainText('Has enviado muchos reportes hoy');
});

test('in Catalan', async ({ page }) => {
  await setupApp(page, { user: USERS.player });
  await openApp(page);
  await page.evaluate(() => window.setLang('ca'));

  await page.locator('#sidebar-report').click();
  await expect(modal(page).locator('h3')).toHaveText('Reportar un problema');
  await expect(modal(page).getByRole('button', { name: 'Enviar' })).toBeVisible();
  await expect(page.locator('#report-section option[value="asistencia"]')).toHaveText('Assistència');
});

test('on mobile, the button is a card in Vestuario', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.mobile);
  const { backend } = await setupApp(page, { user: USERS.player });
  await openApp(page);
  await goToSection(page, 'vestuario');

  const card = page.locator('#vest-card-report');
  await expect(card).toContainText('Reportar un problema');
  await expect(card).toContainText('¿Algo no funciona? Cuéntanoslo');
  await card.click();
  await expect(modal(page)).toHaveClass(/active/);
  // Vestuario is a hub, not a section of its own: nothing is chosen for you.
  await expect(page.locator('#report-section')).toHaveValue('otro');
  await page.locator('#report-text').fill('No puedo cambiar la foto de perfil');
  await modal(page).getByRole('button', { name: 'Enviar' }).click();
  await expect(page.locator('#report-thanks')).toBeVisible();
  expect(reportCalls(backend)[0].body.device).toContain('390x844');
});

test('the ./#reportar link (for WhatsApp) opens the form after logging in', async ({ page }) => {
  await setupApp(page, { user: USERS.player });
  await page.goto('./index.html#reportar');

  await expect(modal(page)).toHaveClass(/active/);
  expect(new URL(page.url()).hash).toBe('');
});

test('with the app already open, the #reportar link opens the form', async ({ page }) => {
  await setupApp(page, { user: USERS.player });
  await openApp(page);
  await goToSection(page, 'liga');

  await page.evaluate(() => { location.hash = 'reportar'; });

  await expect(modal(page)).toHaveClass(/active/);
  await expect(page.locator('#sec-liga')).toHaveClass(/active/);
  expect(new URL(page.url()).hash).toBe('');
});
