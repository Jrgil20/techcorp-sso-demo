# Consideraciones para producción

Esta PoC fue diseñada para demostrar el flujo SSO de forma clara. **No es apta para entornos productivos sin modificaciones significativas.** A continuación se enumeran los aspectos a reforzar antes de un despliegue real.

## Transporte y red

- **TLS obligatorio.** Todos los endpoints (Keycloak y aplicaciones) deben servirse vía HTTPS. Los `redirect_uri` registrados deben usar `https://`.
- **CORS.** Configurar `Web Origins` y `Web Origins (CORS)` en cada cliente de Keycloak, limitando explícitamente los orígenes permitidos.
- **CSRF.** Habilitar protección CSRF en Express (`csurf` u otro mecanismo) para todas las rutas que mutan estado.

## Persistencia y sesiones

- Reemplazar `MemoryStore` (usado en esta PoC) por un store distribuido como **Redis** (`connect-redis`). `MemoryStore` no es seguro, no escala, y se pierde al reiniciar.
- Configurar Keycloak con una **base de datos externa** (PostgreSQL o MySQL). El modo `start-dev` usa H2 embebido, no apto para producción.
- Definir políticas de rotación de `client_secret` y almacenarlas en un gestor de secretos (Vault, AWS Secrets Manager, Azure Key Vault).

## Configuración del realm

- Definir `accessTokenLifespan`, `ssoSessionIdleTimeout` y `ssoSessionMaxLifespan` según el modelo de riesgo del producto.
- Activar **rate limiting** y **políticas de password** (longitud mínima, complejidad, expiración).
- Activar **brute-force detection** en el realm.
- Configurar **políticas de password recovery** vía email.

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

## Variables de entorno y secretos

En la PoC los secrets están **hardcoded** en `realm-export.json` y en el código de las apps. En producción:

- Mover `client_secret` a variables de entorno (`KC_CLIENT_SECRET_RRHH`, etc.).
- Usar `dotenv` solo en desarrollo; en producción inyectar las variables vía el orquestador (Kubernetes Secrets, ECS task definitions).
- No versionar el `realm-export.json` con secrets reales; usar una variante "template" y rellenar en CI/CD.

## Despliegue de Keycloak

- Modo `start-dev` está prohibido en producción (lo dice la propia documentación). Usar `start` con configuración explícita.
- Definir `KC_HOSTNAME`, `KC_PROXY`, `KC_HTTPS_*` apropiadamente.
- Considerar alta disponibilidad: múltiples instancias detrás de un balanceador con sesión sticky o cache distribuida (Infinispan).
- Backups regulares de la base de datos de Keycloak.

## Cookies y headers

- Marcar cookies de sesión como `Secure`, `HttpOnly` y `SameSite=Lax` (o `Strict` cuando aplique).
- Configurar headers de seguridad en Express con `helmet`: `Content-Security-Policy`, `X-Frame-Options`, `Strict-Transport-Security`, etc.

## Cumplimiento

Si el sistema procesa datos personales o información regulada:

- Documentar el flujo de datos para GDPR / LOPD / equivalentes locales.
- Configurar **retención de logs** acorde a las regulaciones.
- Si aplica, validar cumplimiento de SOC 2, ISO 27001, HIPAA, PCI-DSS según el sector.

## Migración desde `keycloak-connect`

`keycloak-connect` está marcado como deprecated por el proyecto Keycloak. Alternativas recomendadas:

- **`openid-client`** — librería OIDC genérica, mantenida y robusta.
- **`passport-openidconnect`** — si el stack ya usa Passport.
- **API Gateway con OIDC integrado** (Kong, Traefik, AWS API Gateway con Cognito) — saca la lógica de autenticación del código de la app.
