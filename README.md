# TechCorp SSO Demo · Keycloak + Express

Prueba de concepto del flujo Single Sign-On entre dos aplicaciones Express independientes, utilizando Keycloak como Identity Provider centralizado.

## Stack

| Componente | Puerto | Descripción |
|---|---|---|
| Keycloak | `8080` | Identity Provider (Docker, realm `TechCorp`) |
| Portal RRHH | `3000` | Aplicación Express + `keycloak-connect` |
| Soporte IT | `4000` | Aplicación Express + `keycloak-connect` |

## Requisitos

- Node.js 18+
- pnpm
- Docker y Docker Compose

## Instalación y arranque

```bash
# 1. Instalar dependencias (raíz + ambos workspaces)
pnpm install

# 2. Levantar Keycloak (importa el realm automáticamente)
pnpm kc:up

# 3. Esperar a que Keycloak esté listo
pnpm kc:logs    # confirmar mensaje "Listening on: http://0.0.0.0:8080"

# 4. Arrancar ambas aplicaciones en paralelo
pnpm dev
```

Una vez levantado, acceder a `http://localhost:3000` para iniciar el flujo.

## Credenciales

| Sistema | Usuario | Contraseña |
|---|---|---|
| Realm TechCorp | `empleado1` | `1234` |
| Admin Keycloak ([:8080/admin](http://localhost:8080/admin)) | `admin` | `admin123` |

## Scripts disponibles

```bash
pnpm install         # Instala todas las dependencias
pnpm dev             # Levanta App RRHH + Soporte IT en paralelo
pnpm app1            # Solo Portal RRHH
pnpm app2            # Solo Soporte IT
pnpm kc:up           # Levanta Keycloak
pnpm kc:down         # Detiene Keycloak
pnpm kc:logs         # Sigue los logs de Keycloak
pnpm kc:reset        # Reinicia Keycloak con estado limpio
```

## Estructura

```
techcorp-sso-demo/
├── docker-compose.yml        # Servicio Keycloak
├── realm-export.json         # Realm con clientes y usuarios pre-cargados
├── package.json              # Scripts raíz (pnpm workspaces)
├── pnpm-workspace.yaml       # Definición de workspaces
├── app1/                     # Portal RRHH (puerto 3000)
├── app2/                     # Soporte IT (puerto 4000)
└── docs/                     # Documentación complementaria
```

## Documentación

Documentación detallada en el directorio [`docs/`](docs/README.md):

- [Arquitectura](docs/architecture.md) — componentes, flujo OIDC y conceptos clave
- [Flujo de demostración](docs/demo-flow.md) — escenarios de prueba y validación
- [Troubleshooting](docs/troubleshooting.md) — errores comunes y soluciones
- [Consideraciones para producción](docs/production-notes.md) — aspectos a reforzar para uso real
- [Extensiones sugeridas](docs/extending.md) — ampliaciones (roles, 2FA, APIs, login social)

## Notas

Esta PoC está optimizada para mostrar el flujo SSO de forma clara y no es apta para entornos productivos sin modificaciones. Ver [docs/production-notes.md](docs/production-notes.md) para los aspectos a reforzar.
