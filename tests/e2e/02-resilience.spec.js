'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const {
  APP1,
  APP2,
  loginThroughKeycloak,
  waitForKeycloak,
  dockerControl
} = require('./helpers');

async function waitForEndpoint(url, expectedStatus, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (response.status === expectedStatus) return response;
    } catch {
      // reintentar
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`Timeout esperando HTTP ${expectedStatus} en ${url}`);
}

test.describe('Resiliencia ante caídas de Keycloak', () => {
  test('las sesiones activas siguen operando, las nuevas ven 503 y todo se recupera solo', async ({ browser }) => {
    test.setTimeout(180000);
    let stopped = false;
    try {
      const context = await browser.newContext();
      const page = await context.newPage();

      await page.goto(`${APP1}/dashboard`, { waitUntil: 'domcontentloaded' });
      await loginThroughKeycloak(page);
      await expect(page.getByTestId('session-banner')).toBeVisible();
      await page.goto(`${APP2}/tickets`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('sso-banner-tickets')).toBeVisible();

      dockerControl('stop');
      stopped = true;
      await waitForKeycloak(false, 30000);

      // Liveness 200 / readiness 503 en ambas apps.
      for (const [url, appName] of [
        [`${APP1}/healthz`, 'app-rrhh'],
        [`${APP1}/readyz`, 'app-rrhh'],
        [`${APP2}/healthz`, 'app-soporte'],
        [`${APP2}/readyz`, 'app-soporte']
      ]) {
        const response = await fetch(url);
        const body = await response.json();
        expect(body.app).toBe(appName);
        if (url.endsWith('/healthz')) {
          expect(response.status).toBe(200);
          expect(body.status).toBe('ok');
        } else {
          expect(response.status).toBe(503);
          expect(body).toMatchObject({ status: 'degraded', idp: 'down' });
        }
      }

      // Las sesiones ya establecidas (tokens vigentes) siguen funcionando.
      await page.goto(`${APP1}/dashboard`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('session-username')).toHaveText('empleado1');
      await page.goto(`${APP2}/tickets`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('claim-username')).toHaveText('empleado1');

      // Un contexto nuevo recibe 503 HTML amigable, no un error de red ni 500.
      const anonContext = await browser.newContext();
      const anonPage = await anonContext.newPage();
      const dashboardResponse = await anonPage.goto(`${APP1}/dashboard`, { waitUntil: 'domcontentloaded' });
      expect(dashboardResponse.status()).toBe(503);
      await expect(anonPage.getByTestId('outage-page')).toBeVisible();
      await expect(anonPage.getByRole('heading', { name: 'Keycloak no está disponible' })).toBeVisible();

      const screenshotDir = process.env.E2E_SCREENSHOT_DIR;
      if (screenshotDir) {
        fs.mkdirSync(screenshotDir, { recursive: true });
        await anonPage.screenshot({
          path: path.join(screenshotDir, 'idp-unavailable.png'),
          fullPage: true,
          animations: 'disabled'
        });
      }

      const ticketsResponse = await anonPage.goto(`${APP2}/tickets`, { waitUntil: 'domcontentloaded' });
      expect(ticketsResponse.status()).toBe(503);
      await expect(anonPage.getByTestId('outage-page')).toBeVisible();
      await expect(anonPage.locator('body')).toHaveAttribute('data-retry-url', '/tickets');

      // Keycloak vuelve: la página de degradación hace polling a /readyz y continúa sola.
      dockerControl('start');
      stopped = false;
      await waitForKeycloak(true, 90000);
      await waitForEndpoint(`${APP2}/readyz`, 200, 30000);

      // El reintento automático navega a /tickets, que ahora redirige al login de Keycloak.
      await anonPage.waitForURL((url) => url.origin === new URL(APP2).origin || url.pathname.includes('/protocol/openid-connect/auth'), { timeout: 30000 });
      await anonPage.waitForSelector('#username', { timeout: 20000 });
      await loginThroughKeycloak(anonPage);
      await anonPage.waitForURL(`${APP2}/tickets`);
      await expect(anonPage.getByTestId('sso-banner-tickets')).toBeVisible();
      await expect(anonPage.getByTestId('claim-azp')).toHaveText('app-soporte');

      // Con la nueva sesión SSO, RRHH entra directo sin pedir credenciales.
      await anonPage.goto(`${APP1}/dashboard`, { waitUntil: 'domcontentloaded' });
      await expect(anonPage.getByTestId('session-username')).toHaveText('empleado1');

      await anonContext.close();
      await context.close();
    } finally {
      if (stopped) {
        dockerControl('start');
        await waitForKeycloak(true, 90000).catch(() => {});
      }
    }
  });

  test('logout durante la caída: cierra sesión local, completa el logout global al volver y propaga backchannel', async ({ browser }) => {
    test.setTimeout(180000);
    let stopped = false;
    try {
      const context = await browser.newContext();
      const page = await context.newPage();

      await page.goto(`${APP1}/dashboard`, { waitUntil: 'domcontentloaded' });
      await loginThroughKeycloak(page);
      await expect(page.getByTestId('session-banner')).toBeVisible();
      await page.goto(`${APP2}/tickets`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('sso-banner-tickets')).toBeVisible();

      dockerControl('stop');
      stopped = true;
      await waitForKeycloak(false, 30000);

      const logoutResponse = await page.goto(`${APP1}/logout`, { waitUntil: 'domcontentloaded' });
      expect(logoutResponse.status()).toBe(503);
      await expect(page.getByTestId('outage-page')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'No se pudo completar el cierre de sesión global' })).toBeVisible();
      const retryHref = await page.getByTestId('outage-retry').getAttribute('href');
      expect(retryHref).toContain('/protocol/openid-connect/logout');
      expect(retryHref).toContain('client_id=app-rrhh');
      expect(retryHref).toContain('post_logout_redirect_uri=');

      // La sesión local ya fue destruida aunque el IdP esté caído.
      const checkPage = await context.newPage();
      await checkPage.goto(`${APP1}/`, { waitUntil: 'domcontentloaded' });
      await expect(checkPage.getByTestId('home-status')).toHaveAttribute('data-state', 'anonymous');
      await checkPage.close();

      dockerControl('start');
      stopped = false;
      await waitForKeycloak(true, 90000);

      // Reintento automático: completa end_session_endpoint y vuelve al home anónimo.
      await page.waitForURL(`${APP1}/`, { timeout: 30000 });
      await expect(page.getByTestId('home-status')).toHaveAttribute('data-state', 'anonymous');

      // El backchannel logout de Keycloak revocó la sesión local de la app hermana.
      await page.goto(`${APP2}/tickets`, { waitUntil: 'domcontentloaded' });
      await page.waitForURL((url) => url.origin === new URL(APP2).origin || url.pathname.includes('/protocol/openid-connect/auth'), { timeout: 15000 });
      await page.waitForSelector('#username', { timeout: 15000 });

      await context.close();
    } finally {
      if (stopped) {
        dockerControl('start');
        await waitForKeycloak(true, 90000).catch(() => {});
      }
    }
  });
});
