#!/usr/bin/env node
'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

const jsFiles = [
  'app1/server.js',
  'app1/views.js',
  'app1/backchannel.js',
  'app1/public/app.js',
  'app2/server.js',
  'app2/views.js',
  'app2/backchannel.js',
  'app2/public/app.js',
  'scripts/wait-for-keycloak.js',
  'scripts/check-static.js',
  'playwright.config.js',
  'tests/e2e/helpers.js',
  'tests/unit/config.test.js',
  'tests/unit/views.test.js',
  'tests/integration/resilience.test.js',
  'tests/e2e/01-sso.spec.js',
  'tests/e2e/02-resilience.spec.js',
  'tests/e2e/03-screenshots.spec.js'
];

const jsonFiles = [
  'package.json',
  'app1/package.json',
  'app2/package.json',
  'realm-export.json'
];

let failures = 0;

for (const relativePath of jsFiles) {
  const absolutePath = path.join(root, relativePath);
  if (!fs.existsSync(absolutePath)) {
    console.error(`Falta archivo JS: ${relativePath}`);
    failures += 1;
    continue;
  }
  const result = spawnSync(process.execPath, ['--check', absolutePath], { encoding: 'utf8' });
  if (result.status !== 0) {
    console.error(`Sintaxis inválida en ${relativePath}:\n${result.stderr}`);
    failures += 1;
  }
}

for (const relativePath of jsonFiles) {
  const absolutePath = path.join(root, relativePath);
  try {
    JSON.parse(fs.readFileSync(absolutePath, 'utf8'));
  } catch (error) {
    console.error(`JSON inválido en ${relativePath}: ${error.message}`);
    failures += 1;
  }
}

if (failures > 0) {
  console.error(`\nValidación estática falló (${failures} problema(s)).`);
  process.exit(1);
}

console.log(`Validación estática OK: ${jsFiles.length} archivos JS y ${jsonFiles.length} JSON.`);
