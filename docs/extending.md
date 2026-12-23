# Extensiones sugeridas

Posibles ampliaciones de la PoC para profundizar en distintos aspectos de Keycloak y SSO.

## Roles y autorización granular

Agregar roles dentro del realm y proteger rutas específicas según el rol del usuario.

**Pasos generales:**

1. En `realm-export.json` definir `roles.realm` o `roles.client` con valores como `rrhh-admin`, `soporte-agente`, `empleado`.
2. Asignar roles a `empleado1` y crear usuarios adicionales.
3. En las apps usar el guard de `keycloak-connect`:

   ```javascript
   app.get('/admin', keycloak.protect('rrhh-admin'), handler);
   ```

4. Mostrar los roles del usuario en la UI desde `req.kauth.grant.access_token.content.realm_access.roles`.

## Tercera aplicación

Replicar el patrón de `app1` / `app2` con una tercera app (por ejemplo, "Portal de Finanzas" en el puerto `5000`):

1. Crear `app3/` con su propio `package.json` y `server.js`.
2. Agregar `app3` al `pnpm-workspace.yaml`.
3. Registrar un nuevo cliente `app-finanzas` en `realm-export.json` con `redirectUris: ["http://localhost:5000/*"]`.
4. Reiniciar Keycloak: `pnpm kc:reset`.
5. Añadir el script `app3` en el `package.json` raíz e incluirlo en `pnpm dev`.

Esto demuestra que el SSO escala linealmente: cada app nueva es un cliente más en el realm.

## Login social

Integrar Google, GitHub o Microsoft como Identity Provider federado.

**Pasos generales:**

1. En Keycloak admin → Identity Providers → Add provider.
2. Configurar credenciales OAuth del proveedor externo.
3. Definir mappers para asociar atributos del proveedor (email, nombre) con los del usuario en Keycloak.

El usuario verá en la pantalla de login botones adicionales tipo "Continuar con Google" sin que el código de las apps cambie.

## Segundo factor (2FA)

Activar OTP (TOTP) o WebAuthn para usuarios del realm:

1. En el admin de Keycloak: Realm Settings → Authentication → Required Actions → habilitar "Configure OTP".
2. Al siguiente login, el usuario será obligado a configurar una app autenticadora (Google Authenticator, Authy).
3. La UI de las apps no requiere cambios; el flujo OIDC absorbe el paso adicional.

## API protegida con Bearer token

Crear una API REST (`/api/empleados`) que valide el `access_token` enviado en el header `Authorization: Bearer <token>`.

```javascript
app.get('/api/empleados', keycloak.protect(), (req, res) => {
  res.json({ usuario: req.kauth.grant.access_token.content.preferred_username });
});
```

Desde otra app (o un cliente externo) llamar a la API enviando el token recibido tras el login. Esto modela el patrón de microservicios con autenticación delegada.

## Token introspection y revocación

Implementar un endpoint en una de las apps que llame al `introspection_endpoint` de Keycloak para validar tokens en tiempo real, útil cuando se necesita revocación inmediata.

## Logout por canal trasero (back-channel logout)

La PoC ya incluye una implementación mínima: cada cliente registra `backchannel.logout.url = http://host.docker.internal:<puerto>/backchannel-logout` y las apps validan el logout token contra el JWKS del realm (`app1/backchannel.js` y `app2/backchannel.js`). Para producción conviene reforzarlo con:

- Almacén distribuido de `sid` revocados (Redis) o destrucción directa de sesiones en el store distribuido.
- Rotación de claves JWKS y tolerancia de reloj explícita.
- URLs de back-channel por entorno (no `host.docker.internal`).
- Logs de auditoría de tokens de logout aceptados/rechazados.

## Personalización del tema de Keycloak

Cargar un tema customizado vía volumen Docker para que la pantalla de login muestre el branding de TechCorp:

```yaml
# docker-compose.yml
volumes:
  - ./keycloak-theme:/opt/keycloak/themes/techcorp
```

Y configurar el realm para usarlo: `Realm Settings → Themes → Login Theme: techcorp`.

## Migración a `openid-client`

Reemplazar `keycloak-connect` (deprecated) por la librería OIDC genérica `openid-client`:

- Más mantenida y estándar.
- Compatible con cualquier Identity Provider OIDC (no solo Keycloak).
- Requiere reescribir la integración con Express manualmente.

Esta migración es un buen ejercicio para entender el flujo OIDC sin la abstracción de `keycloak-connect`.
