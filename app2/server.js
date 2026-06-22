const express = require('express');
const session = require('express-session');
const Keycloak = require('keycloak-connect');

const app = express();
const port = 4000;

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

const sharedStyles = `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
    background: linear-gradient(135deg, #fa709a 0%, #fee140 100%);
    min-height: 100vh;
    color: #2d3748;
    line-height: 1.6;
  }
  .navbar {
    background: rgba(255,255,255,0.95);
    backdrop-filter: blur(10px);
    padding: 16px 32px;
    box-shadow: 0 2px 12px rgba(0,0,0,0.08);
    display: flex;
    justify-content: space-between;
    align-items: center;
    position: sticky;
    top: 0;
    z-index: 100;
  }
  .navbar-brand {
    font-size: 20px;
    font-weight: 700;
    color: #c05621;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .navbar-links { display: flex; gap: 12px; align-items: center; }
  .nav-link {
    padding: 8px 16px;
    color: #4a5568;
    text-decoration: none;
    border-radius: 6px;
    transition: all 0.2s;
    font-weight: 500;
    font-size: 14px;
  }
  .nav-link:hover { background: #edf2f7; color: #2d3748; }
  .nav-link.external {
    background: #ebf4ff;
    color: #4c51bf;
    border: 1px solid #a3bffa;
  }
  .nav-link.external:hover { background: #4c51bf; color: white; }
  .container { max-width: 900px; margin: 40px auto; padding: 0 20px; }
  .card {
    background: white;
    border-radius: 16px;
    padding: 40px;
    box-shadow: 0 10px 40px rgba(0,0,0,0.1);
    margin-bottom: 24px;
  }
  .hero h1 {
    font-size: 36px;
    color: #2d3748;
    margin-bottom: 12px;
    font-weight: 700;
  }
  .hero p { color: #718096; font-size: 17px; margin-bottom: 24px; }
  .status-banner {
    padding: 16px 20px;
    border-radius: 10px;
    margin: 20px 0;
    display: flex;
    align-items: center;
    gap: 12px;
    font-weight: 500;
  }
  .status-banner.success {
    background: linear-gradient(135deg, #48bb78 0%, #38a169 100%);
    color: white;
  }
  .status-banner.warning {
    background: linear-gradient(135deg, #ed8936 0%, #dd6b20 100%);
    color: white;
  }
  .status-banner.wow {
    background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
    color: white;
    animation: pulse 2s infinite;
  }
  @keyframes pulse {
    0%, 100% { box-shadow: 0 0 0 0 rgba(245, 87, 108, 0.4); }
    50% { box-shadow: 0 0 0 12px rgba(245, 87, 108, 0); }
  }
  .btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 12px 24px;
    background: linear-gradient(135deg, #fa709a 0%, #fee140 100%);
    color: #2d3748;
    text-decoration: none;
    border-radius: 8px;
    font-weight: 600;
    font-size: 15px;
    transition: all 0.2s;
    box-shadow: 0 4px 12px rgba(250, 112, 154, 0.3);
    border: none;
    cursor: pointer;
  }
  .btn:hover { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(250, 112, 154, 0.4); }
  .btn-secondary {
    background: white;
    color: #c05621;
    border: 2px solid #c05621;
    box-shadow: none;
  }
  .btn-secondary:hover { background: #c05621; color: white; }
  .btn-danger {
    background: linear-gradient(135deg, #f56565 0%, #c53030 100%);
    color: white;
    box-shadow: 0 4px 12px rgba(245, 101, 101, 0.3);
  }
  .btn-primary-alt {
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    box-shadow: 0 4px 12px rgba(102, 126, 234, 0.3);
  }
  .btn-group { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 20px; }
  .user-card {
    background: linear-gradient(135deg, #fef5e7 0%, #fef0c7 100%);
    border-radius: 12px;
    padding: 24px;
    margin: 20px 0;
    border-left: 4px solid #c05621;
  }
  .user-info-row {
    display: flex;
    justify-content: space-between;
    padding: 8px 0;
    border-bottom: 1px solid #fed7aa;
  }
  .user-info-row:last-child { border-bottom: none; }
  .user-info-label { color: #718096; font-weight: 500; }
  .user-info-value { color: #2d3748; font-weight: 600; }
  .badge {
    display: inline-block;
    padding: 4px 10px;
    border-radius: 20px;
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .badge-sso { background: #c6f6d5; color: #22543d; }
  .badge-realm { background: #fed7aa; color: #c05621; }
  .ticket-list { margin: 20px 0; }
  .ticket {
    background: white;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 16px 20px;
    margin: 12px 0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    transition: all 0.2s;
  }
  .ticket:hover { box-shadow: 0 4px 12px rgba(0,0,0,0.06); border-color: #fa709a; }
  .ticket-meta { display: flex; flex-direction: column; gap: 4px; }
  .ticket-id { font-size: 12px; color: #718096; font-weight: 600; }
  .ticket-title { font-weight: 600; color: #2d3748; }
  .ticket-status {
    padding: 4px 12px;
    border-radius: 20px;
    font-size: 12px;
    font-weight: 600;
  }
  .ticket-status.open { background: #fed7aa; color: #c05621; }
  .ticket-status.progress { background: #bee3f8; color: #2c5282; }
  .ticket-status.resolved { background: #c6f6d5; color: #22543d; }
  .demo-steps {
    background: #fff5f5;
    border-radius: 12px;
    padding: 24px;
    margin: 24px 0;
    border-left: 4px solid #fa709a;
  }
  .demo-steps h3 { color: #c53030; margin-bottom: 12px; }
  .demo-steps ol { padding-left: 24px; color: #c53030; }
  .demo-steps li { margin: 8px 0; }
  code {
    background: #2d3748;
    color: #f7fafc;
    padding: 2px 8px;
    border-radius: 4px;
    font-family: 'Courier New', monospace;
    font-size: 13px;
  }
  .session-info {
    font-size: 12px;
    color: #718096;
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid #e2e8f0;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
    gap: 16px;
    margin: 20px 0;
  }
  .feature-card {
    background: #fff5f5;
    padding: 20px;
    border-radius: 10px;
    border: 1px solid #fed7d7;
    transition: all 0.2s;
  }
  .feature-card:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
  .feature-card .icon { font-size: 28px; margin-bottom: 8px; }
  .feature-card h3 { font-size: 16px; color: #2d3748; margin-bottom: 4px; }
  .feature-card p { font-size: 13px; color: #718096; }
`;

const renderNavbar = (isAuth, username) => `
  <nav class="navbar">
    <div class="navbar-brand">🎫 Soporte IT · TechCorp</div>
    <div class="navbar-links">
      <a href="http://localhost:3000" class="nav-link external">🏢 Ir a RRHH (:3000)</a>
      ${isAuth
        ? `<a href="/logout" class="nav-link" style="background:#fed7d7;color:#c53030;">Salir (${username})</a>`
        : ''}
    </div>
  </nav>
`;

app.get('/', (req, res) => {
  const isAuthenticated = req.kauth && req.kauth.grant;
  const userData = isAuthenticated ? req.kauth.grant.access_token.content : null;

  let body;
  if (isAuthenticated) {
    body = `
      <div class="status-banner wow">
        <span style="font-size:24px;">✨</span>
        <div>
          <strong>¡SSO en acción!</strong><br/>
          <span style="font-size:14px;opacity:0.95;">Tu sesión de RRHH se reconoció automáticamente como ${userData.preferred_username}</span>
        </div>
      </div>
      <div class="btn-group">
        <a href="/tickets" class="btn">🎫 Ver mis tickets</a>
      </div>
    `;
  } else {
    body = `
      <div class="status-banner warning">
        <span style="font-size:24px;">🔒</span>
        <div>
          <strong>No autenticado</strong><br/>
          <span style="font-size:14px;opacity:0.95;">Si ya tienes sesión en otra app del realm, se reconocerá automáticamente</span>
        </div>
      </div>
      <div class="btn-group">
        <a href="/tickets" class="btn">🔐 Iniciar sesión y ver tickets</a>
      </div>
    `;
  }

  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Soporte IT · TechCorp</title>
      <meta charset="utf-8"/>
      <style>${sharedStyles}</style>
    </head>
    <body>
      ${renderNavbar(isAuthenticated, userData ? userData.preferred_username : '')}
      <div class="container">
        <div class="card hero">
          <span class="badge badge-realm">Realm: TechCorp</span>
          <h1 style="margin-top:12px;">🛠️ Portal de Soporte IT</h1>
          <p>Gestión de incidencias, tickets y solicitudes técnicas para empleados.</p>
          ${body}
        </div>

        <div class="card">
          <h2 style="margin-bottom:16px;color:#2d3748;">Aplicación independiente, misma identidad</h2>
          <p style="color:#4a5568;margin-bottom:16px;">
            Esta es una <strong>aplicación completamente separada</strong> de la del portal de RRHH. No comparten base de datos,
            no comparten sesiones HTTP, no se conocen entre sí. Lo único que comparten es <strong>el Identity Provider (Keycloak)</strong>.
          </p>
          <div class="grid">
            <div class="feature-card">
              <div class="icon">🏢</div>
              <h3>Portal RRHH</h3>
              <p>App hermana · Puerto 3000</p>
            </div>
            <div class="feature-card">
              <div class="icon">🎫</div>
              <h3>Soporte IT</h3>
              <p>Esta app · Puerto 4000</p>
            </div>
            <div class="feature-card">
              <div class="icon">🔐</div>
              <h3>Keycloak</h3>
              <p>Identity Provider · :8080</p>
            </div>
          </div>
        </div>
      </div>
    </body>
    </html>
  `);
});

app.get('/tickets', keycloak.protect(), (req, res) => {
  const userData = req.kauth.grant.access_token.content;
  const tokenExp = new Date(userData.exp * 1000).toLocaleTimeString();
  const tokenIat = new Date(userData.iat * 1000).toLocaleTimeString();

  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Tickets · Soporte IT</title>
      <meta charset="utf-8"/>
      <style>${sharedStyles}</style>
    </head>
    <body>
      ${renderNavbar(true, userData.preferred_username)}
      <div class="container">
        <div class="card">
          <div class="status-banner wow">
            <span style="font-size:24px;">✨</span>
            <div>
              <strong>¡Esto es SSO funcionando!</strong><br/>
              <span style="font-size:14px;opacity:0.95;">
                ${userData.preferred_username}, tu sesión se reconoció sin necesidad de ingresar credenciales otra vez.
              </span>
            </div>
          </div>

          <h2 style="margin:20px 0 12px;">📋 Información de tu Sesión</h2>

          <div class="user-card">
            <div class="user-info-row">
              <span class="user-info-label">Usuario</span>
              <span class="user-info-value">${userData.preferred_username}</span>
            </div>
            <div class="user-info-row">
              <span class="user-info-label">Email</span>
              <span class="user-info-value">${userData.email || 'N/A'}</span>
            </div>
            <div class="user-info-row">
              <span class="user-info-label">Realm</span>
              <span class="user-info-value">${userData.iss.split('/').pop()}</span>
            </div>
            <div class="user-info-row">
              <span class="user-info-label">Cliente (Client ID)</span>
              <span class="user-info-value">${userData.azp}</span>
            </div>
            <div class="user-info-row">
              <span class="user-info-label">Token emitido</span>
              <span class="user-info-value">${tokenIat}</span>
            </div>
            <div class="user-info-row">
              <span class="user-info-label">Token expira</span>
              <span class="user-info-value">${tokenExp}</span>
            </div>
          </div>

          <h2 style="margin:24px 0 12px;">🎫 Tus Tickets</h2>
          <div class="ticket-list">
            <div class="ticket">
              <div class="ticket-meta">
                <span class="ticket-id">TKT-001</span>
                <span class="ticket-title">Problema con acceso a red WiFi corporativa</span>
              </div>
              <span class="ticket-status progress">En progreso</span>
            </div>
            <div class="ticket">
              <div class="ticket-meta">
                <span class="ticket-id">TKT-002</span>
                <span class="ticket-title">Solicitud de instalación de software</span>
              </div>
              <span class="ticket-status open">Abierto</span>
            </div>
            <div class="ticket">
              <div class="ticket-meta">
                <span class="ticket-id">TKT-003</span>
                <span class="ticket-title">Reseteo de contraseña corporativa</span>
              </div>
              <span class="ticket-status resolved">Resuelto</span>
            </div>
            <div class="ticket">
              <div class="ticket-meta">
                <span class="ticket-id">TKT-004</span>
                <span class="ticket-title">Solicitud de monitor adicional</span>
              </div>
              <span class="ticket-status open">Abierto</span>
            </div>
          </div>
        </div>

        <div class="card">
          <h2 style="margin-bottom:16px;">🔄 ¿Qué acaba de pasar?</h2>
          <div class="demo-steps">
            <h3>Detrás del telón</h3>
            <ol>
              <li>Ingresaste a <code>/tickets</code> en el puerto <strong>4000</strong></li>
              <li><code>keycloak-connect</code> detectó que no había sesión local</li>
              <li>Redirigió a Keycloak (<code>localhost:8080</code>)</li>
              <li>Keycloak vio que <strong>ya tenías una sesión activa</strong> (cookie del SSO)</li>
              <li>Emitió un nuevo token para <code>app-soporte</code> <strong>sin pedir credenciales</strong></li>
              <li>Volviste a esta app, autenticado ✨</li>
            </ol>
          </div>
          <div class="btn-group">
            <a href="http://localhost:3000/dashboard" class="btn btn-primary-alt">← Volver al Dashboard RRHH</a>
            <a href="/" class="btn btn-secondary">Inicio Soporte</a>
            <a href="/logout" class="btn btn-danger">Cerrar sesión global</a>
          </div>

          <div class="session-info">
            🔐 Al cerrar sesión aquí, Keycloak invalidará tu sesión en <strong>todas las aplicaciones del realm</strong> (Single Logout).
            Verifica volviendo al puerto 3000 después del logout.
          </div>
        </div>
      </div>
    </body>
    </html>
  `);
});

app.get('/logout', (req, res) => {
  const redirectUri = 'http://localhost:4000';
  const logoutUrl =
    `${keycloakConfig.serverUrl}/realms/${keycloakConfig.realm}` +
    `/protocol/openid-connect/logout` +
    `?client_id=${keycloakConfig.clientId}` +
    `&post_logout_redirect_uri=${encodeURIComponent(redirectUri)}`;
  req.session.destroy(() => res.redirect(logoutUrl));
});

app.listen(port, () => {
  console.log('\n  ╔══════════════════════════════════════════╗');
  console.log('  ║  🛠️  Soporte IT · TechCorp                ║');
  console.log('  ╠══════════════════════════════════════════╣');
  console.log(`  ║  Home:    http://localhost:${port}          ║`);
  console.log(`  ║  Tickets: http://localhost:${port}/tickets  ║`);
  console.log('  ╚══════════════════════════════════════════╝\n');
});
