#!/usr/bin/env node
'use strict';

const keycloakUrl = (process.env.KEYCLOAK_URL || 'http://localhost:8080').replace(/\/$/, '');
const realm = process.env.KEYCLOAK_REALM || 'TechCorp';
const timeoutMs = Number(process.env.KEYCLOAK_WAIT_TIMEOUT_MS || 90000);
const endpoint = `${keycloakUrl}/realms/${realm}/.well-known/openid-configuration`;
const startedAt = Date.now();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForKeycloak() {
  process.stdout.write(`Esperando a Keycloak en ${endpoint} `);
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(2000) });
      if (response.ok) {
        process.stdout.write(` listo en ${((Date.now() - startedAt) / 1000).toFixed(1)}s\n`);
        return;
      }
    } catch {
      // El IdP todavía no acepta conexiones; seguimos intentando.
    }
    process.stdout.write('.');
    await sleep(1000);
  }
  process.stdout.write('\n');
  console.error(`Keycloak no respondió dentro de ${timeoutMs} ms. Revisa: pnpm kc:logs`);
  process.exit(1);
}

waitForKeycloak().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
