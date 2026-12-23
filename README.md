# TechCorp SSO Demo · Keycloak + Express

[![CI](https://github.com/Jrgil20/techcorp-sso-demo/actions/workflows/ci.yml/badge.svg)](https://github.com/Jrgil20/techcorp-sso-demo/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-6d5cff.svg)](LICENSE)
[![Keycloak](https://img.shields.io/badge/Keycloak-26.8.4-008aaa.svg)](docker-compose.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A520-339933.svg)](package.json)

> **Prueba de concepto de Single Sign-On** entre dos aplicaciones web independientes, con Keycloak como Identity Provider centralizado y el protocolo OIDC Authorization Code Flow como columna vertebral de la autenticación.

---

## ¿Qué se quiso lograr?

En entornos empresariales reales, los empleados acceden diariamente a múltiples sistemas internos: portales de RRHH, plataformas de soporte, herramientas de gestión, intranets. Sin SSO, cada sistema exige sus propias credenciales, lo que genera fatiga de contraseñas, riesgos de seguridad por passwords débiles reutilizados y una experiencia de usuario fragmentada.

Este proyecto nació con un objetivo concreto: **demostrar, de forma técnica y observable, cómo un Identity Provider centralizado elimina ese problema**. El usuario inicia sesión una sola vez y navega entre sistemas como si fueran uno solo — sin que las aplicaciones compartan base de datos, sesiones ni ningún estado interno entre ellas.

### Objetivos específicos

- ✅ Implementar el flujo **OIDC Authorization Code Flow** completo y verificable paso a paso.
- ✅ Demostrar que el SSO opera por **cookie de sesión del IdP**, no por sesión compartida entre apps.
- ✅ Validar el **Single Logout** real: cerrar sesión en una app invalida la sesión local de la otra mediante **OIDC Back-Channel Logout**.
- ✅ Hacer visible la mecánica del **JWT**: qué claims viajan, quién los emite, cuándo expiran (con cuenta regresiva en vivo).
- ✅ Proveer un entorno **100% reproducible** en minutos, sin configuración manual.
- ✅ Degradar de forma **controlada y recuperable** si Keycloak cae (health checks, página 503, reintento automático y sesiones activas que siguen operando hasta expirar).
- ✅ Mantener la **esencia académica**: HTML renderizado en servidor, sin build step, sin frameworks de UI, con la mecánica OIDC visible en cada pantalla.

---

## Stack tecnológico

| Componente | Tecnología | Puerto | Rol |
|---|---|---|---|
| **Identity Provider** | Keycloak `26.8.4` (Docker oficial, versión fijada) | `8080` | Emite tokens OIDC · gestiona sesión SSO · notifica logout back-channel |
| **Portal RRHH** | Node.js ≥ 20 + Express `4.22.2` + `keycloak-connect` `26.1.1` | `3000` | Cliente confidencial `app-rrhh` |
| **Soporte IT** | Node.js ≥ 20 + Express `4.22.2` + `keycloak-connect` `26.1.1` | `4000` | Cliente confidencial `app-soporte` |
| **Orquestación** | Docker Compose + pnpm `11.8.0` workspaces | — | Entorno reproducible |
| **Calidad** | Node `node:test` + Playwright + GitHub Actions | — | Unit, integración de caídas, E2E OIDC y capturas |
| **Licencia** | MIT (`LICENSE`) | — | Uso académico y educativo |

> `keycloak-connect` está marcado como deprecated por su mantenedor, pero se conserva a propósito por su valor pedagógico y su integración directa con Express. La ruta de migración a `openid-client` está documentada en [`docs/extending.md`](docs/extending.md) y en [`docs/production-notes.md`](docs/production-notes.md).

---

## Arquitectura del sistema

```
                     ┌──────────────────────────────┐
                     │   Keycloak  (puerto 8080)    │
                     │   Realm: TechCorp            │
                     │                              │
                     │   Clientes registrados:      │
                     │   • app-rrhh                 │
                     │   • app-soporte              │
                     │                              │
                     │   Usuarios:                  │
                     │   • empleado1                │
                     └────────┬─────────────────────┘
                              │  Identity Provider
              ┌───────────────┴──────────────────────┐
              │  OIDC redirect                       │  OIDC redirect
              │                                      │  + back-channel logout
   ┌──────────▼──────────┐              ┌────────────▼─────────┐
   │  App 1 · RRHH       │              │  App 2 · Soporte IT  │
   │  http://:3000       │              │  http://:4000        │
   │                     │              │                      │
   │  GET /          🌐  │              │  GET /           🌐  │
   │  GET /dashboard 🔒  │              │  GET /tickets    🔒  │
   │  GET /logout        │              │  GET /logout         │
   │  GET /healthz       │              │  GET /healthz        │
   │  GET /readyz        │              │  GET /readyz         │
   │  POST /backchannel-logout           │  POST /backchannel-logout
   └─────────────────────┘              └──────────────────────┘
        ↑ aisladas ↑                         ↑ aisladas ↑
   Sin sesión compartida             Sin sesión compartida
   Sin BD compartida                 Sin BD compartida
   Cookies locales distintas          Cookies locales distintas
```

Las apps **no se conocen entre sí**. El único vínculo es Keycloak. Cada una mantiene su propio `MemoryStore` de Express y su propia cookie de sesión (`techcorp.rrhh.sid` y `techcorp.soporte.sid`), lo que evita que las cookies de `localhost` se pisen entre puertos y permite que ambas sesiones locales coexistan.

---

## Cómo funciona: el flujo OIDC paso a paso

### Primera autenticación (login)

Cuando el usuario accede a `/dashboard` sin sesión:

```
Navegador          App 1 (RRHH)           Keycloak
    │                    │                    │
    │── GET /dashboard ──▶                    │
    │                    │── 302 redirect ───▶│
    │◀──────────────────────────────────────  │
    │────── GET /auth?client_id=app-rrhh ────▶│
    │                    │                    │
    │◀─────── Formulario de login ────────────│
    │── POST credenciales ───────────────────▶│
    │                    │                    │── valida / crea sesión SSO
    │◀───── 302 redirect con ?code=XYZ ───────│
    │── GET /callback?code=XYZ ──────────────▶│
    │                    │◀── POST code+secret│
    │                    │────────────────────▶ (intercambio back-channel)
    │                    │◀── access_token JWT│
    │◀──── 200 /dashboard│                    │
```

El intercambio `code → token` ocurre **servidor a servidor** (back-channel). El navegador nunca ve el token directamente; la UI solo muestra los claims seleccionados del JWT (`iss`, `azp`, `iat`, `exp`, etc.).

### Segunda aplicación (SSO en acción)

Cuando el mismo navegador accede a `localhost:4000/tickets`:

```
Navegador          App 2 (Soporte)         Keycloak
    │                    │                    │
    │── GET /tickets ────▶                    │
    │                    │── 302 redirect ───▶│
    │◀──────────────────────────────────────  │
    │── GET /auth?client_id=app-soporte ─────▶│
    │                    │                    │── ve cookie KEYCLOAK_SESSION ✓
    │                    │                    │── NO muestra formulario
    │◀──── 302 redirect con ?code=ABC ────────│
    │── GET /callback?code=ABC ──────────────▶│
    │                    │◀── POST code+secret│
    │                    │────────────────────▶
    │                    │◀── access_token JWT│  (azp: app-soporte, distinto al anterior)
    │◀──── 200 /tickets ─│                    │
```

**El usuario percibe acceso inmediato.** Técnicamente se emitió un token nuevo y separado para la segunda app.

### Single Logout real (front-channel + back-channel)

El logout ya no es solo un redirect: al pulsar "Cerrar sesión global" en cualquiera de las apps:

1. La app destruye su sesión local (`req.session.destroy`), limpia su cookie y construye el `end_session_endpoint` de Keycloak con `client_id`, `post_logout_redirect_uri` e `id_token_hint`.
2. Keycloak invalida la sesión SSO y envía un **logout token firmado (JWT)** a cada cliente registrado en `backchannel.logout.url` (`/backchannel-logout` en cada app).
3. Cada app valida la firma contra el JWKS del realm (`iss`, `aud`, `exp`, `iat`, `events`, ausencia de `nonce`) y revoca el `sid` correspondiente.
4. En la próxima petición, el middleware de la app detecta el `sid` revocado, destruye su sesión local y exige un nuevo login.

Así, cerrar sesión en RRHH invalida también la sesión local de Soporte IT (y viceversa), sin compartir estado entre apps.

---

## Las interfaces

La UI fue renovada para sentirse viva y fluida **sin cambiar la esencia**: sigue siendo HTML generado en el servidor, con CSS y JS propios por app (`/static/styles.css` y `/static/app.js`), sin build step y sin dependencias externas de frontend.

Mejoras visuales y de interacción:

- Fondo ambiente animado con orbes y tarjetas glass; dos identidades cromáticas claras (índigo/violeta para RRHH, rosa/ámbar para Soporte IT).
- Animaciones de entrada escalonadas, barra de progreso superior al navegar, botones con brillo y micro-interacciones.
- **Cuenta regresiva en vivo** del `access token` con barra de progreso (`exp - ahora`).
- Claims presentados como tarjetas con nombre técnico (`preferred_username`, `azp`, `iss`, `iat`, `exp`) y botón **Copiar** con toast de confirmación.
- **Filtro interactivo** de tickets por estado (Todos / Abierto / En progreso / Resuelto).
- Página de degradación controlada cuando Keycloak no responde, con reintento automático vía `/readyz`.
- Accesibilidad: foco visible, etiquetas ARIA, `prefers-reduced-motion` respetado y contraste cuidado.
- Endurecimiento: escape de todos los valores dinámicos (anti-XSS), CSP estricta sin estilos/scripts inline, headers `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`.

### Portal de RRHH · `localhost:3000`

La app 1 sirve como punto de entrada al flujo SSO. Tiene dos estados visuales claramente diferenciados:

**Estado no autenticado** — banner de advertencia ámbar con botón de login que redirige a Keycloak.

![Portal RRHH en estado no autenticado](docs/screenshots/rrhh-unauthenticated.png)

**Estado autenticado** — banner verde animado, información completa de la sesión JWT, funcionalidades ilustrativas, guía "Demuestra el SSO ahora" y acceso directo al portal hermano.

![Dashboard RRHH con sesión activa y claims del token](docs/screenshots/rrhh-dashboard.png)

La sección "Información de tu Sesión" muestra los claims más relevantes del JWT en tiempo real:

| Campo visible | Claim JWT | Qué demuestra |
|---|---|---|
| Usuario | `preferred_username` | Identidad del usuario |
| Nombre completo | `name` | Perfil del usuario en el realm |
| Email | `email` | Atributo del usuario en el realm |
| Realm | `iss` (parseado) | El token lo emite TechCorp |
| Cliente | `azp` | Token específico para `app-rrhh` |
| Token emitido | `iat` | Timestamp de emisión |
| Token expira | `exp` | Ventana de validez (5 min) + cuenta regresiva |

### Portal de Soporte IT · `localhost:4000`

La app 2 es visualmente distinta (paleta rosa/ámbar) para hacer evidente que se trata de **otra aplicación independiente**. Su elemento distintivo es el banner animado con efecto pulse que aparece cuando Keycloak reconoce la sesión SSO sin solicitar credenciales.

**Estado SSO reconocido** — banner animado "¡SSO en acción!" con el nombre del usuario reconocido automáticamente.

![Portal Soporte IT con banner SSO activo](docs/screenshots/soporte-sso-banner.png)

**Vista de tickets** — zona protegida con listado de tickets filtrable, claims de sesión y la sección "Detrás del telón" que enumera los pasos OIDC que ocurrieron.

![Vista /tickets con información de sesión y listado](docs/screenshots/soporte-tickets.png)

La sección "¿Qué acaba de pasar?" de la app 2 desglosa el flujo OIDC que el usuario no vio:

1. Ingresaste a `/tickets` en el puerto **4000**
2. `keycloak-connect` detectó que no había sesión local
3. Redirigió a Keycloak (`localhost:8080`)
4. Keycloak vio que **ya tenías una sesión activa** (cookie del SSO)
5. Emitió un nuevo token para `app-soporte` **sin pedir credenciales**
6. Volviste a esta app, autenticado ✨

### Pantalla de login de Keycloak · `localhost:8080`

El formulario de login es el de Keycloak por defecto (tema estándar). Solo aparece en el primer acceso; en accesos subsecuentes desde el mismo navegador, Keycloak lo omite automáticamente.

![Pantalla de login de Keycloak con URL del realm visible](docs/screenshots/keycloak-login.png)

### Panel de administración de Keycloak · `localhost:8080/admin`

Permite explorar el realm `TechCorp`, los clientes registrados (`app-rrhh`, `app-soporte`), los usuarios y las sesiones activas.

![Admin de Keycloak con realm TechCorp y sus clientes](docs/screenshots/keycloak-admin.png)

### Tolerancia a caídas de Keycloak

Si Keycloak deja de responder:

- `/healthz` sigue devolviendo `200` (liveness: el proceso está vivo).
- `/readyz` devuelve `503` con `{ "status": "degraded", "idp": "down" }`.
- Las rutas protegidas nuevas muestran una página HTML `503` con `Retry-After: 5` en lugar de redirigir a un puerto muerto o romper el proceso.
- Las sesiones ya autenticadas con token vigente **siguen funcionando** (su validación es local contra JWKS cacheado).
- La página de degradación hace polling a `/readyz` y continúa automáticamente el flujo cuando Keycloak vuelve.
- Si el logout ocurre durante la caída, la sesión local se destruye inmediatamente; el cierre global en Keycloak se reintenta automáticamente al recuperarse el IdP.

![Página de degradación controlada cuando Keycloak no responde](docs/screenshots/idp-unavailable.png)

---

## Escenarios de validación

### Escenario 1 · Propagación de sesión SSO

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Abrir `localhost:3000` en ventana limpia | Estado "No autenticado" |
| 2 | Clic en "Iniciar sesión con SSO" | Redirect a Keycloak `localhost:8080` con `client_id=app-rrhh`, `response_type=code`, `state` |
| 3 | Ingresar `empleado1` / `1234` | Dashboard RRHH con sesión activa y URL limpia `/dashboard` |
| 4 | Verificar `azp` en la UI | Valor: `app-rrhh` |
| 5 | Abrir `localhost:4000/tickets` | **Acceso directo sin login** |
| 6 | Verificar `azp` en Soporte IT | Valor: `app-soporte` (distinto) |
| 7 | Volver a `localhost:3000/dashboard` | La sesión local de RRHH sigue activa (cookies con nombres distintos) |

### Escenario 2 · Aislamiento por contexto de navegador

Desde un navegador B (o ventana incógnito), el acceso a cualquier app protegida solicita login nuevamente. Esto prueba que el SSO es la cookie del IdP, no un mecanismo de sesión global de máquina.

### Escenario 3 · Single Logout

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Tener sesión activa en `:3000` y `:4000` simultáneamente | Ambas apps muestran al usuario autenticado |
| 2 | Hacer clic en "Cerrar sesión global" en cualquiera de las dos apps | Se destruye la sesión local, se llama a `end_session_endpoint` con `id_token_hint` y se vuelve al home anónimo |
| 3 | Keycloak envía logout tokens back-channel a ambos clientes | Cada app revoca el `sid` recibido |
| 4 | Recargar `:4000/tickets` (o `:3000/dashboard`) | La sesión local fue invalidada: redirige al login de Keycloak |

### Escenario 4 · Inspección del JWT

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Estando autenticado en `/dashboard` o `/tickets`, revisar las tarjetas de claims | Se muestran `preferred_username`, `name`, `email`, `iss`, `azp`, `iat`, `exp` |
| 2 | Pulsar "Copiar" en un claim | Toast de confirmación y valor en el portapapeles |
| 3 | Observar la cuenta regresiva del token | Desciende segundo a segundo con barra de progreso |
| 4 | Abrir devtools → Network → filtrar por `localhost:8080` | Se ven las llamadas OIDC reales (authorize, token, certs, logout) |
| 5 | Decodificar manualmente el token en `https://jwt.io` (opcional) | Claims: `sub`, `sid`, `realm_access`, `azp`, `preferred_username`, `email`, `iss`, `iat`, `exp` |

> El token completo no se expone en la UI por seguridad; solo se muestran claims seleccionados.

### Escenario 5 · Expiración y refresco del token

`accessTokenLifespan` está en `300` segundos. `keycloak-connect` refresca el token automáticamente usando el refresh token; si el IdP no está disponible en ese momento, la app muestra la página de degradación controlada en lugar de un error 500 y reintenta al recuperarse.

### Escenario 6 · Caída y recuperación de Keycloak

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Iniciar sesión en ambas apps y detener Keycloak (`docker stop keycloak-sso`) | `/healthz` sigue 200; `/readyz` pasa a 503 |
| 2 | Recargar `/dashboard` y `/tickets` en la sesión existente | Ambas siguen autenticadas mientras el token esté vigente |
| 3 | Abrir una ventana nueva y entrar a `/dashboard` | HTTP 503 con página "Keycloak no está disponible"; sin crash |
| 4 | Pulsar logout durante la caída | La sesión local se destruye; se muestra reintento automático del cierre global |
| 5 | Reiniciar Keycloak (`docker start keycloak-sso`) | `/readyz` vuelve a 200; la página de degradación retoma el flujo sola; el logout pendiente se completa y hace back-channel logout a la app hermana |
| 6 | Iniciar sesión de nuevo | El flujo OIDC funciona normalmente sin reiniciar las apps |

---

## Configuración del realm `TechCorp`

El realm se importa automáticamente desde `realm-export.json` al levantar Keycloak. Parámetros de seguridad relevantes:

| Parámetro | Valor | Impacto |
|---|---|---|
| `accessTokenLifespan` | 300 s | Token válido 5 minutos |
| `ssoSessionIdleTimeout` | 1800 s | Sesión SSO expira por inactividad (30 min) |
| `ssoSessionMaxLifespan` | 36000 s | Límite absoluto de la sesión SSO (10 h) |
| `bruteForceProtected` | `true` | Bloqueo tras intentos fallidos |
| `failureFactor` | 30 | Umbral de bloqueo |
| `implicitFlowEnabled` | `false` | Flujo implícito deshabilitado (inseguro) |
| `publicClient` | `false` | Clientes confidenciales con `client_secret` |
| `backchannel.logout.url` | `http://host.docker.internal:<puerto>/backchannel-logout` | Notificación OIDC de logout desde Keycloak (Docker → host) |
| `backchannel.logout.session.required` | `true` | Keycloak exige sesión para notificar logout |

> La URL de back-channel usa `host.docker.internal` porque Keycloak corre en Docker y las apps en el host. En Docker Desktop funciona directo; en Linux se resuelve con `extra_hosts: host.docker.internal:host-gateway` (ya incluido en `docker-compose.yml`). Si despliegas las apps en otra topología, ajusta esas URLs en el realm.

### Variables de entorno

Las apps leen configuración de `process.env` (ver `.env.example`). Los valores por defecto permiten el arranque local sin configurar nada; en un entorno real deben sobrescribirse secretos y URLs.

| Variable | Default | Uso |
|---|---|---|
| `PORT` | `3000` / `4000` | Puerto de la app |
| `KEYCLOAK_URL` | `http://localhost:8080` | Base URL del IdP |
| `KEYCLOAK_REALM` | `TechCorp` | Realm OIDC |
| `KEYCLOAK_CLIENT_ID` | `app-rrhh` / `app-soporte` | Cliente confidencial |
| `KEYCLOAK_CLIENT_SECRET` | secreto de demo | Secreto del cliente |
| `SESSION_SECRET` | secreto de demo | Firma de cookie de sesión |
| `COOKIE_SECURE` | `false` | `true` detrás de HTTPS |
| `OTHER_APP_URL` | URL de la app hermana | Enlaces cruzados |
| `IDP_PROBE_TIMEOUT_MS` | `1500` | Timeout de sonda a Keycloak |
| `IDP_PROBE_CACHE_MS` | `1000` | Caché de la sonda de disponibilidad |

---

## Requisitos del entorno

- **Node.js** 20 o superior (probado en Node 24)
- **pnpm** 11.8.0 (fijado en `packageManager`; Corepack lo instala automáticamente)
- **Docker** y **Docker Compose v2** (`docker compose`)

---

## Instalación y arranque

```bash
# 1. Instalar todas las dependencias (raíz + app1 + app2)
pnpm install

# 2. Levantar Keycloak con el realm TechCorp pre-importado
pnpm kc:up

# 3. Esperar a que Keycloak esté listo (30-60 s en primera ejecución)
pnpm kc:wait
# Alternativa para ver logs en vivo:
pnpm kc:logs

# 4. Arrancar ambas apps en paralelo
pnpm dev
```

Acceder a `http://localhost:3000` para iniciar el flujo.

También existe el atajo:

```bash
pnpm demo   # kc:up + espera readiness + apps en paralelo
```

---

## Credenciales

| Sistema | URL | Usuario | Contraseña |
|---|---|---|---|
| Portal RRHH | `localhost:3000` | `empleado1` | `1234` |
| Soporte IT | `localhost:4000` | `empleado1` | `1234` |
| Keycloak Admin | `localhost:8080/admin` | `admin` | `admin123` |

---

## Scripts disponibles

```bash
pnpm install            # Instala todas las dependencias (workspaces)
pnpm dev                # Levanta App RRHH + Soporte IT en paralelo
pnpm app1               # Solo Portal RRHH (:3000)
pnpm app2               # Solo Soporte IT (:4000)
pnpm demo               # kc:up + espera readiness + dev
pnpm kc:up              # Levanta Keycloak
pnpm kc:down            # Detiene Keycloak
pnpm kc:wait            # Espera a que el discovery OIDC responda
pnpm kc:logs            # Sigue los logs de Keycloak
pnpm kc:reset           # Reinicia Keycloak con estado limpio (reimporta realm)
pnpm check              # Sintaxis JS, JSON y validaciones estáticas
pnpm test:unit          # Unit tests (node:test) de configuración, vistas y backchannel
pnpm test:integration   # Integración de resiliencia con IdP caído (sin Docker)
pnpm test:e2e           # E2E Playwright (requiere Keycloak arriba)
pnpm test               # check no incluido: unit + integration + e2e
```

---

## Calidad, pruebas y CI

El repositorio incluye validación automatizada en GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) con dos jobs:

1. **Validación estática, unit tests e integración sin IdP**
   - `pnpm check`: sintaxis de todos los JS, JSON válidos, archivos esperados.
   - `pnpm test:unit`: `LICENSE`, metadatos, workspace, versión fijada de Keycloak, invariantes del realm, referencias de capturas, workflow de CI, escape XSS de vistas y verificación de logout tokens inválidos.
   - `pnpm test:integration`: arranca ambas apps con `KEYCLOAK_URL` apuntando a un puerto muerto y comprueba `/healthz` 200, `/readyz` 503, página 503 en rutas protegidas, logout degradado, 404, assets estáticos y que el proceso sigue vivo.
2. **E2E SSO, single logout, resiliencia y capturas (Playwright + Chromium)**
   - Levanta Keycloak real con la imagen fijada y `realm-export.json`.
   - `tests/e2e/01-sso.spec.js`: flujo completo de login, parámetros OIDC, SSO entre apps sin credenciales, `azp` distintos, filtros de tickets, aislamiento entre navegadores y Single Logout simétrico con back-channel.
   - `tests/e2e/02-resilience.spec.js`: detiene y reinicia el contenedor de Keycloak en medio del test para probar sesiones activas, `/healthz` vs `/readyz`, 503 controlado, reintento automático en la UI, logout durante la caída y propagación back-channel al recuperarse.
   - `tests/e2e/03-screenshots.spec.js`: captura las pantallas principales en `artifacts/screenshots/` (se publican como artifact del workflow).
   - Publica `artifacts/` (capturas + log de Keycloak), `playwright-report/` y `test-results/`.

Detalles de la estrategia y ejecución local en [`docs/testing.md`](docs/testing.md).

---

## Estructura del proyecto

```
techcorp-sso-demo/
├── .env.example                # Variables de entorno documentadas
├── .github/workflows/ci.yml    # CI: static/unit/integration + E2E con Keycloak y capturas
├── LICENSE                     # MIT
├── docker-compose.yml          # Keycloak 26.8.4 fijado + host-gateway para back-channel
├── realm-export.json           # Realm con clientes, usuario, brute force y back-channel logout
├── package.json                # Scripts raíz (pnpm workspaces)
├── pnpm-workspace.yaml         # app1 + app2 + allowBuilds explícito
├── playwright.config.js        # Configuración E2E
├── app1/                       # Portal RRHH (puerto 3000)
│   ├── server.js               #   Express + Keycloak + health + logout + back-channel
│   ├── views.js                #   Vistas HTML server-side escapadas
│   ├── backchannel.js          #   Verificación JWKS del logout token y revocación por sid
│   └── public/                 #   styles.css + app.js propios
├── app2/                       # Soporte IT (puerto 4000)
│   ├── server.js               #   Express + Keycloak + health + logout + back-channel
│   ├── views.js                #   Vistas HTML + tickets + filtros
│   ├── backchannel.js          #   Verificación JWKS del logout token y revocación por sid
│   └── public/                 #   styles.css + app.js propios
├── scripts/
│   ├── check-static.js         # Validación estática usada por CI
│   └── wait-for-keycloak.js    # Espera readiness del discovery OIDC
├── tests/
│   ├── unit/                   # node:test (configuración + vistas/backchannel)
│   ├── integration/            # node:test (resiliencia con IdP caído)
│   └── e2e/                    # Playwright (SSO, single logout, caídas y capturas)
└── docs/
    ├── architecture.md         # Componentes, flujo OIDC y conceptos clave
    ├── demo-flow.md            # Escenarios de prueba y validación
    ├── production-notes.md     # Brechas a subsanar antes de producción
    ├── extending.md            # Extensiones sugeridas (roles, 2FA, APIs)
    ├── troubleshooting.md      # Errores comunes y soluciones
    ├── testing.md              # Estrategia de pruebas y CI
    ├── conclusiones-auditoria.md  # Reporte técnico de auditoría + addendum
    ├── screenshots/            # Capturas reales usadas en este README
    └── TechCorp-SSO-Demo.pdf   # Documento original de la PoC
```

---

## Limitaciones conocidas (PoC)

Esta demo fue diseñada para **claridad pedagógica**, no para producción. El endurecimiento aplicado (versión fijada, headers/CSP, escape XSS, back-channel logout, health checks, secrets por entorno) reduce brechas, pero siguen vigentes las limitaciones estructurales documentadas:

| Limitación | Impacto | Mitigación sugerida |
|---|---|---|
| Secrets de desarrollo por defecto | Seguridad si se reutilizan | Sobrescribir por entorno / Vault / Secrets Manager |
| `MemoryStore` para sesiones y revocaciones | Sin persistencia ni escala horizontal | `connect-redis` + almacén distribuido de revocaciones |
| `cookie.secure: false` por defecto | Sin protección MITM en HTTP | `COOKIE_SECURE=true` + TLS en producción |
| `keycloak-connect` deprecated | Sin soporte futuro | Migrar a `openid-client` |
| `start-dev` de Keycloak | No apto para producción | `start` con BD externa y configuración explícita |
| Sin RBAC | Acceso uniforme a rutas protegidas | `keycloak.protect('rol')` + roles en el realm |
| Back-channel con `host.docker.internal` | Depende de topología local | URLs de logout por entorno real |
| Sin HTTPS | Solo localhost | Certificados TLS + CORS restringido |

Ver [`docs/production-notes.md`](docs/production-notes.md) para el análisis completo.

---

## Documentación

| Documento | Contenido |
|---|---|
| [`docs/architecture.md`](docs/architecture.md) | Diagrama de componentes y flujo OIDC detallado |
| [`docs/demo-flow.md`](docs/demo-flow.md) | 6 escenarios de validación con pasos exactos |
| [`docs/testing.md`](docs/testing.md) | Unit, integración de caídas, E2E Playwright y CI |
| [`docs/production-notes.md`](docs/production-notes.md) | Brechas y consideraciones para producción real |
| [`docs/extending.md`](docs/extending.md) | Roles, 2FA, login social, APIs protegidas |
| [`docs/troubleshooting.md`](docs/troubleshooting.md) | Errores comunes y cómo resolverlos |
| [`docs/conclusiones-auditoria.md`](docs/conclusiones-auditoria.md) | Auditoría técnica + addendum de cambios diciembre 2026 |

---

## Licencia

Este proyecto se distribuye bajo licencia **MIT**. Consulta [`LICENSE`](LICENSE) para los términos completos.

---

> **Nota:** Esta PoC está optimizada para hacer visible el mecanismo del SSO. No sustituye un diseño de seguridad completo para entornos productivos.
