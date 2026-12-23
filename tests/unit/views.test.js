'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const views1 = require('../../app1/views');
const views2 = require('../../app2/views');
const { createBackchannelLogout } = require('../../app2/backchannel');

test('escapeHtml neutraliza payloads XSS en las vistas', () => {
  const payload = `<script>alert("x")</script>`;
  assert.equal(views1.escapeHtml(payload), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  assert.equal(views2.escapeHtml(payload), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  assert.equal(views1.escapeHtml(undefined), '');
  assert.equal(views2.escapeHtml(null), '');
});

test('las vistas escapan claims del usuario en dashboard y tickets', () => {
  const maliciousUser = {
    preferred_username: '<img src=x onerror=alert(1)>',
    name: '<b>Juan</b>',
    email: 'juan@example.com"><script>alert(1)</script>',
    iss: 'http://localhost:8080/realms/TechCorp',
    azp: 'app-rrhh',
    iat: 1_700_000_000,
    exp: 1_700_000_300
  };
  const dashboard = views1.renderDashboard({
    userData: maliciousUser,
    otherAppUrl: 'http://localhost:4000',
    keycloakUrl: 'http://localhost:8080'
  });
  assert.ok(dashboard.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(dashboard.includes('&lt;b&gt;Juan&lt;/b&gt;'));
  assert.equal(dashboard.includes('<img src=x onerror=alert(1)>'), false);
  assert.equal(dashboard.includes('<script>alert(1)</script>'), false);

  const tickets = views2.renderTickets({
    userData: { ...maliciousUser, azp: 'app-soporte' },
    otherAppUrl: 'http://localhost:3000',
    keycloakUrl: 'http://localhost:8080'
  });
  assert.ok(tickets.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.equal(tickets.includes('<script>alert(1)</script>'), false);
});

test('vistas mantienen los textos académicos esenciales', () => {
  const home = views1.renderHome({
    isAuthenticated: false,
    userData: null,
    otherAppUrl: 'http://localhost:4000',
    keycloakUrl: 'http://localhost:8080'
  });
  assert.ok(home.includes('Portal de Recursos Humanos'));
  assert.ok(home.includes('¿Qué es esta PoC?'));
  assert.ok(home.includes('No autenticado'));

  const tickets = views2.renderTickets({
    userData: {
      preferred_username: 'empleado1',
      email: 'juan.perez@techcorp.com',
      iss: 'http://localhost:8080/realms/TechCorp',
      azp: 'app-soporte',
      iat: 1_700_000_000,
      exp: 1_700_000_300
    },
    otherAppUrl: 'http://localhost:3000',
    keycloakUrl: 'http://localhost:8080'
  });
  assert.ok(tickets.includes('¡Esto es SSO funcionando!'));
  assert.ok(tickets.includes('TKT-001'));
  assert.ok(tickets.includes('Detrás del telón'));
});

test('la página de indisponibilidad expone reintento automático y no requiere JS inline', () => {
  const html = views1.renderOutage({
    keycloakUrl: 'http://localhost:8080',
    retryUrl: '/dashboard',
    logoutMode: false,
    appLabel: 'Portal RRHH'
  });
  assert.ok(html.includes('data-testid="outage-page"'));
  assert.ok(html.includes('Keycloak no está disponible'));
  assert.ok(html.includes('data-auto-retry="true"'));
  assert.ok(html.includes('data-retry-url="/dashboard"'));
  assert.ok(html.includes('src="/static/app.js"'));
  assert.equal(/onclick=|style="/.test(html), false);
  assert.equal(/<script(?![^>]*src=)/.test(html), false, 'no debe haber scripts inline');
});

test('verifyLogoutToken rechaza tokens malformados o sin firma verificable', async () => {
  const bc = createBackchannelLogout({
    keycloakUrl: 'http://127.0.0.1:9',
    realm: 'TechCorp',
    clientId: 'app-rrhh',
    timeoutMs: 300
  });
  await assert.rejects(() => bc.verifyLogoutToken(''), /ausente/);
  await assert.rejects(() => bc.verifyLogoutToken('no-es-un-jwt'), /malformado/);
  await assert.rejects(() => bc.verifyLogoutToken('a.b.c'), /decodificable/);
  const header = Buffer.from(JSON.stringify({ alg: 'none', kid: 'x' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ iss: 'http://127.0.0.1:9/realms/TechCorp' })).toString('base64url');
  await assert.rejects(() => bc.verifyLogoutToken(`${header}.${payload}.sig`), /Algoritmo no soportado/);
  assert.equal(bc.isSessionRevoked({ sid: 'desconocido' }), false);
});

test('revokedSid solo afecta a la sesión SSO revocada', () => {
  const bc = createBackchannelLogout({
    keycloakUrl: 'http://127.0.0.1:9',
    realm: 'TechCorp',
    clientId: 'app-rrhh',
    timeoutMs: 300
  });
  bc.revokedSids.set('sid-viejo', Date.now() + 60_000);
  assert.equal(bc.isSessionRevoked({ sid: 'sid-viejo', sub: 'u1' }), true);
  assert.equal(bc.isSessionRevoked({ sid: 'sid-nuevo', sub: 'u1' }), false);
  assert.equal(bc.isSessionRevoked({ sub: 'u1' }), false);
  bc.revokedSubs.set('u2', Date.now() + 60_000);
  assert.equal(bc.isSessionRevoked({ sid: 'sid-x', sub: 'u2' }), true);
});
