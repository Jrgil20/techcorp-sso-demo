# Troubleshooting

Errores comunes y su resolución durante el desarrollo y ejecución de la PoC.

## Keycloak

### El contenedor tarda mucho en estar listo

La primera ejecución descarga la imagen e importa el realm. Puede tardar **30 a 60 segundos**. Para verificar:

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
pnpm kc:logs              # esperar a "Listening on"
# luego, en otra terminal
pnpm dev
```

### El realm no se importó correctamente

Si al acceder a `localhost:8080/admin` no encuentras el realm `TechCorp` en el dropdown superior izquierdo:

```bash
pnpm kc:reset
```

Esto detiene Keycloak, borra el volumen y reimporta el realm desde `realm-export.json`.

### Puerto 8080 ocupado

```powershell
# Windows
netstat -ano | findstr :8080
taskkill /PID <PID> /F
```

```bash
# Linux/Mac
lsof -i :8080
kill -9 <PID>
```

## Aplicaciones Express

### El navegador queda atrapado en un bucle de redirección

Causas posibles:

- El `redirect_uri` configurado en el cliente de Keycloak no coincide con el `localhost:PORT/*` real. Revisar `realm-export.json` y la URL desde la que se accede al app.
- Cookies corruptas. Limpiar cookies de `localhost` o usar ventana incógnito.

### "Invalid redirect_uri"

Keycloak devuelve este error si el `redirect_uri` enviado por el cliente no está en la lista permitida del realm. Verificar que en `realm-export.json` exista el patrón:

```json
"redirectUris": [
  "http://localhost:3000/*"
]
```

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

## pnpm / Node

### "Cannot find module 'keycloak-connect'"

Las dependencias no se instalaron. Desde la raíz del proyecto:

```bash
pnpm install
```

Este comando instala los tres workspaces (`raíz`, `app1`, `app2`) en una sola invocación.

### Warning de `keycloak-connect` deprecated

`keycloak-connect` aparece como deprecado por su mantenedor original, pero **sigue funcionando** y es el camino más simple para una PoC. Para producción se recomienda migrar a una librería OIDC genérica (`openid-client`, `passport-openidconnect`, etc.).

### `concurrently` no se encuentra al ejecutar `pnpm dev`

Verificar que la raíz tenga `node_modules`:

```bash
pnpm install
ls node_modules/concurrently
```

## Docker

### "Docker daemon not running"

Iniciar Docker Desktop antes de ejecutar `pnpm kc:up`.

### El cambio en `realm-export.json` no se refleja

Keycloak solo importa el realm en la **primera ejecución** o si el volumen está vacío. Para forzar reimportación:

```bash
pnpm kc:reset
```

## Diagnóstico general

Para inspeccionar el estado completo del entorno:

```bash
docker ps                        # ¿Está corriendo Keycloak?
docker-compose logs keycloak     # ¿Hay errores en Keycloak?
curl http://localhost:8080       # ¿Responde el IdP?
curl http://localhost:3000       # ¿Responde App 1?
curl http://localhost:4000       # ¿Responde App 2?
```
