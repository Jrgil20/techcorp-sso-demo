'use strict';

const { test, expect } = require('@playwright/test');
const { APP1, APP2, KEYCLOAK, loginThroughKeycloak } = require('./helpers');

test.describe('SSO OIDC con Keycloak', () => {
  test('flujo completo: login en RRHH, SSO directo a Soporte, azp distintos y filtros', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto(`${APP1}/`, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('home-status')).toHaveAttribute('data-state', 'anonymous');
    await expect(page.getByRole('heading', { name: 'Portal de Recursos Humanos' })).toBeVisible();

    await page.getByTestId('login-cta').click();
    await page.waitForURL((url) => url.origin === new URL(KEYCLOAK).origin && url.pathname.includes('/protocol/openid-connect/auth'));

    const authUrl = new URL(page.url());
    expect(authUrl.searchParams.get('client_id')).toBe('app-rrhh');
    expect(authUrl.searchParams.get('response_type')).toBe('code');
    expect(authUrl.searchParams.get('redirect_uri')).toContain(`${APP1}/dashboard`);
    expect(authUrl.searchParams.get('state')).toBeTruthy();

    await loginThroughKeycloak(page);
    await page.waitForURL(`${APP1}/dashboard`);
    await expect(page.getByTestId('session-banner')).toBeVisible();
    await expect(page.getByTestId('session-username')).toHaveText('empleado1');
    await expect(page.getByTestId('claim-azp')).toHaveText('app-rrhh');
    await expect(page.getByTestId('claim-iss')).toContainText('/realms/TechCorp');
    await expect(page.getByTestId('claim-username')).toHaveText('empleado1');
    await expect(page.getByTestId('token-countdown')).toHaveText(/^\d{2}:\d{2}$/);
    expect(new URL(page.url()).search).toBe('');
    await expect(page.getByTestId('logout-link')).toBeVisible();

    // Segunda aplicación: Keycloak reconoce la sesión SSO y no pide credenciales.
    await page.getByTestId('sso-tickets-cta').click();
    await page.waitForURL(`${APP2}/tickets`);
    await expect(page.getByTestId('sso-banner-tickets')).toBeVisible();
    await expect(page.getByTestId('claim-azp')).toHaveText('app-soporte');
    await expect(page.getByTestId('claim-username')).toHaveText('empleado1');
    await expect(page.getByTestId('claim-iss')).toContainText('/realms/TechCorp');
    await expect(page.getByTestId('token-countdown')).toHaveText(/^\d{2}:\d{2}$/);

    // Filtro interactivo de tickets.
    await page.getByRole('button', { name: 'Resuelto', exact: true }).click();
    await expect(page.locator('.ticket:not([hidden])')).toHaveCount(1);
    await expect(page.getByTestId('ticket-TKT-003')).toBeVisible();
    await expect(page.getByTestId('ticket-count')).toHaveText('1 ticket');
    await page.getByRole('button', { name: 'Abierto', exact: true }).click();
    await expect(page.locator('.ticket:not([hidden])')).toHaveCount(2);
    await page.getByRole('button', { name: 'Todos', exact: true }).click();
    await expect(page.locator('.ticket:not([hidden])')).toHaveCount(4);
    await expect(page.getByTestId('ticket-count')).toHaveText('4 tickets');

    // Ambas sesiones locales coexisten (cookies con nombres distintos por app).
    await page.goto(`${APP1}/dashboard`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('session-username')).toHaveText('empleado1');
    await page.goto(`${APP2}/`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('sso-banner')).toBeVisible();
    await expect(page.getByTestId('sso-banner')).toContainText('empleado1');

    expect(pageErrors).toEqual([]);
    await context.close();
  });

  test('aislamiento entre navegadores: sin cookie del IdP se exige login', async ({ browser }) => {
    const contextA = await browser.newContext();
    const pageA = await contextA.newPage();
    await pageA.goto(`${APP1}/dashboard`, { waitUntil: 'domcontentloaded' });
    await loginThroughKeycloak(pageA);
    await pageA.waitForSelector('[data-testid="session-banner"]');

    // Navegador B limpio (sin cookie KEYCLOAK_SESSION).
    const contextB = await browser.newContext();
    const pageB = await contextB.newPage();
    await pageB.goto(`${APP2}/tickets`, { waitUntil: 'domcontentloaded' });
    await pageB.waitForURL((url) => url.origin === new URL(KEYCLOAK).origin && url.pathname.includes('/protocol/openid-connect/auth'));
    const authUrl = new URL(pageB.url());
    expect(authUrl.searchParams.get('client_id')).toBe('app-soporte');
    expect(authUrl.searchParams.get('response_type')).toBe('code');
    expect(authUrl.searchParams.get('redirect_uri')).toContain(`${APP2}/tickets`);
    await expect(pageB.locator('#username')).toBeVisible();

    // El navegador A conserva su sesión SSO y entra directo.
    await pageA.goto(`${APP2}/tickets`, { waitUntil: 'domcontentloaded' });
    await expect(pageA.getByTestId('sso-banner-tickets')).toBeVisible();
    await expect(pageA.getByTestId('claim-azp')).toHaveText('app-soporte');

    await contextA.close();
    await contextB.close();
  });

  test('single logout: cerrar sesión en una app invalida la sesión local de la otra', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    // a) Logout desde RRHH.
    await page.goto(`${APP1}/dashboard`, { waitUntil: 'domcontentloaded' });
    await loginThroughKeycloak(page);
    await page.waitForSelector('[data-testid="session-banner"]');
    await page.goto(`${APP2}/tickets`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('sso-banner-tickets')).toBeVisible();
    await page.goto(`${APP1}/dashboard`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('logout-link').click();
    await page.waitForURL(`${APP1}/`);
    await expect(page.getByTestId('home-status')).toHaveAttribute('data-state', 'anonymous');

    await page.goto(`${APP2}/tickets`, { waitUntil: 'domcontentloaded' });
    await page.waitForURL((url) => url.origin === new URL(KEYCLOAK).origin && url.pathname.includes('/protocol/openid-connect/auth'));
    await expect(page.locator('#username')).toBeVisible();
    await page.goto(`${APP2}/`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('home-status')).toHaveAttribute('data-state', 'anonymous');

    // b) Logout desde Soporte IT (simétrico).
    await page.goto(`${APP1}/dashboard`, { waitUntil: 'domcontentloaded' });
    await loginThroughKeycloak(page);
    await page.waitForSelector('[data-testid="session-banner"]');
    await page.goto(`${APP2}/tickets`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('sso-banner-tickets')).toBeVisible();
    await page.getByTestId('logout-link-dashboard').click();
    await page.waitForURL(`${APP2}/`);
    await expect(page.getByTestId('home-status')).toHaveAttribute('data-state', 'anonymous');

    await page.goto(`${APP1}/dashboard`, { waitUntil: 'domcontentloaded' });
    await page.waitForURL((url) => url.origin === new URL(KEYCLOAK).origin && url.pathname.includes('/protocol/openid-connect/auth'));
    await expect(page.locator('#username')).toBeVisible();

    await context.close();
  });
});
