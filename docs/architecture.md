# Arquitectura

## Vista general del sistema

```
                     ┌──────────────────────────┐
                     │   Keycloak (puerto 8080) │
                     │   Realm: TechCorp        │
                     │                          │
                     │   Clientes registrados:  │
                     │   • app-rrhh             │
                     │   • app-soporte          │
                     │                          │
                     │   Usuarios:              │
                     │   • empleado1            │
                     └────────┬─────────────────┘
                              │
              ┌───────────────┴─────────────────┐
              │                                 │
       OIDC redirect                     OIDC redirect
       + back-channel logout             + back-channel logout
              │                                 │
   ┌──────────▼──────────┐         ┌────────────▼─────────┐
   │  App 1 · RRHH       │         │  App 2 · Soporte IT  │
   │  http://:3000       │         │  http://:4000        │
   │                     │         │                      │
   │  GET /              │         │  GET /               │
   │  GET /dashboard 🔒  │         │  GET /tickets 🔒     │
   │  GET /logout        │         │  GET /logout         │
   │  GET /healthz       │         │  GET /healthz        │
   │  GET /readyz        │         │  GET /readyz         │
   │  POST /backchannel-logout     │  POST /backchannel-logout
   └─────────────────────┘         └──────────────────────┘
```

## Componentes

| Componente | Tecnología | Puerto | Rol |
|---|---|---|---|
| Keycloak | Docker (imagen oficial `keycloak/keycloak:26.8.4`) | `8080` | Identity Provider · emite tokens OIDC · notifica logout back-channel |
| Portal RRHH | Node.js ≥ 20 + Express + `keycloak-connect` | `3000` | App protegida (cliente confidencial `app-rrhh`) |
| Soporte IT | Node.js ≥ 20 + Express + `keycloak-connect` | `4000` | App protegida (cliente confidencial `app-soporte`) |

## Aislamiento entre aplicaciones

- Cada app tiene su propio proceso, su propio `MemoryStore` de sesiones y su propia cookie (`techcorp.rrhh.sid` / `techcorp.soporte.sid`). Las cookies de navegador ignoran el puerto, por lo que usar nombres distintos evita que una app pise la sesión local de la otra.
- No comparten base de datos, sesiones HTTP ni código de aplicación.
- Toda la confianza se delega en Keycloak y en los tokens OIDC firmados que cada app valida localmente con el JWKS del realm.

## Flujo OIDC paso a paso

Cuando un usuario sin sesión accede a una ruta protegida:

1. **Request inicial.** El navegador llama a `GET http://localhost:3000/dashboard`.
2. **Detección de sesión faltante.** `keycloak-connect` (middleware Express) verifica si existe un grant válido en la sesión local; al no encontrarlo, dispara la redirección. Antes, la app comprueba `/readyz` contra Keycloak; si el IdP está caído responde `503` con página de degradación en lugar de redirigir a un puerto muerto.
3. **Redirect a Keycloak.** Respuesta `302` hacia
   `http://localhost:8080/realms/TechCorp/protocol/openid-connect/auth?client_id=app-rrhh&redirect_uri=...&response_type=code&...`
4. **Pantalla de login.** Keycloak presenta el formulario si no hay cookie de sesión SSO; en caso contrario, salta este paso y va directo al paso 6.
5. **Validación de credenciales.** El usuario envía `empleado1` / `1234`. Keycloak crea una sesión SSO global (cookie `KEYCLOAK_SESSION`).
6. **Authorization code.** Keycloak redirige al `redirect_uri` configurado del cliente con un código de un solo uso: `http://localhost:3000/dashboard?code=XYZ&state=...&iss=...`
7. **Intercambio code → token.** El middleware en App 1 hace una llamada server-to-server a Keycloak con el `code` + `client_secret` y recibe `access_token` (JWT), `refresh_token` e `id_token`.
8. **Sesión local creada.** El token se guarda en `MemoryStore`. El usuario puede ahora acceder a `/dashboard`. La URL se limpia de parámetros OIDC (`code`, `state`, `session_state`, `iss`).

## Reutilización de la sesión SSO (la magia)

Cuando el mismo navegador accede después a `http://localhost:4000/tickets`:

1. App 2 no tiene sesión local → redirige a Keycloak.
2. Keycloak ve la cookie `KEYCLOAK_SESSION` válida del paso 5 anterior.
3. **No muestra formulario de login.** Emite un nuevo `authorization code` para `app-soporte` inmediatamente.
4. App 2 intercambia el code por su propio token y crea su sesión local.

El usuario percibe que "ya estaba logueado", pero técnicamente se emitió un token **nuevo y distinto** para la segunda app (claim `azp` distinto).

## Single Logout

Cuando el usuario hace logout en cualquiera de las apps:

1. La app destruye su sesión local (`req.session.destroy`), limpia su cookie y redirige al `end_session_endpoint` de Keycloak con `client_id`, `post_logout_redirect_uri` e `id_token_hint`.
2. Keycloak invalida la sesión SSO global y envía un **logout token** firmado (JWT) a la URL `backchannel.logout.url` de cada cliente con sesión activa.
3. Cada app expone `POST /backchannel-logout`, valida el token contra el JWKS del realm (`iss`, `aud`, `exp`, `iat`, `events`, ausencia de `nonce`) y registra el `sid` revocado en memoria.
4. Un middleware posterior a `keycloak.middleware()` detecta el `sid` revocado en el grant local, destruye la sesión Express y elimina el grant; la siguiente petición a una ruta protegida exige login de nuevo.

Si Keycloak está caído en el momento del logout, la app destruye igualmente su sesión local y muestra una página `503` con reintento automático del `end_session_endpoint`; cuando Keycloak vuelve, completa el logout global y el back-channel revoca la app hermana.

## Resiliencia y observabilidad

| Endpoint / comportamiento | Cuándo responde | Qué demuestra |
|---|---|---|
| `GET /healthz` | Siempre `200` | Liveness: el proceso sigue vivo aunque Keycloak esté caído |
| `GET /readyz` | `200` si Keycloak responde; `503` si no | Readiness: dependencia del IdP sin tumbar la app |
| `GET /` (público) | `200` | La UI pública sigue disponible en degradación |
| Rutas protegidas sin sesión válida + IdP caído | `503` + `Retry-After: 5` | Degradación controlada, sin crash ni redirección a puerto muerto |
| Sesión local con token vigente + IdP caído | La ruta protegida funciona | La sesión no depende de una llamada al IdP en cada request |
| `/logout` con IdP caído | `503` + página con reintento automático | Cierre local inmediato y finalización diferida segura |

## Conceptos clave reflejados en la PoC

| Concepto | Dónde verlo |
|---|---|
| Identity Provider centralizado | El login siempre ocurre en `:8080` |
| OIDC Authorization Code Flow | Redirección visible en el navegador |
| JWT | Las vistas `/dashboard` y `/tickets` muestran `iss`, `azp`, `iat`, `exp` + countdown |
| Sesión SSO en el IdP | Una sola cookie sirve para ambas apps |
| Single Logout | Cerrar sesión en una invalida el `sid` de ambas vía back-channel |
| Realm | Espacio aislado: `TechCorp` |
| Confidential Client | `app-rrhh` y `app-soporte` con su propio `client_secret` |
| Back-Channel Logout | `POST /backchannel-logout` + verificación JWKS en cada app |
| Degradación controlada | `/healthz`, `/readyz`, página 503 y reintento automático |
