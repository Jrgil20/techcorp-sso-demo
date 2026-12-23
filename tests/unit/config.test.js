'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const readJson = (relativePath) => JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));

test('LICENSE existe y es MIT', () => {
  const licensePath = path.join(root, 'LICENSE');
  assert.ok(fs.existsSync(licensePath), 'LICENSE debe existir');
  const content = fs.readFileSync(licensePath, 'utf8');
  assert.match(content, /^MIT License/);
  assert.match(content, /Permission is hereby granted, free of charge/);
});

test('metadatos de paquetes declaran licencia MIT y Node >= 20', () => {
  for (const file of ['package.json', 'app1/package.json', 'app2/package.json']) {
    const pkg = readJson(file);
    assert.equal(pkg.license, 'MIT', `${file} debe declarar license MIT`);
    assert.equal(pkg.engines && pkg.engines.node, '>=20', `${file} debe declarar engines.node >=20`);
  }
  const rootPkg = readJson('package.json');
  assert.ok(rootPkg.scripts['test:unit'], 'script test:unit requerido');
  assert.ok(rootPkg.scripts['test:integration'], 'script test:integration requerido');
  assert.ok(rootPkg.scripts['test:e2e'], 'script test:e2e requerido');
  assert.ok(rootPkg.scripts['kc:wait'], 'script kc:wait requerido');
});

test('el workspace pnpm incluye app1 y app2 sin lockfiles duplicados', () => {
  const workspace = fs.readFileSync(path.join(root, 'pnpm-workspace.yaml'), 'utf8');
  assert.match(workspace, /app1/);
  assert.match(workspace, /app2/);
  assert.match(workspace, /chromedriver:\s*false/, 'chromedriver (opcional de keycloak-connect) no debe ejecutar builds');
  assert.equal(fs.existsSync(path.join(root, 'app1/pnpm-lock.yaml')), false);
  assert.equal(fs.existsSync(path.join(root, 'app2/pnpm-lock.yaml')), false);
});

test('docker-compose fija la versión de Keycloak (sin latest) y publica 8080', () => {
  const compose = fs.readFileSync(path.join(root, 'docker-compose.yml'), 'utf8');
  assert.doesNotMatch(compose, /keycloak\/keycloak:latest/);
  assert.match(compose, /image:\s+keycloak\/keycloak:\d+\.\d+\.\d+/);
  assert.match(compose, /8080:8080/);
  assert.match(compose, /host\.docker\.internal:host-gateway/);
  assert.match(compose, /KC_BOOTSTRAP_ADMIN_USERNAME/);
  assert.doesNotMatch(compose, /^\s*version:/m, 'la clave version de compose está obsoleta');
});

test('realm-export.json mantiene la esencia: dos clientes confidenciales, OIDC y un usuario', () => {
  const realm = readJson('realm-export.json');
  assert.equal(realm.realm, 'TechCorp');
  assert.equal(realm.accessTokenLifespan, 300);
  assert.equal(realm.bruteForceProtected, true);
  assert.equal(realm.failureFactor, 30);
  assert.equal(realm.clients.length, 2);

  const byId = Object.fromEntries(realm.clients.map((client) => [client.clientId, client]));
  assert.deepEqual(Object.keys(byId).sort(), ['app-rrhh', 'app-soporte']);
  for (const [clientId, port] of [['app-rrhh', '3000'], ['app-soporte', '4000']]) {
    const client = byId[clientId];
    assert.equal(client.publicClient, false, `${clientId} debe ser confidencial`);
    assert.equal(client.implicitFlowEnabled, false, `${clientId} no debe permitir implicit`);
    assert.equal(client.standardFlowEnabled, true, `${clientId} debe permitir authorization code`);
    assert.ok(client.secret, `${clientId} debe tener secret de desarrollo`);
    assert.ok(client.redirectUris.includes(`http://localhost:${port}/*`));
    assert.match(client.attributes['backchannel.logout.url'], new RegExp(`:${port}/backchannel-logout$`));
    assert.equal(client.attributes['backchannel.logout.session.required'], 'true');
  }
  assert.equal(realm.users.length, 1);
  assert.equal(realm.users[0].username, 'empleado1');
  assert.equal(realm.users[0].enabled, true);
});

test('README referencia las capturas reales y todas existen', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.doesNotMatch(readme, /\[screenshot:/, 'no deben quedar placeholders de capturas');
  const screenshots = [
    'rrhh-unauthenticated.png',
    'rrhh-dashboard.png',
    'soporte-sso-banner.png',
    'soporte-tickets.png',
    'keycloak-login.png',
    'keycloak-admin.png',
    'idp-unavailable.png'
  ];
  for (const name of screenshots) {
    const relativePath = `docs/screenshots/${name}`;
    assert.ok(readme.includes(relativePath), `README debe enlazar ${relativePath}`);
    const absolutePath = path.join(root, relativePath);
    assert.ok(fs.existsSync(absolutePath), `falta ${relativePath}`);
    const content = fs.readFileSync(absolutePath);
    assert.ok(content.length > 5000, `${relativePath} parece vacío`);
    assert.deepEqual(Array.from(content.subarray(0, 8)), [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${relativePath} debe ser PNG`);
  }
});

test('CI existe y ejecuta check, unit, integration, E2E y sube artifacts', () => {
  const workflowPath = path.join(root, '.github/workflows/ci.yml');
  assert.ok(fs.existsSync(workflowPath), 'falta workflow de CI');
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  for (const token of [
    'pull_request',
    'pnpm check',
    'pnpm test:unit',
    'pnpm test:integration',
    'pnpm test:e2e',
    'playwright install --with-deps chromium',
    'docker compose up -d keycloak',
    'pnpm kc:wait',
    'actions/upload-artifact'
  ]) {
    assert.ok(workflow.includes(token), `el workflow debe incluir: ${token}`);
  }
});

test('realm-export no filtra secretos de producción reales fuera del entorno dev', () => {
  const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  assert.match(gitignore, /\.env/);
  assert.match(gitignore, /test-results/);
  assert.match(gitignore, /playwright-report/);
  const envExample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  assert.match(envExample, /KEYCLOAK_CLIENT_SECRET/);
  assert.match(envExample, /COOKIE_SECURE/);
});
