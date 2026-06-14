const express = require('express');
const session = require('express-session');
const Keycloak = require('keycloak-connect');

const app = express();
const port = 3000;

// Configuración de sesión
const memoryStore = new session.MemoryStore();

app.use(
  session({
    secret: 'app-rrhh-secret-session',
    resave: false,
    saveUninitialized: true,
    store: memoryStore,
    cookie: { httpOnly: true, secure: false, maxAge: 1800000 }
  })
);

// Configuración de Keycloak
const keycloakConfig = {
  clientId: 'app-rrhh',
  bearerOnly: false,
  serverUrl: 'http://localhost:8080',
  realm: 'TechCorp',
  credentials: {
    secret: 'app-rrhh-secret'
  }
};

const keycloak = new Keycloak({ store: memoryStore }, keycloakConfig);

app.use(keycloak.middleware());

// Ruta pública: home
app.get('/', (req, res) => {
  const isAuthenticated = req.kauth && req.kauth.grant;
  let content = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Portal de RRHH - TechCorp</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 40px; }
        h1 { color: #333; }
        .container { max-width: 600px; }
        .btn {
          padding: 10px 20px;
          margin: 5px 0;
          background: #007bff;
          color: white;
          text-decoration: none;
          border-radius: 5px;
          display: inline-block;
        }
        .btn:hover { background: #0056b3; }
        .btn-logout { background: #dc3545; }
        .btn-logout:hover { background: #c82333; }
        .info { background: #e7f3ff; padding: 10px; border-left: 4px solid #007bff; margin: 10px 0; }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>🏢 Portal de RRHH - TechCorp</h1>
        <p>Bienvenido al sistema centralizado de gestión de recursos humanos.</p>
  `;

  if (isAuthenticated) {
    const userData = req.kauth.grant.access_token.content;
    content += `
      <div class="info">
        <p><strong>✓ Sesión activa</strong></p>
        <p>Usuario: <strong>${userData.preferred_username || userData.email}</strong></p>
      </div>
      <a href="/dashboard" class="btn">Acceder al Dashboard</a><br/>
      <a href="/logout" class="btn btn-logout">Cerrar Sesión</a>
    `;
  } else {
    content += `
      <div class="info">
        <p>Para acceder al dashboard debes autenticarte.</p>
      </div>
      <a href="/dashboard" class="btn">Iniciar Sesión con SSO</a>
    `;
  }

  content += `
      </div>
    </body>
    </html>
  `;
  res.send(content);
});

// Ruta protegida: dashboard
app.get('/dashboard', keycloak.protect(), (req, res) => {
  const userData = req.kauth.grant.access_token.content;
  const content = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Dashboard RRHH</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 40px; }
        h1 { color: #28a745; }
        .dashboard { background: #f0f9f6; padding: 20px; border-radius: 5px; }
        .user-info { background: white; padding: 15px; border: 1px solid #ddd; border-radius: 5px; margin: 20px 0; }
        .btn {
          padding: 10px 20px;
          background: #007bff;
          color: white;
          text-decoration: none;
          border-radius: 5px;
          display: inline-block;
          margin: 5px 0;
        }
        .btn:hover { background: #0056b3; }
        .btn-danger { background: #dc3545; }
        .btn-danger:hover { background: #c82333; }
      </style>
    </head>
    <body>
      <h1>✅ Dashboard - RRHH</h1>
      <p>Este es un área protegida. Solo usuarios autenticados pueden acceder.</p>

      <div class="dashboard">
        <h2>Información del Usuario</h2>
        <div class="user-info">
          <p><strong>Usuario:</strong> ${userData.preferred_username}</p>
          <p><strong>Email:</strong> ${userData.email}</p>
          <p><strong>Nombre Completo:</strong> ${userData.name}</p>
        </div>

        <h2>Funcionalidades Disponibles</h2>
        <ul>
          <li>Gestión de nóminas</li>
          <li>Evaluación de desempeño</li>
          <li>Solicitudes de permiso</li>
        </ul>
      </div>

      <p><strong>🔐 Ahora prueba acceder a la App de Soporte en puerto 4000</strong></p>
      <p>Deberías estar ya autenticado en el SSO. ¡Este es el "efecto Wow" del SSO!</p>

      <a href="/" class="btn">Volver al Home</a>
      <a href="/logout" class="btn btn-danger">Cerrar Sesión</a>
    </body>
    </html>
  `;
  res.send(content);
});

// Ruta de logout
app.get('/logout', keycloak.logout({ redirectUri: 'http://localhost:3000' }));

app.listen(port, () => {
  console.log(`\n✓ App RRHH ejecutándose en http://localhost:${port}`);
  console.log(`  - Home: http://localhost:${port}`);
  console.log(`  - Dashboard: http://localhost:${port}/dashboard`);
});
