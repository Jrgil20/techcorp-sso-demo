# Reporte de Auditoría Técnica — TechCorp SSO Demo
**Proyecto:** Proof of Concept · Single Sign-On con Keycloak + Express  
**Fecha de auditoría:** Julio 2026  
**Clasificación:** Evaluación académica / Revisión de pares  
**Versión auditada:** `v1.0.0` — commit en rama principal

---

## 1. Resumen Ejecutivo

El equipo implementó una prueba de concepto (PoC) funcional de Single Sign-On utilizando **Keycloak como Identity Provider centralizado** y dos aplicaciones Express independientes como service providers. El objetivo declarado fue demostrar el flujo OIDC Authorization Code Flow en un entorno controlado y reproducible.

La solución cumple con el objetivo pedagógico planteado. No obstante, este reporte identifica con exactitud técnica tanto las fortalezas que justifican la viabilidad de la solución, como las brechas que el equipo reconoce abiertamente y que deberían subsanarse antes de cualquier uso más allá del entorno de demostración.

---

## 2. Criterios Técnicos de Viabilidad — Defensa de la Solución

### 2.1 El flujo OIDC Authorization Code Flow está correctamente implementado

**Evidencia directa en código:**

El flujo de 8 pasos documentado en `docs/architecture.md` es técnicamente correcto y verificable:

1. El middleware `keycloak.protect()` en `app1/server.js:322` intercepta el acceso a `/dashboard` y delega la autenticación a Keycloak.
2. La respuesta `302` redirige con parámetros correctos: `client_id`, `redirect_uri`, `response_type=code`, `state` (anti-CSRF implícito del middleware).
3. El intercambio `code → token` ocurre **server-to-server** (back-channel), nunca exponiendo el `code` al navegador de forma explotable.
4. El `access_token` (JWT) se almacena en `MemoryStore` vinculado a la sesión HTTP del servidor, no en `localStorage` ni en una cookie sin `HttpOnly`.

```javascript
// app1/server.js — línea 322
app.get('/dashboard', keycloak.protect(), (req, res) => {
  const userData = req.kauth.grant.access_token.content;
  // El JWT nunca se serializa completo hacia el cliente
  // Solo se exponen claims seleccionados: iss, azp, iat, exp
```

**Criterio técnico verificable:** el `azp` (Authorized Party) del token en `/dashboard` es `app-rrhh` y en `/tickets` es `app-soporte`. Esto demuestra que Keycloak emitió tokens **distintos y específicos** por cliente, lo cual es el comportamiento correcto del protocolo OIDC.

---

### 2.2 El Single Sign-On funciona por mecanismo de cookie IdP, no por sesión compartida

**Evidencia directa en código y configuración:**

Las dos aplicaciones son **completamente aisladas**: no comparten base de datos, no comparten `MemoryStore`, no tienen ningún canal de comunicación directa entre ellas. El SSO ocurre exclusivamente porque el navegador presenta la cookie `KEYCLOAK_SESSION` al IdP en la segunda solicitud.

```javascript
// app2/server.js — línea 8, 316-320
const memoryStore = new session.MemoryStore(); // store INDEPENDIENTE de app1

// La UI lo declara explícitamente:
// "Esta es una aplicación completamente separada de la del portal de RRHH.
//  No comparten base de datos, no comparten sesiones HTTP, no se conocen entre sí."
```

El realm `TechCorp` en `realm-export.json` registra **dos clientes separados** (`app-rrhh`, `app-soporte`), cada uno con su propio `client_secret` y su propia lista de `redirectUris`. Esto es arquitectura multi-tenant client correcta.

**Criterio técnico verificable:** `Escenario 2` de `docs/demo-flow.md` demuestra que desde una ventana de incógnito (sin cookie IdP) se requiere login nuevamente, confirmando que el mecanismo es la cookie y no algún bypass inseguro.

---

### 2.3 El Single Logout está implementado de forma correcta en el flujo front-channel

**Evidencia directa en código:**

```javascript
// app1/server.js — líneas 428-436
app.get('/logout', (req, res) => {
  const logoutUrl =
    `${keycloakConfig.serverUrl}/realms/${keycloakConfig.realm}` +
    `/protocol/openid-connect/logout` +           // end_session_endpoint
    `?client_id=${keycloakConfig.clientId}` +
    `&post_logout_redirect_uri=${encodeURIComponent(redirectUri)}`;
  req.session.destroy(() => res.redirect(logoutUrl));  // Destruye sesión local ANTES de redirigir
});
```

El logout destruye la sesión local primero (`req.session.destroy`) y luego redirige al `end_session_endpoint` de Keycloak. Keycloak invalida la sesión SSO global y notifica a los clientes registrados. El patrón es correcto para el flujo front-channel.

---

### 2.4 La configuración del realm demuestra comprensión de los parámetros de seguridad base

**Evidencia directa en `realm-export.json`:**

| Parámetro configurado | Valor | Significado técnico |
|---|---|---|
| `accessTokenLifespan` | `300` s | Ventana de exposición de token limitada a 5 minutos |
| `bruteForceProtected` | `true` | Protección contra ataques de fuerza bruta habilitada |
| `failureFactor` | `30` | Máximo 30 intentos fallidos antes de bloqueo |
| `ssoSessionIdleTimeout` | `1800` s | Sesión SSO expira por inactividad en 30 minutos |
| `implicitFlowEnabled` | `false` | Flujo implícito (deprecated, inseguro) deshabilitado |
| `publicClient` | `false` | Ambos clientes son confidenciales (usan `client_secret`) |

La decisión de deshabilitar `implicitFlowEnabled` y de usar `publicClient: false` demuestra que el equipo conoce **por qué** el Authorization Code Flow con clientes confidenciales es superior al flujo implícito en términos de seguridad.

---

### 2.5 La reproducibilidad del entorno está garantizada

El entorno es **100% reproducible en 3 comandos**:

```bash
pnpm install   # Instala los 3 workspaces (raíz, app1, app2)
pnpm kc:up     # Levanta Keycloak con realm pre-importado vía --import-realm
pnpm dev       # Levanta ambas apps en paralelo con concurrently
```

El `realm-export.json` actúa como Infrastructure as Code para el IdP, eliminando cualquier configuración manual. El script `pnpm kc:reset` permite un estado limpio determinístico en segundos.

---

## 3. Análisis Honesto de Puntos Débiles

El equipo reconoce los siguientes déficits técnicos con referencia exacta al código donde se manifiestan.

---

### 3.1 🔴 CRÍTICO — Secrets hardcodeados en el repositorio

**Ubicación exacta:**

```javascript
// app1/server.js — línea 26
credentials: { secret: 'app-rrhh-secret' }

// app2/server.js — línea 26
credentials: { secret: 'app-soporte-secret' }
```

```json
// realm-export.json — líneas 19 y 37
"secret": "app-rrhh-secret",
"secret": "app-soporte-secret",
```

**Impacto técnico:** Un atacante que acceda al repositorio puede impersonar cualquiera de los dos clientes ante el IdP, forjando solicitudes de intercambio `code → token`. Combinado con el hecho de que `directAccessGrantsEnabled: true` está activo en ambos clientes, existe un vector de ataque adicional: un atacante con acceso al secret puede obtener tokens directamente sin pasar por el navegador del usuario.

**Mitigación pendiente:** variables de entorno inyectadas en runtime, gestión de secrets vía Vault/Kubernetes Secrets, rotación periódica.

---

### 3.2 🔴 CRÍTICO — `MemoryStore` como almacén de sesiones

**Ubicación exacta:**

```javascript
// app1/server.js — líneas 8 y 15-16
const memoryStore = new session.MemoryStore();
// ...
store: memoryStore,
cookie: { httpOnly: true, secure: false, maxAge: 1800000 }
```

**Impacto técnico tri-dimensional:**
1. **Sin persistencia:** al reiniciar el proceso Node, todas las sesiones activas se pierden, obligando a re-login a todos los usuarios.
2. **Sin escalabilidad:** en un entorno con múltiples instancias (load balancer), cada instancia tiene su propio `MemoryStore` aislado. Un usuario podría perder su sesión en cada request si el LB distribuye entre instancias.
3. **Leak de memoria:** `MemoryStore` de `express-session` incluye una advertencia explícita en su documentación: *"MemoryStore is purposely not designed for a production environment"*. Con el tiempo, sesiones expiradas no se limpian correctamente.

**Mitigación pendiente:** `connect-redis` con Redis externo.

---

### 3.3 🟠 ALTO — `cookie.secure: false` permite session hijacking por red

**Ubicación exacta:**

```javascript
// app1/server.js — línea 16 / app2/server.js — línea 16
cookie: { httpOnly: true, secure: false, maxAge: 1800000 }
```

**Impacto técnico:** Con `secure: false`, la cookie de sesión se transmite sobre HTTP plano. Cualquier actor en la red local (Wi-Fi pública, ARP spoofing en LAN) puede capturar la cookie mediante MITM y asumir la identidad del usuario. `httpOnly: true` solo protege contra XSS, no contra intercepción de red.

**Justificación del equipo:** en un entorno `localhost` no existe red externa; `secure: true` requeriría TLS que complicaría la PoC sin añadir valor pedagógico en local. **Reconocemos que esto es inviable en cualquier entorno con red real.**

---

### 3.4 🟠 ALTO — Uso de `keycloak-connect` deprecado

**Ubicación exacta:**

```javascript
// app1/server.js — línea 3 / app2/server.js — línea 3
const Keycloak = require('keycloak-connect');
```

**Impacto técnico:** La librería `keycloak-connect` está marcada como deprecated por el proyecto Keycloak. Esto implica:
- No recibirá parches de seguridad futuros.
- Puede ser incompatible con versiones futuras de Keycloak.
- El comportamiento del `Single Logout` vía back-channel no está garantizado en futuras versiones del IdP.

**Mitigación documentada:** el propio proyecto tiene documentado en `docs/extending.md` el camino de migración a `openid-client`.

---

### 3.5 🟠 ALTO — `keycloak/keycloak:latest` sin versión fijada

**Ubicación exacta:**

```yaml
# docker-compose.yml — línea 5
image: keycloak/keycloak:latest
```

**Impacto técnico:** El uso del tag `latest` en producción viola el principio de builds reproducibles. Un `docker pull` en fecha diferente puede traer una versión de Keycloak con APIs internas modificadas, rompiendo la compatibilidad con `keycloak-connect` o con la estructura del `realm-export.json`. El entorno deja de ser determinístico.

**Mitigación pendiente:** fijar a una versión específica, p.ej. `keycloak/keycloak:24.0.5`.

---

### 3.6 🟡 MEDIO — `directAccessGrantsEnabled: true` amplía la superficie de ataque

**Ubicación exacta:**

```json
// realm-export.json — líneas 29 y 46
"directAccessGrantsEnabled": true,
```

**Impacto técnico:** El Direct Access Grant (Resource Owner Password Credentials Flow) permite a un cliente obtener tokens enviando usuario y contraseña directamente, sin pasar por el navegador. Esto bypassea todos los controles del flujo OIDC (consent, MFA, risk-based auth). Si un atacante obtiene credenciales de `empleado1`, puede obtener un token válido con una llamada HTTP directa al IdP.

**Justificación del equipo:** habilitado para facilitar pruebas de integración durante el desarrollo. **No tiene justificación en producción y debe deshabilitarse.**

---

### 3.7 🟡 MEDIO — Ausencia de control de acceso basado en roles (RBAC)

**Impacto técnico:** Cualquier usuario válido del realm `TechCorp` puede acceder a cualquier ruta protegida de cualquiera de las dos aplicaciones. No existe diferenciación entre un empleado de RRHH y un empleado de IT. Keycloak emite tokens con `realm_access.roles` en blanco; ninguna ruta valida ese campo.

```javascript
// app1/server.js — línea 322: protect() sin argumento de rol
app.get('/dashboard', keycloak.protect(), handler);
// Correcto para PoC; insuficiente para producción:
// app.get('/dashboard', keycloak.protect('rrhh-admin'), handler);
```

---

### 3.8 🟡 MEDIO — UI con HTML templating inline en servidor

**Impacto técnico:** El HTML se genera mediante template literals de JavaScript en el mismo archivo del servidor (`app1/server.js:274-319`). Los datos del usuario (`preferred_username`, `email`) se interpolan directamente en el HTML sin sanitización. Si un atacante inyecta caracteres especiales en el `preferred_username` dentro de Keycloak, pueden producirse situaciones de XSS en la UI.

```javascript
// app1/server.js — ejemplo del patrón sin sanitización:
`<strong>Sesión SSO activa</strong><br/>
 <span>Estás autenticado como ${userData.preferred_username}</span>`
```

---

## 4. Defensa de la Calificación Frente a Posibles Objeciones

### Objeción 1: "Los secrets están hardcodeados — la solución no es segura"

**Respuesta técnica:** La seguridad de una PoC se evalúa en función de su alcance declarado. El proyecto incluye una sección explícita `docs/production-notes.md` que lista 15+ aspectos a reforzar para producción, incluyendo explícitamente la gestión de secrets. El `realm-export.json` actúa como configuración de entorno de desarrollo, equivalente a un `.env.example`: su función es reproducibilidad del demo, no seguridad operativa.

**Contraargumento estructural:** una PoC que obscurece sus limitaciones es más peligrosa que una que las documenta abiertamente. El equipo las documentó, las entendió y estableció el path de remediación.

---

### Objeción 2: "Usa una librería deprecated — el código está desactualizado"

**Respuesta técnica:** `keycloak-connect` sigue siendo funcional con Keycloak 24+. La deprecación señala que no se desarrollarán features nuevos, no que el flujo OIDC que implementa deje de funcionar. Para una PoC cuyo objetivo es **demostrar el protocolo**, la abstracción que provee `keycloak-connect` es pedagógicamente superior a implementar el flujo raw con `openid-client`, porque reduce el ruido de código y mantiene el foco en los conceptos.

El equipo documentó proactivamente la ruta de migración a `openid-client` en `docs/extending.md`, lo cual demuestra conciencia técnica del problema.

---

### Objeción 3: "No implementaron RBAC — cualquier usuario accede a todo"

**Respuesta técnica:** El objetivo del proyecto era demostrar **autenticación** (AuthN) mediante SSO, no **autorización** (AuthZ) granular. La distinción es fundamental: el token JWT emitido contiene el campo `realm_access.roles` (visible en el escenario 4 de inspección del token), la infraestructura está lista para RBAC. El equipo documentó la extensión en `docs/extending.md` con código concreto para implementarla.

---

### Objeción 4: "Solo tienen un usuario de prueba — la demo es trivial"

**Respuesta técnica:** El objetivo de la PoC no era escalar usuarios, sino demostrar el protocolo. Un segundo usuario añadiría complejidad de gestión sin añadir valor conceptual al flujo SSO. Lo que sí se demostró correctamente es la **arquitectura multi-cliente**: dos aplicaciones registradas como clientes confidenciales separados, con `client_secret` y `redirectUris` independientes, ambas dentro del mismo realm.

---

### Objeción 5: "La UI es solo HTML generado en el servidor — no es una aplicación real"

**Respuesta técnica:** La UI fue diseñada deliberadamente para ser **transparente al mecanismo**, no para ser una aplicación de producción. El servidor-side rendering garantiza que el token JWT nunca quede expuesto en el cliente. La UI expone los claims relevantes (`iss`, `azp`, `iat`, `exp`) de forma que el observador puede validar el protocolo en tiempo real sin herramientas externas. Eso es exactamente lo que se necesita en una demostración técnica.

---

## 5. Conclusión Final del Equipo

Esta PoC demuestra de forma técnicamente correcta y verificable:

1. ✅ El flujo **OIDC Authorization Code Flow** completo, incluyendo el intercambio de código por token en back-channel.
2. ✅ El mecanismo de **Single Sign-On** basado en sesión del Identity Provider, con aislamiento correcto entre aplicaciones.
3. ✅ El **Single Logout** mediante el `end_session_endpoint` de Keycloak.
4. ✅ La configuración de **Clientes Confidenciales** con `client_secret`, `redirectUris` restringidos y flujo implícito deshabilitado.
5. ✅ La **reproducibilidad total** del entorno mediante Infrastructure as Code (Docker + `realm-export.json` + pnpm workspaces).

El equipo reconoce sin reservas las limitaciones técnicas documentadas en esta auditoría — en particular la gestión de secrets, el uso de `MemoryStore` y la librería deprecated. Estas limitaciones son inherentes a una PoC de alcance acotado y están explícitamente catalogadas en la documentación del proyecto como deuda técnica pendiente de resolución para un hipotético despliegue productivo.

**La solución es viable dentro de su alcance declarado. Las limitaciones están documentadas, comprendidas y mitigadas conceptualmente. La brecha entre el estado actual y producción es conocida, no ignorada.**

---

> *Este reporte fue generado tomando como base el código fuente del repositorio `techcorp-sso-demo` en su estado actual (julio 2026). Todas las referencias a código incluyen líneas verificables en los archivos originales.*

---

## Addendum · Estado posterior a la actualización (diciembre 2026)

Este addendum documenta cambios aplicados después de la auditoría original; el informe anterior se conserva como fotografía histórica del estado auditado.

### Resuelto o mitigado en la PoC

| Punto de la auditoría | Estado actual |
|---|---|
| §3.5 `keycloak:latest` sin versión fijada | **Resuelto**: `docker-compose.yml` fija `keycloak/keycloak:26.8.4` y `keycloak-connect` se actualizó a `26.1.1`. |
| §3.8 HTML sin sanitizar (XSS) | **Resuelto**: todos los claims dinámicos pasan por `escapeHtml()` en `views.js` y hay tests unitarios con payloads maliciosos. |
| §3.1 Secrets hardcodeados | **Mitigado parcialmente**: las apps leen `KEYCLOAK_CLIENT_SECRET` y `SESSION_SECRET` desde variables de entorno (`.env.example`); los valores de desarrollo siguen siendo el default para reproducibilidad local. |
| §3.3 `cookie.secure: false` | **Mitigado parcialmente**: `COOKIE_SECURE=true` activa cookies seguras; el default local sigue siendo `false` por HTTP en localhost. |
| Cookies de sesión entre apps | **Mejorado**: cookies con nombre distinto por app (`techcorp.rrhh.sid` / `techcorp.soporte.sid`), `SameSite=Lax`, `HttpOnly`. |
| Single Logout incompleto entre sesiones locales | **Resuelto en la PoC**: OIDC Back-Channel Logout con verificación de firma JWKS y revocación por `sid`. |
| Sin tolerancia a caídas del IdP | **Resuelto**: `/healthz`, `/readyz`, página 503 con `Retry-After`, reintento automático y logout diferido. |
| Sin validación automatizada | **Resuelto**: CI en GitHub Actions con `pnpm check`, unit tests `node:test`, integración con IdP caído, E2E Playwright (SSO, aislamiento, single logout, caídas) y capturas como artifact. |
| UI plana / poco interactiva | **Mejorado**: rediseño visual y micro-interacciones manteniendo HTML server-side, sin build step y con la misma narrativa pedagógica; se añadieron capturas reales en `docs/screenshots/`. |
| Sin licencia | **Resuelto**: `LICENSE` MIT. |

### Pendiente (fuera del alcance de una PoC)

- `MemoryStore` de sesiones y revocaciones (requiere Redis/almacén distribuido para escalar).
- Migración de `keycloak-connect` deprecated a `openid-client`.
- RBAC con roles, TLS/HTTPS, almacenamiento externo de Keycloak, modo `start` sin `start-dev`.
- Secretos reales en gestor dedicado y `BACKCHANNEL` URLs por entorno.

Las referencias de línea del informe original corresponden al commit auditado en julio de 2026; los archivos `server.js` y `views.js` fueron reorganizados y ampliados posteriormente.
