const express = require('express');
const session = require('express-session');
const Keycloak = require('keycloak-connect');

const app = express();
const port = 4000;

// Configuración de sesión
const memoryStore = new session.MemoryStore();

app.use(
  session({
    secret: 'app-soporte-secret-session',
    resave: false,
    saveUninitialized: true,
    store: memoryStore,
    cookie: { httpOnly: true, secure: false, maxAge: 1800000 }
  })
);

// Configuración de Keycloak
const keycloakConfig = {
  clientId: 'app-soporte',
  bearerOnly: false,
  serverUrl: 'http://localhost:8080',
  realm: 'TechCorp',
  credentials: {
    secret: 'app-soporte-secret'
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
      <title>Portal de Soporte IT - TechCorp</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 40px; }
        h1 { color: #333; }
        .container { max-width: 600px; }
        .btn {
          padding: 10px 20px;
          margin: 5px 0;
          background: #ffc107;
          color: #333;
          text-decoration: none;
          border-radius: 5px;
          display: inline-block;
          font-weight: bold;
        }
        .btn:hover { background: #e0a800; }
        .btn-logout { background: #dc3545; color: white; }
        .btn-logout:hover { background: #c82333; }
        .info { background: #fff3cd; padding: 10px; border-left: 4px solid #ffc107; margin: 10px 0; }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>🛠️ Portal de Soporte IT - TechCorp</h1>
        <p>Sistema de gestión de tickets y soporte técnico empresarial.</p>
  `;

  if (isAuthenticated) {
    const userData = req.kauth.grant.access_token.content;
    content += `
      <div class="info">
        <p><strong>✓ Sesión activa (SSO)</strong></p>
        <p>Usuario: <strong>${userData.preferred_username || userData.email}</strong></p>
      </div>
      <a href="/tickets" class="btn">Ver Mis Tickets</a><br/>
      <a href="/logout" class="btn btn-logout">Cerrar Sesión</a>
    `;
  } else {
    content += `
      <div class="info">
        <p>Para acceder al sistema de tickets debes autenticarte.</p>
      </div>
      <a href="/tickets" class="btn">Iniciar Sesión con SSO</a>
    `;
  }

  content += `
      </div>
    </body>
    </html>
  `;
  res.send(content);
});

// Ruta protegida: tickets
app.get('/tickets', keycloak.protect(), (req, res) => {
  const userData = req.kauth.grant.access_token.content;
  const content = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Sistema de Tickets</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 40px; }
        h1 { color: #ff9800; }
        .tickets-area { background: #fff8e1; padding: 20px; border-radius: 5px; }
        .user-info { background: white; padding: 15px; border: 1px solid #ddd; border-radius: 5px; margin: 20px 0; }
        .ticket { background: white; padding: 15px; margin: 10px 0; border: 1px solid #ddd; border-radius: 5px; }
        .btn {
          padding: 10px 20px;
          background: #ffc107;
          color: #333;
          text-decoration: none;
          border-radius: 5px;
          display: inline-block;
          margin: 5px 0;
          font-weight: bold;
        }
        .btn:hover { background: #e0a800; }
        .btn-danger { background: #dc3545; color: white; }
        .btn-danger:hover { background: #c82333; }
        .sso-badge {
          background: #4caf50;
          color: white;
          padding: 5px 10px;
          border-radius: 3px;
          font-size: 12px;
        }
      </style>
    </head>
    <body>
      <h1>🎫 Sistema de Tickets - Soporte IT</h1>

      <div class="user-info">
        <p><strong>Usuario Autenticado:</strong> ${userData.preferred_username}</p>
        <p><strong>Email:</strong> ${userData.email}</p>
        <span class="sso-badge">🔐 Autenticado via SSO Keycloak</span>
      </div>

      <div class="tickets-area">
        <h2>Tus Tickets Abiertos</h2>

        <div class="ticket">
          <strong>TICKET-001:</strong> Problema con acceso a red WiFi
          <p>Estado: En progreso</p>
        </div>

        <div class="ticket">
          <strong>TICKET-002:</strong> Solicitud de software
          <p>Estado: Abierto</p>
        </div>

        <div class="ticket">
          <strong>TICKET-003:</strong> Reseteo de contraseña
          <p>Estado: Resuelto</p>
        </div>
      </div>

      <h3>🎯 ¿Cómo demostrar el SSO?</h3>
      <ol>
        <li>Abre otro navegador o pestaña incógnito</li>
        <li>Accede a <strong>http://localhost:3000</strong> (Portal RRHH)</li>
        <li>Inicia sesión con: <code>empleado1 / 1234</code></li>
        <li>Vuelve a esta pestaña (port 4000) y recarga la página</li>
        <li>Verás que <strong>ya estás autenticado</strong> sin introducir credenciales nuevas</li>
      </ol>

      <a href="/" class="btn">Volver al Home</a>
      <a href="/logout" class="btn btn-danger">Cerrar Sesión (en ambas apps)</a>
    </body>
    </html>
  `;
  res.send(content);
});

// Ruta de logout
app.get('/logout', keycloak.logout({ redirectUri: 'http://localhost:4000' }));

app.listen(port, () => {
  console.log(`\n✓ App Soporte IT ejecutándose en http://localhost:${port}`);
  console.log(`  - Home: http://localhost:${port}`);
  console.log(`  - Tickets: http://localhost:${port}/tickets`);
});
