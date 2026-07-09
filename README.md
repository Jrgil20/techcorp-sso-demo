# TechCorp SSO Demo · Keycloak + Express

> **Prueba de concepto de Single Sign-On** entre dos aplicaciones web independientes, con Keycloak como Identity Provider centralizado y el protocolo OIDC Authorization Code Flow como columna vertebral de la autenticación.

---

## ¿Qué se quiso lograr?

En entornos empresariales reales, los empleados acceden diariamente a múltiples sistemas internos: portales de RRHH, plataformas de soporte, herramientas de gestión, intranets. Sin SSO, cada sistema exige sus propias credenciales, lo que genera fatiga de contraseñas, riesgos de seguridad por passwords débiles reutilizados y una experiencia de usuario fragmentada.

Este proyecto nació con un objetivo concreto: **demostrar, de forma técnica y observable, cómo un Identity Provider centralizado elimina ese problema**. El usuario inicia sesión una sola vez y navega entre sistemas como si fueran uno solo — sin que las aplicaciones compartan base de datos, sesiones ni ningún estado interno entre ellas.

### Objetivos específicos

- ✅ Implementar el flujo **OIDC Authorization Code Flow** completo y verificable paso a paso.
- ✅ Demostrar que el SSO opera por **cookie de sesión del IdP**, no por sesión compartida entre apps.
- ✅ Validar el **Single Logout**: cerrar sesión en una app invalida la sesión en todas.
- ✅ Hacer visible la mecánica del **JWT**: qué claims viajan, quién los emite, cuándo expiran.
- ✅ Proveer un entorno **100% reproducible** en minutos, sin configuración manual.

---

## Stack tecnológico

| Componente | Tecnología | Puerto | Rol |
|---|---|---|---|
| **Identity Provider** | Keycloak (Docker oficial) | `8080` | Emite tokens OIDC · gestiona sesión SSO |
| **Portal RRHH** | Node.js + Express + `keycloak-connect` | `3000` | Cliente confidencial `app-rrhh` |
| **Soporte IT** | Node.js + Express + `keycloak-connect` | `4000` | Cliente confidencial `app-soporte` |
| **Orquestación** | Docker Compose + pnpm workspaces | — | Entorno reproducible |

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
              │                                      │
   ┌──────────▼──────────┐              ┌────────────▼─────────┐
   │  App 1 · RRHH       │              │  App 2 · Soporte IT  │
   │  http://:3000       │              │  http://:4000        │
   │                     │              │                      │
   │  GET /          🌐  │              │  GET /           🌐  │
   │  GET /dashboard 🔒  │              │  GET /tickets    🔒  │
   │  GET /logout        │              │  GET /logout         │
   └─────────────────────┘              └──────────────────────┘
        ↑ aisladas ↑                         ↑ aisladas ↑
   Sin sesión compartida             Sin sesión compartida
   Sin BD compartida                 Sin BD compartida
```

Las apps **no se conocen entre sí**. El único vínculo es Keycloak.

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

El intercambio `code → token` ocurre **servidor a servidor** (back-channel). El navegador nunca ve el token directamente.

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

---

## Las interfaces

### Portal de RRHH · `localhost:3000`

La app 1 sirve como punto de entrada al flujo SSO. Tiene dos estados visuales claramente diferenciados:

**Estado no autenticado** — banner de advertencia naranja con botón de login que redirige a Keycloak.

<!-- 📸 CAPTURA: Portal RRHH en estado no autenticado -->
> `[screenshot: rrhh-unauthenticated.png]`

---

**Estado autenticado** — banner verde, información completa de la sesión JWT y acceso directo al portal hermano para demostrar el SSO.

<!-- 📸 CAPTURA: Dashboard RRHH con sesión activa y claims del token -->
> `[screenshot: rrhh-dashboard.png]`

---

La sección "Información de tu Sesión" muestra los claims más relevantes del JWT en tiempo real:

| Campo visible | Claim JWT | Qué demuestra |
|---|---|---|
| Usuario | `preferred_username` | Identidad del usuario |
| Realm | `iss` (parseado) | El token lo emite TechCorp |
| Cliente | `azp` | Token específico para `app-rrhh` |
| Emitido | `iat` | Timestamp de emisión |
| Expira | `exp` | Ventana de validez (5 min) |

---

### Portal de Soporte IT · `localhost:4000`

La app 2 es visualmente distinta (paleta rosa/amarilla) para hacer evidente que se trata de **otra aplicación independiente**. Su elemento distintivo es el banner animado con efecto pulse que aparece cuando Keycloak reconoce la sesión SSO sin solicitar credenciales.

**Estado SSO reconocido** — banner animado "¡SSO en acción!" con el nombre del usuario reconocido automáticamente.

<!-- 📸 CAPTURA: Portal Soporte IT con banner SSO activo (efecto pulse) -->
> `[screenshot: soporte-sso-banner.png]`

---

**Vista de tickets** — zona protegida con listado de tickets de soporte y la sección "Detrás del telón" que enumera los pasos OIDC que ocurrieron.

<!-- 📸 CAPTURA: Vista /tickets con información de sesión y listado -->
> `[screenshot: soporte-tickets.png]`

---

La sección "¿Qué acaba de pasar?" de la app 2 desglosa el flujo OIDC que el usuario no vio:

1. Ingresaste a `/tickets` en el puerto **4000**
2. `keycloak-connect` detectó que no había sesión local
3. Redirigió a Keycloak (`localhost:8080`)
4. Keycloak vio que **ya tenías una sesión activa** (cookie del SSO)
5. Emitió un nuevo token para `app-soporte` **sin pedir credenciales**
6. Volviste a esta app, autenticado ✨

---

### Pantalla de login de Keycloak · `localhost:8080`

El formulario de login es el de Keycloak por defecto (tema estándar). Solo aparece en el primer acceso; en accesos subsecuentes desde el mismo navegador, Keycloak lo omite automáticamente.

<!-- 📸 CAPTURA: Pantalla de login de Keycloak con URL del realm visible -->
> `[screenshot: keycloak-login.png]`

---

### Panel de administración de Keycloak · `localhost:8080/admin`

Permite explorar el realm `TechCorp`, los clientes registrados (`app-rrhh`, `app-soporte`), los usuarios y las sesiones activas.

<!-- 📸 CAPTURA: Admin de Keycloak con realm TechCorp y sus clientes -->
> `[screenshot: keycloak-admin.png]`

---

## Escenarios de validación

### Escenario 1 · Propagación de sesión SSO

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Abrir `localhost:3000` en ventana limpia | Estado "No autenticado" |
| 2 | Clic en "Iniciar sesión con SSO" | Redirect a Keycloak `localhost:8080` |
| 3 | Ingresar `empleado1` / `1234` | Dashboard RRHH con sesión activa |
| 4 | Verificar `azp` en la UI | Valor: `app-rrhh` |
| 5 | Abrir `localhost:4000/tickets` | **Acceso directo sin login** |
| 6 | Verificar `azp` en Soporte IT | Valor: `app-soporte` (distinto) |

### Escenario 2 · Aislamiento por contexto de navegador

Desde un navegador B (o ventana incógnito), el acceso a cualquier app protegida solicita login nuevamente. Esto prueba que el SSO es la cookie del IdP, no un mecanismo de sesión global de máquina.

### Escenario 3 · Single Logout

Hacer logout desde cualquier app invalida la sesión en ambas. Al volver a la otra app, el usuario es redirigido al login. Keycloak coordina esto vía el `end_session_endpoint`.

### Escenario 4 · Inspección del JWT

Con devtools abiertos, el token puede capturarse y decodificarse en [jwt.io](https://jwt.io). Claims presentes: `sub`, `realm_access`, `azp`, `preferred_username`, `email`, `iss`, `iat`, `exp`.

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

---

## Requisitos del entorno

- **Node.js** 18 o superior
- **pnpm** (gestor de paquetes)
- **Docker** y Docker Compose

---

## Instalación y arranque

```bash
# 1. Instalar todas las dependencias (raíz + app1 + app2)
pnpm install

# 2. Levantar Keycloak con el realm TechCorp pre-importado
pnpm kc:up

# 3. Esperar a que Keycloak esté listo (30-60 s en primera ejecución)
pnpm kc:logs
# Esperar la línea: "Listening on: http://0.0.0.0:8080"

# 4. Arrancar ambas apps en paralelo
pnpm dev
```

Acceder a `http://localhost:3000` para iniciar el flujo.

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
pnpm install      # Instala todas las dependencias
pnpm dev          # Levanta App RRHH + Soporte IT en paralelo
pnpm app1         # Solo Portal RRHH (:3000)
pnpm app2         # Solo Soporte IT (:4000)
pnpm kc:up        # Levanta Keycloak
pnpm kc:down      # Detiene Keycloak
pnpm kc:logs      # Sigue los logs de Keycloak
pnpm kc:reset     # Reinicia Keycloak con estado limpio (reimporta realm)
```

---

## Estructura del proyecto

```
techcorp-sso-demo/
├── docker-compose.yml         # Servicio Keycloak
├── realm-export.json          # Realm con clientes y usuarios pre-cargados
├── package.json               # Scripts raíz (pnpm workspaces)
├── pnpm-workspace.yaml        # Definición de workspaces
├── app1/                      # Portal RRHH (puerto 3000)
│   ├── server.js              #   Lógica Express + integración Keycloak
│   └── package.json
├── app2/                      # Soporte IT (puerto 4000)
│   ├── server.js              #   Lógica Express + integración Keycloak
│   └── package.json
└── docs/
    ├── architecture.md        # Componentes, flujo OIDC y conceptos clave
    ├── demo-flow.md           # Escenarios de prueba y validación
    ├── production-notes.md    # Brechas a subsanar antes de producción
    ├── extending.md           # Extensiones sugeridas (roles, 2FA, APIs)
    ├── troubleshooting.md     # Errores comunes y soluciones
    └── conclusiones-auditoria.md  # Reporte técnico de auditoría
```

---

## Limitaciones conocidas (PoC)

Esta demo fue diseñada para **claridad pedagógica**, no para producción. Las limitaciones son conocidas, documentadas y tienen mitigación definida:

| Limitación | Impacto | Mitigación |
|---|---|---|
| Secrets hardcodeados | Seguridad en repo | Variables de entorno + Vault |
| `MemoryStore` para sesiones | Sin persistencia ni escala | `connect-redis` |
| `cookie.secure: false` | Sin protección MITM | TLS + `secure: true` |
| `keycloak-connect` deprecated | Sin soporte futuro | Migrar a `openid-client` |
| `keycloak:latest` sin versión | Builds no deterministas | Fijar versión explícita |
| Sin RBAC | Acceso sin roles | `keycloak.protect('rol')` |
| Sin HTTPS | Solo localhost | Certificados TLS + CORS |

Ver [`docs/production-notes.md`](docs/production-notes.md) para el análisis completo.

---

## Documentación

| Documento | Contenido |
|---|---|
| [`docs/architecture.md`](docs/architecture.md) | Diagrama de componentes y flujo OIDC detallado |
| [`docs/demo-flow.md`](docs/demo-flow.md) | 5 escenarios de validación con pasos exactos |
| [`docs/production-notes.md`](docs/production-notes.md) | 15+ aspectos a reforzar para producción real |
| [`docs/extending.md`](docs/extending.md) | Roles, 2FA, login social, back-channel logout |
| [`docs/troubleshooting.md`](docs/troubleshooting.md) | Errores comunes y cómo resolverlos |
| [`docs/conclusiones-auditoria.md`](docs/conclusiones-auditoria.md) | Auditoría técnica: viabilidad, puntos débiles y defensa |

---

> **Nota:** Esta PoC está optimizada para hacer visible el mecanismo del SSO. No sustituye un diseño de seguridad completo para entornos productivos.
