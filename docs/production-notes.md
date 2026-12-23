# Consideraciones para producción

Esta PoC fue diseñada para demostrar el flujo SSO de forma clara. **No es apta para entornos productivos sin modificaciones significativas.** A continuación se enumeran los aspectos a reforzar antes de un despliegue real, distinguiendo lo ya aplicado en la PoC (diciembre 2026) de lo que sigue pendiente.

## Endurecimiento ya aplicado en la PoC

- `LICENSE` MIT y validación automatizada en GitHub Actions (estática, unit, integración de caídas y E2E Playwright con capturas).
- Imagen de Keycloak fijada a `26.8.4` (sin `latest`) y `keycloak-connect` actualizado a `26.1.1`.
- `realm-export.json` conserva clientes confidenciales, implicit flow deshabilitado y brute force; se añadió OIDC Back-Channel Logout (`/backchannel-logout`) con verificación de firma contra JWKS.
- Secretos y URLs configurables por variables de entorno (`.env.example`), manteniendo valores por defecto solo para la demo local.
- Cookies de sesión con nombre distinto por app (`techcorp.rrhh.sid` / `techcorp.soporte.sid`), `HttpOnly`, `SameSite=Lax` y `secure` configurable con `COOKIE_SECURE=true`.
- Endurecimiento de respuestas: CSP estricta sin inline styles/scripts, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, sin `X-Powered-By`.
- Escape HTML de todos los claims dinámicos antes de renderizar (mitiga el XSS señalado en la auditoría §3.8).
- Resiliencia: `/healthz`, `/readyz`, página 503 con `Retry-After`, reintento automático y logout diferido si el IdP está caído.

## Transporte y red

- **TLS obligatorio.** Todos los endpoints (Keycloak y aplicaciones) deben servirse vía HTTPS. Los `redirect_uri` registrados deben usar `https://`.
- **CORS.** Configurar `Web Origins` y `Web Origins (CORS)` en cada cliente de Keycloak, limitando explícitamente los orígenes permitidos.
- **CSRF.** Habilitar protección CSRF en Express (`csurf` u otro mecanismo) para todas las rutas que mutan estado.

## Persistencia y sesiones

- Reemplazar `MemoryStore` (usado en esta PoC) por un store distribuido como **Redis** (`connect-redis`). `MemoryStore` no es seguro, no escala, y se pierde al reiniciar. La revocación por `sid` del back-channel logout también vive en memoria por proceso; en multi-instancia debe compartirse (p. ej. Redis) o resolverse con sesiones pegajosas.
- Configurar Keycloak con una **base de datos externa** (PostgreSQL o MySQL). El modo `start-dev` usa H2 embebido, no apto para producción.
- Definir políticas de rotación de `client_secret` y almacenarlas en un gestor de secretos (Vault, AWS Secrets Manager, Azure Key Vault).

## Configuración del realm

- Definir `accessTokenLifespan`, `ssoSessionIdleTimeout` y `ssoSessionMaxLifespan` según el modelo de riesgo del producto.
- Activar **rate limiting** y **políticas de password** (longitud mínima, complejidad, expiración).
- Mantener **brute-force detection** en el realm (ya activado en la PoC).
- Configurar **políticas de password recovery** vía email.
- Revisar `directAccessGrantsEnabled` (la PoC los mantiene habilitados para pruebas de integración; en producción debe deshabilitarse salvo necesidad justificada).
- Configurar las URLs de `backchannel.logout.url` con la topología real (hoy apuntan a `host.docker.internal:<puerto>/backchannel-logout` para el entorno Docker local).

## Identidad y autorización

- Definir **roles** (`realm roles` o `client roles`) y proteger rutas con `keycloak.protect('rol-requerido')`.
- Usar **groups** para gestionar permisos a escala.
- Si aplica, integrar **identity providers externos** (Google, GitHub, SAML corporativo) en lugar de gestionar credenciales internamente.
- Habilitar **2FA** (OTP, WebAuthn) al menos para roles administrativos.

## Observabilidad

- Habilitar **audit logs** en Keycloak (eventos de login, logout, fallos de autenticación, cambios de configuración).
- Exportar métricas de Keycloak vía su endpoint `/metrics` (Prometheus).
- Centralizar logs de las aplicaciones (CloudWatch, ELK, Loki).
- Configurar alertas sobre patrones sospechosos (intentos de login fallidos, accesos desde geografías inusuales).
- Integrar `/healthz` y `/readyz` en el orquestador (Kubernetes liveness/readiness probes ya son compatibles con estos endpoints).

## Variables de entorno y secretos

La PoC ya lee `KEYCLOAK_CLIENT_SECRET`, `SESSION_SECRET`, `KEYCLOAK_URL`, etc. desde el entorno (ver `.env.example`), pero los valores por defecto siguen siendo los de desarrollo. En producción:

- Mover `client_secret` y `SESSION_SECRET` a secretos del orquestador (Kubernetes Secrets, ECS task definitions, Vault).
- Usar `dotenv` solo en desarrollo; en producción inyectar las variables vía el orquestador.
- No versionar el `realm-export.json` con secrets reales; usar una variante "template" y rellenar en CI/CD.
- Activar `COOKIE_SECURE=true` y servir siempre detrás de TLS.

## Despliegue de Keycloak

- Modo `start-dev` está prohibido en producción (lo dice la propia documentación). Usar `start` con configuración explícita.
- Definir `KC_HOSTNAME`, `KC_PROXY`, `KC_HTTPS_*` apropiadamente.
- Considerar alta disponibilidad: múltiples instancias detrás de un balanceador con sesión sticky o cache distribuida (Infinispan).
- Backups regulares de la base de datos de Keycloak.

## Cookies y headers

- La PoC ya fija `HttpOnly` y `SameSite=Lax`, añade headers de seguridad y CSP estricta.
- En producción: `Secure` obligatorio (vía `COOKIE_SECURE=true`), evaluar `SameSite=Strict` donde aplique y añadir HSTS.
- Considerar `helmet` o equivalente para centralizar headers y revisar la CSP según necesidades del frontend.

## Cumplimiento

Si el sistema procesa datos personales o información regulada:

- Documentar el flujo de datos para GDPR / LOPD / equivalentes locales.
- Configurar **retención de logs** acorde a las regulaciones.
- Si aplica, validar cumplimiento de SOC 2, ISO 27001, HIPAA, PCI-DSS según el sector.

## Migración desde `keycloak-connect`

`keycloak-connect` está marcado como deprecated por el proyecto Keycloak. En la PoC se actualizó a la última versión publicada (`26.1.1`) para mantener compatibilidad con Keycloak `26.8.4`, pero no recibe desarrollo activo. Alternativas recomendadas:

- **`openid-client`** — librería OIDC genérica, mantenida y robusta.
- **`passport-openidconnect`** — si el stack ya usa Passport.
- **API Gateway con OIDC integrado** (Kong, Traefik, AWS API Gateway con Cognito) — saca la lógica de autenticación del código de la app.
