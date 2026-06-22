const express = require('express');
const session = require('express-session');
const Keycloak = require('keycloak-connect');

const app = express();
const port = 3000;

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

const sharedStyles = `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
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
    color: #4c51bf;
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
    background: #fef5e7;
    color: #c05621;
    border: 1px solid #f6ad55;
  }
  .nav-link.external:hover { background: #f6ad55; color: white; }
  .container {
    max-width: 900px;
    margin: 40px auto;
    padding: 0 20px;
  }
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
  .hero p {
    color: #718096;
    font-size: 17px;
    margin-bottom: 24px;
  }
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
  .status-banner.info {
    background: linear-gradient(135deg, #4299e1 0%, #3182ce 100%);
    color: white;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 12px 24px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    text-decoration: none;
    border-radius: 8px;
    font-weight: 600;
    font-size: 15px;
    transition: all 0.2s;
    box-shadow: 0 4px 12px rgba(102, 126, 234, 0.3);
    border: none;
    cursor: pointer;
  }
  .btn:hover { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(102, 126, 234, 0.4); }
  .btn-secondary {
    background: white;
    color: #4c51bf;
    border: 2px solid #4c51bf;
    box-shadow: none;
  }
  .btn-secondary:hover { background: #4c51bf; color: white; }
  .btn-danger {
    background: linear-gradient(135deg, #f56565 0%, #c53030 100%);
    box-shadow: 0 4px 12px rgba(245, 101, 101, 0.3);
  }
  .btn-success {
    background: linear-gradient(135deg, #48bb78 0%, #38a169 100%);
    box-shadow: 0 4px 12px rgba(72, 187, 120, 0.3);
  }
  .btn-group { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 20px; }
  .user-card {
    background: linear-gradient(135deg, #f7fafc 0%, #edf2f7 100%);
    border-radius: 12px;
    padding: 24px;
    margin: 20px 0;
    border-left: 4px solid #4c51bf;
  }
  .user-info-row {
    display: flex;
    justify-content: space-between;
    padding: 8px 0;
    border-bottom: 1px solid #e2e8f0;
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
  .badge-realm { background: #bee3f8; color: #2c5282; }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
    gap: 16px;
    margin: 20px 0;
  }
  .feature-card {
    background: #f7fafc;
    padding: 20px;
    border-radius: 10px;
    border: 1px solid #e2e8f0;
    transition: all 0.2s;
  }
  .feature-card:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
  .feature-card .icon { font-size: 28px; margin-bottom: 8px; }
  .feature-card h3 { font-size: 16px; color: #2d3748; margin-bottom: 4px; }
  .feature-card p { font-size: 13px; color: #718096; }
  .demo-steps {
    background: #ebf4ff;
    border-radius: 12px;
    padding: 24px;
    margin: 24px 0;
    border-left: 4px solid #4299e1;
  }
  .demo-steps h3 { color: #2c5282; margin-bottom: 12px; }
  .demo-steps ol { padding-left: 24px; color: #2c5282; }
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
`;

const renderNavbar = (isAuth, username) => `
  <nav class="navbar">
    <div class="navbar-brand">🏢 RRHH · TechCorp</div>
    <div class="navbar-links">
      <a href="http://localhost:4000" class="nav-link external">🎫 Ir a Soporte IT (:4000)</a>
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
      <div class="status-banner success">
        <span style="font-size:24px;">✓</span>
        <div>
          <strong>Sesión SSO activa</strong><br/>
          <span style="font-size:14px;opacity:0.95;">Estás autenticado como ${userData.preferred_username}</span>
        </div>
      </div>
      <div class="btn-group">
        <a href="/dashboard" class="btn">📊 Ir al Dashboard</a>
        <a href="http://localhost:4000/tickets" class="btn btn-success">🎫 Probar SSO en Soporte IT</a>
      </div>
    `;
  } else {
    body = `
      <div class="status-banner warning">
        <span style="font-size:24px;">🔒</span>
        <div>
          <strong>No autenticado</strong><br/>
          <span style="font-size:14px;opacity:0.95;">El dashboard requiere autenticación a través de Keycloak</span>
        </div>
      </div>
      <div class="btn-group">
        <a href="/dashboard" class="btn">🔐 Iniciar sesión con SSO</a>
      </div>
    `;
  }

  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Portal RRHH · TechCorp</title>
      <meta charset="utf-8"/>
      <style>${sharedStyles}</style>
    </head>
    <body>
      ${renderNavbar(isAuthenticated, userData ? userData.preferred_username : '')}
      <div class="container">
        <div class="card hero">
          <span class="badge badge-realm">Realm: TechCorp</span>
          <h1 style="margin-top:12px;">🏢 Portal de Recursos Humanos</h1>
          <p>Sistema centralizado para gestión de empleados, nómina y desempeño.</p>
          ${body}
        </div>

        <div class="card">
          <h2 style="margin-bottom:16px;color:#2d3748;">¿Qué es esta PoC?</h2>
          <p style="color:#4a5568;margin-bottom:16px;">
            Esta aplicación forma parte de una demostración de <strong>Single Sign-On (SSO)</strong>
            usando Keycloak. Existen dos aplicaciones independientes que comparten una sola identidad.
          </p>
          <div class="grid">
            <div class="feature-card">
              <div class="icon">🏢</div>
              <h3>Portal RRHH</h3>
              <p>Esta app · Puerto 3000</p>
            </div>
            <div class="feature-card">
              <div class="icon">🎫</div>
              <h3>Soporte IT</h3>
              <p>App hermana · Puerto 4000</p>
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

app.get('/dashboard', keycloak.protect(), (req, res) => {
  const userData = req.kauth.grant.access_token.content;
  const tokenExp = new Date(userData.exp * 1000).toLocaleTimeString();
  const tokenIat = new Date(userData.iat * 1000).toLocaleTimeString();

  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Dashboard · RRHH</title>
      <meta charset="utf-8"/>
      <style>${sharedStyles}</style>
    </head>
    <body>
      ${renderNavbar(true, userData.preferred_username)}
      <div class="container">
        <div class="card">
          <div class="status-banner success">
            <span style="font-size:24px;">🎉</span>
            <div>
              <strong>¡Bienvenido al Dashboard!</strong><br/>
              <span style="font-size:14px;opacity:0.95;">Has accedido a una zona protegida vía Keycloak</span>
            </div>
          </div>

          <h2 style="margin:20px 0 12px;">📋 Información de tu Sesión</h2>

          <div class="user-card">
            <div class="user-info-row">
              <span class="user-info-label">Usuario</span>
              <span class="user-info-value">${userData.preferred_username}</span>
            </div>
            <div class="user-info-row">
              <span class="user-info-label">Nombre completo</span>
              <span class="user-info-value">${userData.name || 'N/A'}</span>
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

          <h2 style="margin:24px 0 12px;">⚡ Funcionalidades del Portal</h2>
          <div class="grid">
            <div class="feature-card">
              <div class="icon">💰</div>
              <h3>Nómina</h3>
              <p>Consulta tu recibo de pago</p>
            </div>
            <div class="feature-card">
              <div class="icon">📈</div>
              <h3>Desempeño</h3>
              <p>Revisa tus evaluaciones</p>
            </div>
            <div class="feature-card">
              <div class="icon">🏖️</div>
              <h3>Vacaciones</h3>
              <p>Solicita tus días libres</p>
            </div>
          </div>
        </div>

        <div class="card">
          <h2 style="margin-bottom:16px;">🎯 Demuestra el SSO ahora</h2>
          <div class="demo-steps">
            <h3>El "efecto wow"</h3>
            <ol>
              <li>Tu sesión está activa en el <strong>Cliente: app-rrhh</strong></li>
              <li>Ahora visita el portal hermano: <code>http://localhost:4000</code></li>
              <li>Haz clic en "Ver mis tickets" sin cerrar esta pestaña</li>
              <li>✨ <strong>No te pedirá login</strong> · Keycloak reconoce tu sesión existente</li>
            </ol>
          </div>
          <div class="btn-group">
            <a href="http://localhost:4000/tickets" class="btn btn-success">🚀 Ir directo a Tickets (probar SSO)</a>
            <a href="/" class="btn btn-secondary">← Volver al inicio</a>
            <a href="/logout" class="btn btn-danger">Cerrar sesión global</a>
          </div>

          <div class="session-info">
            🔐 Tu sesión en Keycloak es compartida entre todas las aplicaciones del realm <strong>TechCorp</strong>.
            Al cerrar sesión aquí, cerrarás sesión en todas las apps a la vez (Single Logout).
          </div>
        </div>
      </div>
    </body>
    </html>
  `);
});

app.get('/logout', (req, res) => {
  const redirectUri = 'http://localhost:3000';
  const logoutUrl =
    `${keycloakConfig.serverUrl}/realms/${keycloakConfig.realm}` +
    `/protocol/openid-connect/logout` +
    `?client_id=${keycloakConfig.clientId}` +
    `&post_logout_redirect_uri=${encodeURIComponent(redirectUri)}`;
  req.session.destroy(() => res.redirect(logoutUrl));
});

app.listen(port, () => {
  console.log('\n  ╔══════════════════════════════════════════╗');
  console.log('  ║  🏢 Portal RRHH · TechCorp               ║');
  console.log('  ╠══════════════════════════════════════════╣');
  console.log(`  ║  Home:      http://localhost:${port}        ║`);
  console.log(`  ║  Dashboard: http://localhost:${port}/dashboard ║`);
  console.log('  ╚══════════════════════════════════════════╝\n');
});
