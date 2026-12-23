'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');

const APPS = [
  { name: 'app-rrhh', file: 'app1/server.js', port: 4311, protectedPath: '/dashboard', title: 'Portal de Recursos Humanos' },
  { name: 'app-soporte', file: 'app2/server.js', port: 4312, protectedPath: '/tickets', title: 'Portal de Soporte IT' }
];

async function waitForServer(url, timeoutMs = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
      if (response.status === 200) return;
    } catch {
      // todavía arrancando
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`El servidor no respondió en ${url}`);
}

for (const app of APPS) {
  test(`${app.name} sigue en línea con Keycloak caído y degrada con 503 controlado`, async (t) => {
    const baseUrl = `http://127.0.0.1:${app.port}`;
    const child = spawn(process.execPath, [app.file], {
      cwd: root,
      env: {
        ...process.env,
        PORT: String(app.port),
        KEYCLOAK_URL: 'http://127.0.0.1:9',
        OTHER_APP_URL: 'http://127.0.0.1:9',
        IDP_PROBE_TIMEOUT_MS: '500',
        IDP_PROBE_CACHE_MS: '50'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    t.after(async () => {
      if (child.exitCode === null) {
        child.kill('SIGTERM');
        await new Promise((resolve) => child.once('exit', resolve));
      }
    });

    await waitForServer(`${baseUrl}/healthz`);

    // Liveness: siempre 200 aunque el IdP esté caído.
    const health = await fetch(`${baseUrl}/healthz`);
    assert.equal(health.status, 200);
    const healthBody = await health.json();
    assert.equal(healthBody.status, 'ok');
    assert.equal(healthBody.app, app.name);
    assert.equal(health.headers.get('x-powered-by'), null);
    assert.match(health.headers.get('content-security-policy') || '', /default-src 'self'/);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');

    // Readiness: refleja la dependencia del IdP sin tumbar el proceso.
    const ready = await fetch(`${baseUrl}/readyz`);
    assert.equal(ready.status, 503);
    const readyBody = await ready.json();
    assert.deepEqual({ status: readyBody.status, idp: readyBody.idp }, { status: 'degraded', idp: 'down' });

    // Ruta protegida: 503 HTML amigable, nunca un 500 ni un crash.
    const protectedResponse = await fetch(`${baseUrl}${app.protectedPath}`, { redirect: 'manual' });
    assert.equal(protectedResponse.status, 503);
    assert.equal(protectedResponse.headers.get('retry-after'), '5');
    assert.match(protectedResponse.headers.get('content-type') || '', /text\/html/);
    const protectedHtml = await protectedResponse.text();
    assert.ok(protectedHtml.includes('data-testid="outage-page"'));
    assert.ok(protectedHtml.includes('Keycloak no está disponible'));
    assert.ok(protectedHtml.includes(`data-retry-url="${app.protectedPath}"`));
    assert.ok(protectedHtml.includes('/healthz'));

    // Home pública y assets estáticos siguen sirviéndose.
    const home = await fetch(`${baseUrl}/`);
    assert.equal(home.status, 200);
    const homeHtml = await home.text();
    assert.ok(homeHtml.includes(app.title));
    assert.ok(homeHtml.includes('No autenticado'));

    const css = await fetch(`${baseUrl}/static/styles.css`);
    assert.equal(css.status, 200);
    assert.match(css.headers.get('content-type') || '', /text\/css/);
    assert.ok((await css.text()).includes('.nav-progress'));

    const js = await fetch(`${baseUrl}/static/app.js`);
    assert.equal(js.status, 200);
    assert.match(js.headers.get('content-type') || '', /javascript/);

    // Logout con IdP caído: destruye sesión local, devuelve 503 y ofrece reintento al end_session_endpoint.
    const logout = await fetch(`${baseUrl}/logout`, { redirect: 'manual' });
    assert.equal(logout.status, 503);
    const logoutHtml = await logout.text();
    assert.ok(logoutHtml.includes('No se pudo completar el cierre de sesión global'));
    assert.ok(logoutHtml.includes('protocol/openid-connect/logout'));
    assert.ok(logoutHtml.includes('data-testid="outage-retry"'));

    // 404 controlado.
    const notFound = await fetch(`${baseUrl}/ruta-inexistente`);
    assert.equal(notFound.status, 404);
    assert.ok((await notFound.text()).includes('data-testid="not-found-page"'));

    // El proceso sigue vivo después de todas las peticiones degradadas.
    assert.equal(child.exitCode, null, `el proceso no debe terminar. stderr: ${stderr}`);
  });
}
