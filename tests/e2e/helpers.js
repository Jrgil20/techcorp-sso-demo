'use strict';

const { execFileSync } = require('node:child_process');

const APP1 = (process.env.E2E_APP1_URL || 'http://localhost:3000').replace(/\/$/, '');
const APP2 = (process.env.E2E_APP2_URL || 'http://localhost:4000').replace(/\/$/, '');
const KEYCLOAK = (process.env.E2E_KEYCLOAK_URL || 'http://localhost:8080').replace(/\/$/, '');
const KEYCLOAK_CONTAINER = process.env.E2E_KEYCLOAK_CONTAINER || 'keycloak-sso';
const REALM = process.env.E2E_KEYCLOAK_REALM || 'TechCorp';
const DISCOVERY_URL = `${KEYCLOAK}/realms/${REALM}/.well-known/openid-configuration`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function loginThroughKeycloak(page, username = 'empleado1', password = '1234') {
  await page.waitForSelector('#username', { timeout: 15000 });
  await page.fill('#username', username);
  await page.fill('#password', password);
  await page.click('#kc-login');
}

async function loginToApp1(page) {
  await page.goto(`${APP1}/dashboard`, { waitUntil: 'domcontentloaded' });
  await loginThroughKeycloak(page);
  await page.waitForSelector('[data-testid="session-banner"]', { timeout: 15000 });
}

async function waitForKeycloak(up, timeoutMs = 90000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(DISCOVERY_URL, { signal: AbortSignal.timeout(1500) });
      if (up && response.ok) return;
      if (!up && !response.ok) return;
    } catch {
      if (!up) return;
    }
    await sleep(700);
  }
  throw new Error(`Timeout esperando Keycloak ${up ? 'arriba' : 'caído'} en ${DISCOVERY_URL}`);
}

function dockerControl(action) {
  const args = action === 'stop' ? ['stop', '-t', '2', KEYCLOAK_CONTAINER] : ['start', KEYCLOAK_CONTAINER];
  execFileSync('docker', args, { stdio: 'pipe', timeout: 30000 });
}

module.exports = {
  APP1,
  APP2,
  KEYCLOAK,
  KEYCLOAK_CONTAINER,
  REALM,
  DISCOVERY_URL,
  sleep,
  loginThroughKeycloak,
  loginToApp1,
  waitForKeycloak,
  dockerControl
};
