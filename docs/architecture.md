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
              │                                 │
   ┌──────────▼──────────┐         ┌────────────▼─────────┐
   │  App 1 · RRHH       │         │  App 2 · Soporte IT  │
   │  http://:3000       │         │  http://:4000        │
   │                     │         │                      │
   │  GET /              │         │  GET /               │
   │  GET /dashboard 🔒  │         │  GET /tickets 🔒     │
   │  GET /logout        │         │  GET /logout         │
   └─────────────────────┘         └──────────────────────┘
```

## Componentes

| Componente | Tecnología | Puerto | Rol |
|---|---|---|---|
| Keycloak | Docker (imagen oficial `keycloak/keycloak`) | `8080` | Identity Provider · emite tokens OIDC |
| Portal RRHH | Node.js + Express + `keycloak-connect` | `3000` | App protegida (cliente confidencial `app-rrhh`) |
| Soporte IT | Node.js + Express + `keycloak-connect` | `4000` | App protegida (cliente confidencial `app-soporte`) |

## Flujo OIDC paso a paso

Cuando un usuario sin sesión accede a una ruta protegida:

1. **Request inicial.** El navegador llama a `GET http://localhost:3000/dashboard`
2. **Detección de sesión faltante.** `keycloak-connect` (middleware Express) verifica si existe un grant válido en la sesión local; al no encontrarlo, dispara la redirección.
3. **Redirect a Keycloak.** Respuesta `302` hacia
   `http://localhost:8080/realms/TechCorp/protocol/openid-connect/auth?client_id=app-rrhh&redirect_uri=...&response_type=code&...`
4. **Pantalla de login.** Keycloak presenta el formulario si no hay cookie de sesión SSO; en caso contrario, salta este paso y va directo al paso 6.
5. **Validación de credenciales.** El usuario envía `empleado1` / `1234`. Keycloak crea una sesión SSO global (cookie `KEYCLOAK_SESSION`).
6. **Authorization code.** Keycloak redirige al `redirect_uri` configurado del cliente con un código de un solo uso: `http://localhost:3000/...?code=XYZ&state=...`
7. **Intercambio code → token.** El middleware en App 1 hace una llamada server-to-server a Keycloak con el `code` + `client_secret` y recibe `access_token` (JWT), `refresh_token` e `id_token`.
8. **Sesión local creada.** El token se guarda en `MemoryStore`. El usuario puede ahora acceder a `/dashboard`.

## Reutilización de la sesión SSO (la magia)

Cuando el mismo navegador accede después a `http://localhost:4000/tickets`:

1. App 2 no tiene sesión local → redirige a Keycloak.
2. Keycloak ve la cookie `KEYCLOAK_SESSION` válida del paso 5 anterior.
3. **No muestra formulario de login.** Emite un nuevo `authorization code` para `app-soporte` inmediatamente.
4. App 2 intercambia el code por su propio token y crea su sesión local.

El usuario percibe que "ya estaba logueado", pero técnicamente se emitió un token **nuevo y distinto** para la segunda app.

## Single Logout

Cuando el usuario hace logout en cualquiera de las apps:

1. El middleware llama al endpoint `end_session_endpoint` de Keycloak.
2. Keycloak invalida la sesión SSO global y notifica vía back-channel (o front-channel) a todos los clientes con sesión activa.
3. Las sesiones locales de ambas apps quedan invalidadas.

## Conceptos clave reflejados en la PoC

| Concepto | Dónde verlo |
|---|---|
| Identity Provider centralizado | El login siempre ocurre en `:8080` |
| OIDC Authorization Code Flow | Redirección visible en el navegador |
| JWT | Las vistas `/dashboard` y `/tickets` muestran `iss`, `azp`, `iat`, `exp` |
| Sesión SSO en el IdP | Una sola cookie sirve para ambas apps |
| Single Logout | Cerrar sesión en una invalida ambas |
| Realm | Espacio aislado: `TechCorp` |
| Confidential Client | `app-rrhh` y `app-soporte` con su propio `client_secret` |
