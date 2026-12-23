# Troubleshooting

Errores comunes y su resolución durante el desarrollo y ejecución de la PoC.

## Keycloak

### El contenedor tarda mucho en estar listo

La primera ejecución importa el realm. Puede tardar **30 a 60 segundos**. La forma recomendada de esperar es:

```bash
pnpm kc:wait
```

El script sondea `http://localhost:8080/realms/TechCorp/.well-known/openid-configuration` hasta que responde 200 (timeout configurable con `KEYCLOAK_WAIT_TIMEOUT_MS`). Para ver logs en vivo:

```bash
pnpm kc:logs
```

El contenedor está listo cuando aparece la línea:

```
Listening on: http://0.0.0.0:8080
```

### "Connection refused" al acceder a rutas protegidas

Causa más común: las aplicaciones Express iniciaron antes de que Keycloak terminara de arrancar.

Solución:

```bash
pnpm kc:wait              # esperar readiness
# luego, en otra terminal
pnpm dev
```

Si Keycloak se cae **después** de iniciar, las apps no se rompen: `/readyz` responde 503 y las rutas protegidas muestran la página de degradación controlada. Al volver Keycloak, la página reintenta automáticamente.

### El realm no se importó correctamente

Si al acceder a `localhost:8080/admin` no encuentras el realm `TechCorp` en el dropdown superior izquierdo:

```bash
pnpm kc:reset
```

Esto detiene Keycloak, borra el volumen y reimporta el realm desde `realm-export.json`.

### El Single Logout no invalida la sesión de la otra app

Keycloak debe poder alcanzar `POST /backchannel-logout` en cada app. En `docker-compose.yml`, las URLs del realm usan `http://host.docker.internal:3000/backchannel-logout` y `:4000`, y el servicio Keycloak declara:

```yaml
extra_hosts:
  - "host.docker.internal:host-gateway"
```

Verifica:

1. Que las apps escuchan en todas las interfaces (por defecto `app.listen(port)` lo hace).
2. Que el firewall local permite conexiones desde el bridge de Docker hacia los puertos 3000/4000.
3. Que si cambias de puertos (`PORT=3100`), también actualizas `realm-export.json` y reimportas con `pnpm kc:reset`.
4. En los logs de Keycloak debe aparecer cualquier error de envío del back-channel logout.

> Nota: en algunos Linux con firewall estricto, Docker no puede alcanzar el host por el gateway del bridge. En ese caso, para pruebas locales puedes ejecutar Keycloak con red host o permitir el tráfico al gateway. En CI se usa el mismo esquema `host-gateway`.

### Puerto 8080 ocupado

```bash
# Linux/Mac
lsof -i :8080
kill -9 <PID>
```

```powershell
# Windows
netstat -ano | findstr :8080
taskkill /PID <PID> /F
```

## Aplicaciones Express

### El navegador queda atrapado en un bucle de redirección

Causas posibles:

- El `redirect_uri` configurado en el cliente de Keycloak no coincide con el `localhost:PORT/*` real. Revisar `realm-export.json` y la URL desde la que se accede al app.
- Cookies corruptas. Limpiar cookies de `localhost` o usar ventana incógnita.
- El reloj del sistema está desfasado y los tokens se consideran expirados/no válidos.

### "Invalid redirect_uri"

Keycloak devuelve este error si el `redirect_uri` enviado por el cliente no está en la lista permitida del realm. Verificar que en `realm-export.json` exista el patrón:

```json
"redirectUris": [
  "http://localhost:3000/*"
]
```

Si ejecutas las apps en puertos alternativos (`PORT=3100`), debes ajustar el realm y reimportarlo; el realm por defecto solo autoriza 3000/4000.

### "Sesión rara" tras logout

`MemoryStore` (la sesión Express) y la sesión de Keycloak son independientes. Si quedan inconsistencias:

1. Detener las apps (`Ctrl+C` en la terminal de `pnpm dev`).
2. Limpiar cookies del navegador para `localhost`.
3. Reiniciar: `pnpm dev`.

### Puertos 3000 o 4000 ocupados

```powershell
netstat -ano | findstr :3000
taskkill /PID <PID> /F
```

```bash
# Linux/Mac
lsof -i :3000
lsof -i :4000
```

También puedes arrancar con `PORT=3100` y `OTHER_APP_URL=http://localhost:4100` (y ajustar el realm de prueba) para no tocar los puertos originales.

### Página "Keycloak no está disponible" (HTTP 503)

Es el comportamiento esperado de degradación controlada cuando el IdP no responde. Verifica `/readyz`:

```bash
curl -i http://localhost:3000/readyz
```

Si también falla cuando Keycloak sí está arriba, revisa `KEYCLOAK_URL` en el entorno de la app. La página se recupera sola cuando `/readyz` vuelve a 200.

## pnpm / Node

### "Cannot find module 'keycloak-connect'"

Las dependencias no se instalaron. Desde la raíz del proyecto:

```bash
pnpm install
```

Este comando instala los tres workspaces (`raíz`, `app1`, `app2`) en una sola invocación. No debe haber `pnpm-lock.yaml` ni `pnpm-workspace.yaml` dentro de `app1/` o `app2/`.

### Warning de `keycloak-connect` deprecated

`keycloak-connect` aparece como deprecado por su mantenedor original, pero **sigue funcionando** (la PoC usa `26.1.1` compatible con Keycloak `26.8.4`) y es el camino más simple para una PoC. Para producción se recomienda migrar a una librería OIDC genérica (`openid-client`, `passport-openidconnect`, etc.).

### Error `ERR_PNPM_IGNORED_BUILDS: chromedriver`

`keycloak-connect` declara `chromedriver` como dependencia opcional. El workspace lo bloquea explícitamente con `allowBuilds: chromedriver: false` en `pnpm-workspace.yaml` para no descargar un binario innecesario. Si editas ese archivo, no elimines esa entrada.

### `concurrently` no se encuentra al ejecutar `pnpm dev`

Verificar que la raíz tenga `node_modules`:

```bash
pnpm install
ls node_modules/concurrently
```

## Tests y Playwright

### `playwright test` falla con "Executable doesn't exist"

Instalar el navegador:

```bash
pnpm exec playwright install chromium
# En Linux mínimo (CI):
pnpm exec playwright install --with-deps chromium
```

### Los tests E2E no ven Keycloak

```bash
pnpm kc:up
pnpm kc:wait
pnpm test:e2e
```

### El test de resiliencia no puede detener Keycloak

Requiere el CLI de `docker` en el `PATH` y permisos para gestionar el contenedor `keycloak-sso` (o el nombre en `E2E_KEYCLOAK_CONTAINER`). Si el contenedor no existe, el test falla; levántalo primero con `pnpm kc:up`.

### El test de Single Logout falla solo en mi máquina Linux

Revisa la sección de back-channel logout más arriba: Docker debe poder alcanzar `host.docker.internal:3000/4000`. Si tu firewall lo bloquea, el logout local funciona pero la app hermana conserva su token hasta expirar.

## Docker

### "Docker daemon not running"

Iniciar Docker Desktop o el servicio de Docker antes de ejecutar `pnpm kc:up`.

### El cambio en `realm-export.json` no se refleja

Keycloak solo importa el realm en la **primera ejecución** o si el almacenamiento está vacío. Para forzar reimportación:

```bash
pnpm kc:reset
```

## Diagnóstico general

Para inspeccionar el estado completo del entorno:

```bash
docker compose ps                     # ¿Está corriendo Keycloak?
docker compose logs keycloak          # ¿Hay errores en Keycloak?
curl http://localhost:8080/realms/TechCorp/.well-known/openid-configuration
curl http://localhost:3000/healthz
curl http://localhost:3000/readyz
curl http://localhost:4000/healthz
curl http://localhost:4000/readyz
```
