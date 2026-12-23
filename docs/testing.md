# Testing y CI

Estrategia de validación automatizada de TechCorp SSO Demo. El objetivo es demostrar empíricamente que el flujo SSO funciona, que el Single Logout propaga entre apps y que una caída de Keycloak no rompe las aplicaciones.

## Capas de prueba

| Capa | Herramienta | Archivo(s) | requiere Docker |
|---|---|---|---|
| Estática | `scripts/check-static.js` | Todos los JS/JSON del repo | No |
| Unit | `node:test` | `tests/unit/config.test.js`, `tests/unit/views.test.js` | No |
| Integración de caídas | `node:test` | `tests/integration/resilience.test.js` | No |
| E2E navegador real | Playwright + Chromium | `tests/e2e/01-sso.spec.js` | Sí (Keycloak) |
| E2E resiliencia | Playwright + Docker CLI | `tests/e2e/02-resilience.spec.js` | Sí (detiene/reinicia Keycloak) |
| Capturas | Playwright | `tests/e2e/03-screenshots.spec.js` | Sí (Keycloak) |

## Comandos

```bash
pnpm check              # sintaxis JS + JSON válidos
pnpm test:unit          # configuración, realm, vistas, XSS, backchannel
pnpm test:integration   # apps con KEYCLOAK_URL muerto: health, ready, 503, logout
pnpm test:e2e           # navegador real contra Keycloak (requiere kc:up + kc:wait)
pnpm test               # unit + integration + e2e
```

Para ejecutar E2E localmente por primera vez:

```bash
pnpm exec playwright install chromium
pnpm kc:up
pnpm kc:wait
pnpm test:e2e
```

Playwright levanta `app1` y `app2` automáticamente si no están corriendo (salvo `CI=true` o `E2E_EXTERNAL_SERVERS=1`).

## Qué cubre cada suite

### Estática (`pnpm check`)

- `node --check` sobre servidores, vistas, backchannel, JS de navegador, scripts y tests.
- Parseo de `package.json`, `app1/package.json`, `app2/package.json` y `realm-export.json`.

### Unit (`tests/unit/`)

- `LICENSE` MIT y metadatos de licencia/engines en los tres `package.json`.
- Workspace pnpm correcto, sin lockfiles duplicados, `chromedriver` sin ejecutar builds.
- `docker-compose.yml` con imagen fijada `keycloak/keycloak:26.8.4`, sin `latest`, sin clave `version` obsoleta y con `host-gateway`.
- Invariantes del realm: dos clientes confidenciales, Authorization Code habilitado, implicit deshabilitado, redirect URIs, back-channel logout configurado y usuario `empleado1`.
- Referencias del README a capturas reales existentes y con cabecera PNG válida.
- Workflow de CI contiene `check`, `test:unit`, `test:integration`, `test:e2e`, instalación de Chromium, arranque de Keycloak y subida de artifacts.
- `escapeHtml` y render de vistas con payloads XSS en `preferred_username`, `name` y `email`.
- `verifyLogoutToken` rechaza tokens ausentes, malformados, algoritmos no soportados y firmas no verificables.
- La revocación por `sid` solo afecta a la sesión SSO revocada y no bloquea logins nuevos del mismo usuario.

### Integración de caídas (`tests/integration/resilience.test.js`)

Arranca cada app en un puerto propio con `KEYCLOAK_URL=http://127.0.0.1:9` (puerto muerto) y comprueba:

- `/healthz` → `200` con `status: ok` y headers de seguridad (CSP, `nosniff`, sin `x-powered-by`).
- `/readyz` → `503` con `{ status: "degraded", idp: "down" }`.
- Ruta protegida (`/dashboard` o `/tickets`) → `503` HTML con `Retry-After: 5`, `data-testid="outage-page"` y reintento automático.
- Home pública y `/static/*` siguen sirviéndose.
- `/logout` → `503` con página de cierre global pendiente y enlace al `end_session_endpoint`.
- Ruta inexistente → `404` controlado.
- El proceso hijo sigue vivo al finalizar todas las peticiones.

### E2E SSO (`tests/e2e/01-sso.spec.js`)

1. **Flujo completo**: home anónimo → redirect OIDC con `client_id=app-rrhh`, `response_type=code`, `state` y `redirect_uri` correctos → login `empleado1` → dashboard con `azp=app-rrhh`, `iss` del realm, URL limpia, countdown vivo → clic a Soporte IT → acceso directo sin login con `azp=app-soporte` → filtros de tickets → ambas sesiones locales coexisten.
2. **Aislamiento entre navegadores**: un contexto limpio que visita `/tickets` es redirigido al login de Keycloak con `client_id=app-soporte`; el primer contexto sigue autenticado.
3. **Single Logout simétrico**: logout desde RRHH redirige al login al visitar Soporte; logout desde Soporte redirige al login al visitar RRHH. El back-channel logout de Keycloak revoca el `sid` en la app hermana.

### E2E resiliencia (`tests/e2e/02-resilience.spec.js`)

Detiene el contenedor `keycloak-sso` (o `E2E_KEYCLOAK_CONTAINER`) con `docker stop` y lo vuelve a arrancar en un bloque `finally`:

1. **Caída y recuperación**:
   - Sesiones existentes siguen accediendo a `/dashboard` y `/tickets` con token vigente.
   - `/healthz` 200 y `/readyz` 503 en ambas apps.
   - Contexto nuevo recibe `503` HTML amigable en ambas apps.
   - Tras reiniciar Keycloak, el polling de la página de degradación continúa solo hasta Keycloak, permite login y luego RRHH entra directo por SSO.
2. **Logout durante la caída**:
   - `/logout` responde `503` con la página de cierre global pendiente y la sesión local ya destruida.
   - El enlace de reintento apunta al `end_session_endpoint` con `client_id` y `post_logout_redirect_uri`.
   - Al volver Keycloak, la página reintenta sola, completa el logout, vuelve al home anónimo y el back-channel logout revoca la sesión local de Soporte IT.

### Capturas (`tests/e2e/03-screenshots.spec.js`)

Se ejecuta solo si `E2E_SCREENSHOT_DIR` está definido. Genera:

- `rrhh-unauthenticated.png`
- `keycloak-login.png`
- `rrhh-dashboard.png`
- `soporte-tickets.png`
- `soporte-sso-banner.png`
- `keycloak-admin.png`

La captura `idp-unavailable.png` se genera desde el test de resiliencia cuando `E2E_SCREENSHOT_DIR` está activo. En CI las capturas se publican como artifact `e2e-artifacts`.

## Variables de entorno para E2E

| Variable | Default | Uso |
|---|---|---|
| `E2E_APP1_URL` | `http://localhost:3000` | URL de RRHH para Playwright |
| `E2E_APP2_URL` | `http://localhost:4000` | URL de Soporte IT |
| `E2E_KEYCLOAK_URL` | `http://localhost:8080` | URL base de Keycloak |
| `E2E_KEYCLOAK_REALM` | `TechCorp` | Realm a esperar |
| `E2E_KEYCLOAK_CONTAINER` | `keycloak-sso` | Contenedor que el test de caídas detiene/reinicia |
| `E2E_EXTERNAL_SERVERS` | unset | `1` evita que Playwright gestione los servidores |
| `E2E_SCREENSHOT_DIR` | unset | Directorio donde guardar capturas |

## CI (`.github/workflows/ci.yml`)

Se ejecuta en `push` a `main`, `pull_request` y `workflow_dispatch`, con permisos de solo lectura y cancelación de runs previos por ref.

| Job | Pasos |
|---|---|
| `static` | checkout → pnpm 11.8.0 → Node 24 con caché pnpm → `pnpm install --frozen-lockfile` → `pnpm check` → `pnpm test:unit` → `pnpm test:integration` |
| `e2e` | checkout → pnpm → Node 24 → `pnpm install --frozen-lockfile` → `playwright install --with-deps chromium` → `docker compose up -d keycloak` + `pnpm kc:wait` → `pnpm test:e2e` con `E2E_SCREENSHOT_DIR=artifacts/screenshots` → guarda log de Keycloak → sube `artifacts/`, `playwright-report/`, `test-results/` → `docker compose down -v` |

Notas de red en CI: Keycloak corre en Docker con `extra_hosts: host.docker.internal:host-gateway` para que el back-channel logout alcance a las apps en el host. Si el runner bloqueara esa ruta, el test de Single Logout fallaría al no revocarse el `sid` en la app hermana.
