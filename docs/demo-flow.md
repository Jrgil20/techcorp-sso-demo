# Flujo de demostración

Este documento describe los escenarios prácticos para validar y demostrar el funcionamiento del SSO en esta PoC. Todos tienen equivalentes automatizados en `tests/e2e/` (ver [`testing.md`](testing.md)).

## Prerrequisitos

- Keycloak en ejecución (`pnpm kc:up` + `pnpm kc:wait`) y completamente iniciado.
- Ambas aplicaciones en ejecución (`pnpm dev`).
- Navegador moderno con devtools (Chrome, Firefox o Edge).

## Escenario 1 · Autenticación inicial y propagación de sesión

**Objetivo:** verificar que un único login en Keycloak habilita el acceso a múltiples aplicaciones.

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Abrir `http://localhost:3000` en una ventana limpia | Se muestra el portal RRHH con estado "No autenticado" |
| 2 | Hacer clic en "Iniciar sesión con SSO" | Redirección a la pantalla de login de Keycloak (`localhost:8080`) con `client_id=app-rrhh`, `response_type=code`, `state` |
| 3 | Ingresar `empleado1` / `1234` | Vuelve al dashboard de RRHH con URL limpia `/dashboard` y estado autenticado |
| 4 | Inspeccionar la sección "Información de tu Sesión" | Se muestran `iss`, `azp = app-rrhh`, `iat`, `exp` del token y cuenta regresiva viva |
| 5 | En la misma ventana abrir `http://localhost:4000/tickets` | Acceso directo sin formulario de login |
| 6 | Verificar el `azp` mostrado | Ahora es `app-soporte`, distinto al anterior |
| 7 | Volver a `http://localhost:3000/dashboard` | La sesión local de RRHH sigue activa (cookie `techcorp.rrhh.sid` independiente) |

**Conclusión observable:** el usuario es el mismo, pero se emitió un token distinto para cada aplicación. Keycloak reconoció la sesión SSO existente sin pedir credenciales.

## Escenario 2 · Aislamiento entre navegadores

**Objetivo:** demostrar que el SSO opera mediante cookies y no es transferible automáticamente entre contextos.

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Iniciar sesión en `localhost:3000` desde un navegador A | Sesión activa en A |
| 2 | Desde un navegador B (o ventana incógnito), abrir `localhost:4000/tickets` | Se solicita login nuevamente en Keycloak (`client_id=app-soporte`) |
| 3 | Volver al navegador A y abrir `localhost:4000/tickets` | Acceso sin login |

**Conclusión observable:** el SSO está vinculado a la cookie de sesión del Identity Provider en el navegador, no es una sesión "global de la máquina".

## Escenario 3 · Single Logout (front-channel + back-channel)

**Objetivo:** verificar que el cierre de sesión propaga a todas las aplicaciones del realm.

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Tener sesión activa en `:3000` y `:4000` simultáneamente | Ambas apps muestran al usuario autenticado |
| 2 | En cualquiera de las dos apps, hacer clic en "Cerrar sesión global" | Se destruye la sesión local, se llama a `end_session_endpoint` con `id_token_hint` y se vuelve al home como anónimo |
| 3 | Keycloak envía logout tokens back-channel a `/backchannel-logout` de ambos clientes | Cada app valida la firma y revoca el `sid` correspondiente |
| 4 | Recargar la otra app | La sesión local también está cerrada: redirige al login de Keycloak |

**Conclusión observable:** Keycloak coordina el cierre de sesión a través del `end_session_endpoint` (front-channel) y del OIDC Back-Channel Logout; las apps no comparten estado entre sí.

## Escenario 4 · Inspección del token JWT

**Objetivo:** entender qué información viaja en el access token.

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Estando autenticado en `/dashboard` o `/tickets`, revisar las tarjetas de claims | Se muestran `preferred_username`, `name`, `email`, `iss`, `azp`, `iat`, `exp` |
| 2 | Pulsar "Copiar" en un claim | Toast de confirmación y valor copiado |
| 3 | Copiar `iss` completo o abrir devtools → Network → filtrar por `localhost:8080` | Se ven las llamadas OIDC reales |
| 4 | Decodificar manualmente el token en `https://jwt.io` (opcional, pegando el access token capturado) | Se observan claims: `sub`, `sid`, `realm_access`, `azp`, `preferred_username`, `email` |

> Nota: el token completo no se expone en la UI por seguridad; solo se muestran claims seleccionados.

## Escenario 5 · Comportamiento ante expiración del token

**Objetivo:** observar el comportamiento del middleware ante un token vencido o refresco.

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | En el realm `TechCorp`, `accessTokenLifespan` está en 300 segundos | Configuración cargada desde `realm-export.json` |
| 2 | Iniciar sesión y observar el countdown del token | Los segundos descienden junto con la barra de progreso |
| 3 | Tras 5 minutos de inactividad, hacer una request protegida | `keycloak-connect` refresca el token con el refresh token; si el IdP está caído muestra la página de degradación 503 |

## Escenario 6 · Caída y recuperación de Keycloak

**Objetivo:** comprobar que las apps soportan la indisponibilidad del IdP sin romperse.

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Con sesión iniciada en ambas apps, detener Keycloak: `docker stop keycloak-sso` | El proceso de ambas apps sigue vivo |
| 2 | `curl http://localhost:3000/healthz` y `/readyz` | `/healthz` = 200; `/readyz` = 503 `degraded` |
| 3 | Recargar `/dashboard` y `/tickets` en la sesión existente | Siguen autenticadas mientras el token esté vigente |
| 4 | Abrir una ventana nueva en `/dashboard` | HTTP 503 con página "Keycloak no está disponible" y reintento automático |
| 5 | Intentar logout desde una app con sesión | HTTP 503 "No se pudo completar el cierre de sesión global"; la sesión local ya quedó destruida |
| 6 | Reiniciar Keycloak: `docker start keycloak-sso` | `/readyz` vuelve a 200; la página de degradación continúa sola; el logout pendiente se completa; el back-channel revoca la app hermana |
| 7 | Iniciar sesión de nuevo | El flujo OIDC funciona normalmente sin reiniciar las apps |

**Conclusión observable:** la disponibilidad de la aplicación no está acoplada a la del IdP; la autenticación degrada con un estado explícito y se recupera automáticamente.

## Indicadores visuales incorporados

La UI fue renovada para hacer evidente el efecto del SSO durante la demo:

- **Banner animado con efecto pulse** en Soporte IT cuando se reconoce la sesión sin pedir credenciales.
- **Información del token JWT** visible en las vistas protegidas con etiquetas de claim (`preferred_username`, `azp`, `iss`, `iat`, `exp`) y countdown del token.
- **Badge "Realm: TechCorp"** y chip de cliente confidencial en ambas apps confirmando que pertenecen al mismo realm.
- **Navegación cruzada** en la navbar (un solo clic para saltar entre apps).
- **Sección "Detrás del telón"** que enumera los pasos OIDC que acaban de ocurrir.
- **Filtros de tickets** y botones de copia para explorar la demo de forma interactiva.
- **Página de degradación** con checklist de estado y reintento automático.

## Notas para presentación en vivo

- Reiniciar el estado entre demos: `pnpm kc:reset` borra la sesión SSO almacenada por Keycloak y reimporta el realm.
- Si se requiere un estado limpio rápido en el cliente: usar ventana incógnito.
- Tener abierto un visor de cookies (Application tab en devtools) puede ayudar a mostrar la cookie `KEYCLOAK_SESSION` apareciendo y desapareciendo, junto con las cookies locales `techcorp.rrhh.sid` y `techcorp.soporte.sid`.
- Para simular la caída en vivo: `docker stop keycloak-sso` y luego `docker start keycloak-sso`; mostrar `/readyz` y la página de degradación.
