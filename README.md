# 🔐 PoC Keycloak SSO - TechCorp

Una prueba de concepto funcional de **Single Sign-On (SSO)** con Keycloak, demostrando cómo centralizar la autenticación en múltiples aplicaciones sin pedir credenciales repetidas.

## 📋 Estructura del Proyecto

```
proyecto-keycloak/
├── docker-compose.yml          # Configuración de Keycloak
├── realm-export.json           # Realm "TechCorp" preconfigurado
├── app1/                       # Portal de RRHH (puerto 3000)
│   ├── package.json
│   └── server.js
├── app2/                       # Portal de Soporte IT (puerto 4000)
│   ├── package.json
│   └── server.js
└── README.md                   # Este archivo
```

## 🚀 Inicio Rápido

### 1️⃣ **Instalar dependencias**

```bash
# App 1 (Portal RRHH)
cd app1
pnpm install

# App 2 (Portal Soporte)
cd ../app2
pnpm install
```

### 2️⃣ **Levantar Keycloak en Docker**

Desde la **carpeta raíz** del proyecto:

```bash
docker-compose up -d
```

**Espera 30-45 segundos** a que Keycloak esté listo.

Verifica el estado:
```bash
docker-compose logs keycloak | grep "Listening"
```

### 3️⃣ **Iniciar las aplicaciones**

En **dos terminales diferentes**:

**Terminal 1 - App 1 (RRHH):**
```bash
cd app1
pnpm start
```

**Terminal 2 - App 2 (Soporte):**
```bash
cd app2
pnpm start
```

Deberías ver:
```
✓ App RRHH ejecutándose en http://localhost:3000
✓ App Soporte IT ejecutándose en http://localhost:4000
```

---

## 🎯 Cómo Demostrar el SSO (Efecto "Wow")

### **Escenario: Sin SSO (lo que pasaría sin esto)**
1. Login en App RRHH ✓
2. Ir a App Soporte → Te pide login de nuevo 😞

### **Con SSO (¡Esto es lo genial!)** ✅

**Pasos a ejecutar:**

1. **Abre tu navegador en:**
   - `http://localhost:3000` (Portal RRHH)

2. **Haz clic en "Iniciar Sesión"**
   - Usuario: `empleado1`
   - Contraseña: `1234`

3. **Se autentica en Keycloak y accedes al dashboard RRHH**

4. **Ahora, sin logout, abre en la MISMA sesión (misma ventana/cookie):**
   - `http://localhost:4000` (Portal Soporte)

5. **Haz clic en "Ver Mis Tickets"**

6. ✨ **¡YA ESTÁS AUTENTICADO!** Sin ingresar credenciales de nuevo.

### **Prueba Avanzada: Dos Navegadores**

Para mostrar que el token es compartido:

1. **Navegador 1:** Login en puerto 3000
2. **Navegador 2:** Accede a puerto 4000 → Te pedirá login
3. Haz login en navegador 2
4. Navega entre ambos → ambos mantienen sesión
5. Logout en uno → Logout en ambos (SSO logout)

---

## 🔐 Credenciales de Prueba

| Usuario | Contraseña | Rol |
|---------|-----------|-----|
| `empleado1` | `1234` | Usuario Normal |

### Acceso Admin a Keycloak

Si necesitas administrar Keycloak:

- **URL:** `http://localhost:8080`
- **Usuario:** `admin`
- **Contraseña:** `admin123`

**Dashboard Admin:** `http://localhost:8080/admin/master/console/`

---

## 📊 Arquitectura

```
┌─────────────────────────────────────────────────┐
│                  Keycloak SSO                   │
│            (http://localhost:8080)              │
│  - Realm: TechCorp                              │
│  - Usuarios centralizados                       │
│  - Gestión de sesiones compartidas              │
└────────────┬──────────────────────────┬─────────┘
             │                          │
      (auth redirect)            (auth redirect)
             │                          │
    ┌────────▼──────────┐    ┌────────▼──────────┐
    │   App 1 - RRHH    │    │ App 2 - Soporte   │
    │  :3000            │    │  :4000            │
    │  - Home (public)  │    │ - Home (public)   │
    │  - Dashboard (✓)  │    │ - Tickets (✓)     │
    └───────────────────┘    └───────────────────┘
    
    (✓) = Rutas protegidas por Keycloak
```

---

## 🛠️ Comandos Útiles

### Docker

```bash
# Ver logs de Keycloak
docker-compose logs keycloak -f

# Detener Keycloak
docker-compose down

# Limpiar todo (incluir volúmenes)
docker-compose down -v
```

### Node.js

```bash
# Ejecutar con nodemon (si está instalado)
pnpm add -g nodemon
nodemon app1/server.js &
nodemon app2/server.js

# Matar proceso por puerto
netstat -ano | findstr :3000  # Windows
kill -9 <PID>
```

---

## 🔧 Configuración de Keycloak en las Apps

Cada aplicación está configurada con:

```javascript
const keycloakConfig = {
  clientId: 'app-rrhh' // o 'app-soporte'
  bearerOnly: false,
  serverUrl: 'http://localhost:8080',
  realm: 'TechCorp',
  credentials: { secret: 'app-rrhh-secret' } // o 'app-soporte-secret'
};
```

**Realm Export:** `realm-export.json` contiene:
- ✓ Realm "TechCorp"
- ✓ 2 Clientes configurados
- ✓ 1 Usuario de prueba
- ✓ Configuración de URLs de redirección

---

## 🐛 Troubleshooting

### ❌ "Connection refused" en puerto 8080

```bash
# Keycloak aún se está iniciando. Espera 30-45 segundos
docker-compose logs keycloak
```

### ❌ Las apps no encuentran Keycloak

Asegúrate de que:
1. Docker está corriendo: `docker ps`
2. El contenedor de Keycloak está activo: `docker-compose ps`
3. Espera a que esté completamente listo

### ❌ "Cannot GET /logout"

Es normal. El logout redirige a home. Si ves un error 404, recarga manualmente el navegador.

### ❌ Puerto ya en uso

```bash
# Windows
netstat -ano | findstr :3000
taskkill /PID <PID> /F

# Linux/Mac
lsof -i :3000
kill -9 <PID>
```

---

## 📚 Conceptos Clave del SSO

1. **Token JWT:** Keycloak emite un token que valida tu identidad
2. **Sesión Compartida:** Las cookies de sesión se comparten entre apps del mismo dominio
3. **Realm:** Espacio de names aislado (aquí: "TechCorp")
4. **Client:** Aplicación registrada en Keycloak (aquí: "app-rrhh" y "app-soporte")
5. **Logout Centralizado:** Cerrar sesión en una app cierra sesión en todas

---

## 🎓 Casos de Uso Real

- **Empresas con múltiples portales:** RRHH, Finanzas, Soporte, etc.
- **Reducir phishing:** Un único punto de login centralizado
- **Auditoría:** Registro centralizado de accesos
- **Cumplimiento normativo:** GDPR, SOC 2, etc.

---

## 📝 Notas

- **No uses en producción:** Esta PoC es educativa. Para producción:
  - Usa HTTPS
  - Configura CORS correctamente
  - Usa una base de datos persistente (no MemoryStore)
  - Implementa logs y auditoría
  - Revisa políticas de cookies y CSRF

---

## 🤝 Próximos Pasos

Si quieres expandir esta PoC:

1. **Agregar roles/permisos:** Diferentes usuarios con diferentes accesos
2. **API Backend:** Servicios REST protegidos con Keycloak
3. **Persistencia:** Cambiar MemoryStore a Redis o BD
4. **2FA:** Autenticación de dos factores
5. **Social Login:** Integración con Google, GitHub, etc.

---

**Made with ❤️ para demostrar el poder del SSO**

¿Preguntas? Revisa los logs de Docker o las consolas de Node.js para más detalles.
