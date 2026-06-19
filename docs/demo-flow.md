# Flujo de demostración

Este documento describe los escenarios prácticos para validar y demostrar el funcionamiento del SSO en esta PoC.

## Prerrequisitos

- Keycloak en ejecución (`pnpm kc:up`) y completamente iniciado.
- Ambas aplicaciones en ejecución (`pnpm dev`).
- Navegador moderno con devtools (Chrome, Firefox o Edge).

## Escenario 1 · Autenticación inicial y propagación de sesión

**Objetivo:** verificar que un único login en Keycloak habilita el acceso a múltiples aplicaciones.

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Abrir `http://localhost:3000` en una ventana limpia | Se muestra el portal RRHH con estado "No autenticado" |
| 2 | Hacer clic en "Iniciar sesión con SSO" | Redirección a la pantalla de login de Keycloak (`localhost:8080`) |
| 3 | Ingresar `empleado1` / `1234` | Vuelve al dashboard de RRHH con estado autenticado |
| 4 | Inspeccionar la sección "Información de tu Sesión" | Se muestran `iss`, `azp = app-rrhh`, `iat`, `exp` del token |
| 5 | En la misma ventana abrir `http://localhost:4000/tickets` | Acceso directo sin formulario de login |
| 6 | Verificar el `azp` mostrado | Ahora es `app-soporte`, distinto al anterior |

**Conclusión observable:** el usuario es el mismo, pero se emitió un token distinto para cada aplicación. Keycloak reconoció la sesión SSO existente sin pedir credenciales.

## Escenario 2 · Aislamiento entre navegadores

**Objetivo:** demostrar que el SSO opera mediante cookies y no es transferible automáticamente entre contextos.

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Iniciar sesión en `localhost:3000` desde un navegador A | Sesión activa en A |
| 2 | Desde un navegador B (o ventana incógnito), abrir `localhost:4000/tickets` | Se solicita login nuevamente |
| 3 | Volver al navegador A y abrir `localhost:4000/tickets` | Acceso sin login |

**Conclusión observable:** el SSO está vinculado a la cookie de sesión del Identity Provider en el navegador, no es una sesión "global de la máquina".

## Escenario 3 · Single Logout

**Objetivo:** verificar que el cierre de sesión propaga a todas las aplicaciones del realm.

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Tener sesión activa en `:3000` y `:4000` simultáneamente | Ambas apps muestran al usuario autenticado |
| 2 | En cualquiera de las dos apps, hacer clic en "Cerrar sesión global" | Redirección a Keycloak y vuelta al home como anónimo |
| 3 | Recargar la otra app | La sesión también está cerrada (acceso público o redirect a login) |

**Conclusión observable:** Keycloak coordina el cierre de sesión a través del flujo `end_session_endpoint`.

## Escenario 4 · Inspección del token JWT

**Objetivo:** entender qué información viaja en el access token.

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Estando autenticado en `/dashboard` o `/tickets`, copiar el valor de `iss` mostrado en la UI | URL completa del realm |
| 2 | Abrir devtools → Network → recargar la página y filtrar por `localhost:8080` | Se ven las llamadas OIDC reales |
| 3 | Decodificar manualmente el token en `https://jwt.io` (opcional, pegando el access token capturado) | Se observan claims: `sub`, `realm_access`, `azp`, `preferred_username`, `email` |

> Nota: el token completo no se expone en la UI por seguridad; solo se muestran claims seleccionados.

## Escenario 5 · Comportamiento ante expiración del token

**Objetivo:** observar el comportamiento del middleware ante un token vencido.

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | En el realm `TechCorp`, `accessTokenLifespan` está en 300 segundos | Configuración cargada desde `realm-export.json` |
| 2 | Iniciar sesión y esperar 5 minutos sin actividad | Después del tiempo el token expira |
| 3 | Hacer cualquier request a una ruta protegida | `keycloak-connect` usa el refresh token automáticamente o redirige a re-login |

## Indicadores visuales incorporados

La UI fue construida para hacer evidente el efecto del SSO durante la demo:

- **Banner verde con animación pulse** en Soporte IT cuando se reconoce la sesión sin pedir credenciales.
- **Información del token JWT** visible en el dashboard de cada app (issuer, client, iat, exp).
- **Badge "Realm: TechCorp"** en ambas apps confirmando que pertenecen al mismo realm.
- **Navegación cruzada** en la navbar (un solo clic para saltar entre apps).
- **Sección "Detrás del telón"** que enumera los pasos OIDC que acaban de ocurrir.

## Notas para presentación en vivo

- Reiniciar el estado entre demos: `pnpm kc:reset` borra la sesión SSO almacenada por Keycloak y reimporta el realm.
- Si se requiere un estado limpio rápido en el cliente: usar ventana incógnito.
- Tener abierto un visor de cookies (Application tab en devtools) puede ayudar a mostrar la cookie `KEYCLOAK_SESSION` apareciendo y desapareciendo.
