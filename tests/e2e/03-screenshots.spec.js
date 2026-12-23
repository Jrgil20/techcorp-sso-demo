'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { APP1, APP2, KEYCLOAK, loginThroughKeycloak } = require('./helpers');

const screenshotDir = process.env.E2E_SCREENSHOT_DIR;

async function snap(page, name) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(900);
  await page.screenshot({
    path: path.join(screenshotDir, name),
    fullPage: true,
    animations: 'disabled'
  });
}

test.describe('Capturas de documentación', () => {
  test.skip(!screenshotDir, 'Solo se ejecuta cuando E2E_SCREENSHOT_DIR está definido');

  test('captura los estados principales de la PoC', async ({ browser }) => {
    test.setTimeout(120000);
    fs.mkdirSync(screenshotDir, { recursive: true });

    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();

    await page.goto(`${APP1}/`, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('home-status')).toHaveAttribute('data-state', 'anonymous');
    await snap(page, 'rrhh-unauthenticated.png');

    await page.getByTestId('login-cta').click();
    await page.waitForSelector('#username');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(screenshotDir, 'keycloak-login.png'), fullPage: true });

    await loginThroughKeycloak(page);
    await page.waitForURL(`${APP1}/dashboard`);
    await expect(page.getByTestId('session-banner')).toBeVisible();
    await expect(page.getByTestId('token-countdown')).toHaveText(/^\d{2}:\d{2}$/);
    await snap(page, 'rrhh-dashboard.png');

    await page.getByTestId('sso-tickets-cta').click();
    await page.waitForURL(`${APP2}/tickets`);
    await expect(page.getByTestId('sso-banner-tickets')).toBeVisible();
    await snap(page, 'soporte-tickets.png');

    await page.goto(`${APP2}/`, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('sso-banner')).toBeVisible();
    await snap(page, 'soporte-sso-banner.png');

    await context.close();

    // Panel de administración de Keycloak con el realm TechCorp y sus clientes.
    const adminContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const adminPage = await adminContext.newPage();
    await adminPage.goto(`${KEYCLOAK}/admin/`, { waitUntil: 'domcontentloaded' });
    await adminPage.waitForSelector('#username');
    await adminPage.fill('#username', 'admin');
    await adminPage.fill('#password', 'admin123');
    await adminPage.click('#kc-login');
    await adminPage.waitForURL(/\/admin\/.*console/, { timeout: 30000 });
    const manageRealms = adminPage.getByText('Manage realms', { exact: true });
    await manageRealms.waitFor({ timeout: 20000 });
    await manageRealms.click();
    const techCorp = adminPage.getByText('TechCorp', { exact: true }).first();
    await techCorp.waitFor({ timeout: 15000 });
    await techCorp.click();
    const clientsLink = adminPage.getByRole('link', { name: 'Clients', exact: true });
    await clientsLink.waitFor({ timeout: 15000 });
    await clientsLink.click();
    await adminPage.getByText('app-rrhh', { exact: true }).waitFor({ timeout: 15000 });
    await adminPage.getByText('app-soporte', { exact: true }).waitFor({ timeout: 15000 });
    await adminPage.waitForTimeout(800);
    await adminPage.screenshot({ path: path.join(screenshotDir, 'keycloak-admin.png'), fullPage: false });

    await adminContext.close();
  });
});
