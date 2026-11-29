// "¿Has olvidado tu contraseña?": the login overlay asks for the email and Supabase sends
// a reset link (POST /auth/v1/recover). The link opens the app with
// #access_token=...&type=recovery; supabase-js then fires PASSWORD_RECOVERY and the app
// asks for the new password (PUT /auth/v1/user). The message after the request is the
// same whether the email has an account or not.
import { test, expect } from '@playwright/test';
import { setupApp, openApp, USERS, VIEWPORTS, NOW, relevantErrors } from './support/app.js';
import { PROJECT_REF, sessionFor } from './support/fake-supabase.js';

const TOKEN_KEY = `sb-${PROJECT_REF}-auth-token`;
const overlay = (page) => page.locator('#auth-overlay');
const loginView = (page) => page.locator('#auth-login-view');
const forgotView = (page) => page.locator('#auth-forgot-view');
const newPasswordView = (page) => page.locator('#auth-new-password-view');
const authWrites = (backend) => backend.mutations.filter((m) => m.kind === 'auth');

async function startLoggedOut(page, { lang } = {}) {
  await page.setViewportSize(VIEWPORTS.desktop);
  const ctx = await setupApp(page, { user: null });
  if (lang) await page.addInitScript((l) => localStorage.setItem('cnpenas:lang', l), lang);
  return ctx;
}

// The link in the reset email: Supabase verifies the token and redirects to redirectTo
// with the recovery session in the hash (implicit flow, the supabase-js default).
function recoveryHash(user) {
  const s = sessionFor(user, NOW);
  return `#access_token=${s.access_token}&expires_at=${s.expires_at}&expires_in=${s.expires_in}`
    + `&refresh_token=${s.refresh_token}&token_type=bearer&type=recovery`;
}

test('forgot password link asks for the email and always shows the same message', async ({ page }) => {
  const { backend, errors } = await startLoggedOut(page);
  await openApp(page);

  await page.locator('#login-email-input').fill('jugadora@cnpenas.test');
  await loginView(page).getByText('¿Has olvidado tu contraseña?').click();
  await expect(loginView(page)).toBeHidden();
  await expect(forgotView(page)).toBeVisible();
  await expect(forgotView(page).locator('h3')).toHaveText('Recuperar contraseña');

  // The email typed on the login form is carried over.
  const email = page.locator('#forgot-email-input');
  await expect(email).toHaveValue('jugadora@cnpenas.test');
  await email.fill('');
  await forgotView(page).getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(page.locator('#forgot-message')).toHaveText('Introduce tu email.');
  expect(authWrites(backend)).toEqual([]);

  const sent = 'Si existe una cuenta con este email, te hemos enviado un enlace para cambiar la contraseña.';
  await email.fill('  jugadora@cnpenas.test ');
  await forgotView(page).getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(page.locator('#forgot-message')).toHaveText(sent);

  // An email with no account gets exactly the same answer.
  await email.fill('nadie@cnpenas.test');
  await forgotView(page).getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(page.locator('#forgot-message')).toHaveText(sent);

  // redirectTo is the page the app runs on (on GitHub Pages: https://rugbyfemp9.github.io/CENEPENAS/).
  const redirectTo = await page.evaluate(() => location.origin + location.pathname);
  expect(authWrites(backend)).toEqual([
    { kind: 'auth', action: 'recover', email: 'jugadora@cnpenas.test', redirectTo },
    { kind: 'auth', action: 'recover', email: 'nadie@cnpenas.test', redirectTo },
  ]);

  await forgotView(page).getByText('Volver a iniciar sesión').click();
  await expect(loginView(page)).toBeVisible();
  await expect(forgotView(page)).toBeHidden();
  expect(relevantErrors(errors)).toEqual([]);
});

test('opening the recovery link asks for a new password, saves it and logs in', async ({ page }) => {
  const { backend, errors } = await startLoggedOut(page);
  // The token in the link belongs to this user.
  backend.currentUser = USERS.player;
  await page.goto(`./index.html${recoveryHash(USERS.player)}`);

  await expect(newPasswordView(page)).toBeVisible();
  await expect(overlay(page)).toBeVisible();
  await expect(loginView(page)).toBeHidden();
  await expect(newPasswordView(page).locator('h3')).toHaveText('Nueva contraseña');
  // The tokens are removed from the address bar.
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('');

  const save = newPasswordView(page).getByRole('button', { name: 'Guardar contraseña' });
  const msg = page.locator('#new-password-error');
  await save.click();
  await expect(msg).toHaveText('Escribe la nueva contraseña dos veces.');
  await page.locator('#new-password-input').fill('nueva-clave-1');
  await page.locator('#new-password-repeat-input').fill('nueva-clave-2');
  await save.click();
  await expect(msg).toHaveText('Las dos contraseñas no coinciden.');
  expect(authWrites(backend)).toEqual([]);

  await page.locator('#new-password-repeat-input').fill('nueva-clave-1');
  await save.click();
  await expect(overlay(page)).toBeHidden();
  await expect(page.locator('#profile-name-display')).toHaveText('Júlia Serra');
  expect(authWrites(backend)).toEqual([{ kind: 'auth', action: 'updateUser', password: 'nueva-clave-1' }]);
  const stored = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), TOKEN_KEY));
  expect(stored.user.email).toBe('jugadora@cnpenas.test');
  expect(relevantErrors(errors)).toEqual([]);
});

test('forgot password and new password screens in Catalan', async ({ page }) => {
  const { backend } = await startLoggedOut(page, { lang: 'ca' });
  await openApp(page);
  await loginView(page).getByText('Has oblidat la contrasenya?').click();
  await expect(forgotView(page).locator('h3')).toHaveText('Recuperar la contrasenya');
  await page.locator('#forgot-email-input').fill('jugadora@cnpenas.test');
  await forgotView(page).getByRole('button', { name: 'Enviar enllaç' }).click();
  await expect(page.locator('#forgot-message')).toHaveText(
    "Si hi ha un compte amb aquest email, t'hem enviat un enllaç per canviar la contrasenya.");
  await expect(forgotView(page).getByText("Tornar a iniciar sessió")).toBeVisible();

  backend.currentUser = USERS.player;
  // A fresh page load, as when the link is opened from the email (a hash-only goto
  // would not reload the app).
  await page.goto('about:blank');
  await page.goto(`./index.html${recoveryHash(USERS.player)}`);
  await expect(newPasswordView(page).locator('h3')).toHaveText('Nova contrasenya');
  const save = newPasswordView(page).getByRole('button', { name: 'Desar la contrasenya' });
  await save.click();
  await expect(page.locator('#new-password-error')).toHaveText('Escriu la nova contrasenya dues vegades.');
  await page.locator('#new-password-input').fill('a');
  await page.locator('#new-password-repeat-input').fill('b');
  await save.click();
  await expect(page.locator('#new-password-error')).toHaveText('Les dues contrasenyes no coincideixen.');
});
