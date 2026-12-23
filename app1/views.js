'use strict';

/**
 * Vistas HTML del Portal RRHH.
 * Todo el HTML se genera en el servidor; los valores dinámicos se escapan
 * antes de interpolarlos para evitar XSS (ver docs/conclusiones-auditoria.md §3.8).
 */

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatTime(epochSeconds) {
  if (!epochSeconds) return 'N/A';
  return new Date(epochSeconds * 1000).toLocaleTimeString('es-VE', { hour12: false });
}

function layout({ title, description, bodyClass = '', bodyAttrs = '', isAuthenticated = false, username = '', otherAppUrl, content }) {
  const safeUser = escapeHtml(username);
  const initial = username ? escapeHtml(String(username).trim().charAt(0).toUpperCase() || '?') : '?';
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="description" content="${escapeHtml(description)}" />
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="/static/styles.css" />
  <script src="/static/app.js" defer></script>
</head>
<body class="app-rrhh ${escapeHtml(bodyClass)}" ${bodyAttrs}>
  <div class="nav-progress" aria-hidden="true"></div>
  <div class="ambient" aria-hidden="true">
    <span class="orb orb-a"></span>
    <span class="orb orb-b"></span>
    <span class="orb orb-c"></span>
    <span class="noise"></span>
  </div>
  <header class="topbar">
    <nav class="navbar" aria-label="Navegación principal">
      <a class="brand" href="/" aria-label="Portal RRHH, inicio">
        <span class="brand-mark" aria-hidden="true">🏢</span>
        <span class="brand-text"><strong>TechCorp</strong><span>Portal RRHH</span></span>
      </a>
      <div class="nav-actions">
        <span class="chip chip-realm">Realm TechCorp</span>
        ${otherAppUrl ? `<a class="nav-link nav-link-external" href="${escapeHtml(otherAppUrl)}/tickets" data-testid="cross-app-link">
          <span aria-hidden="true">🎫</span> Soporte IT
        </a>` : ''}
        ${isAuthenticated ? `
        <span class="nav-user" title="${safeUser}">
          <span class="avatar" aria-hidden="true">${initial}</span>
          <span class="nav-username">${safeUser}</span>
        </span>
        <a class="btn btn-small btn-danger-soft" href="/logout" data-testid="logout-link">Salir</a>` : ''}
      </div>
    </nav>
  </header>
  ${content}
  <footer class="footer">
    <span>TechCorp SSO Demo · PoC académica</span>
    <span class="footer-sep" aria-hidden="true">·</span>
    <span>Keycloak + Express · OIDC Authorization Code Flow</span>
  </footer>
  <div class="toast" role="status" aria-live="polite"></div>
</body>
</html>`;
}

function renderHome({ isAuthenticated, userData, otherAppUrl, keycloakUrl }) {
  const username = userData ? userData.preferred_username : '';
  const statusPanel = isAuthenticated
    ? `<div class="status-panel status-ok" data-testid="home-status" data-state="authenticated">
        <span class="status-indicator" aria-hidden="true"><span class="pulse-dot"></span></span>
        <div>
          <strong>Sesión SSO activa</strong>
          <p>Estás autenticado como <span class="mono">${escapeHtml(username)}</span></p>
        </div>
      </div>
      <div class="actions">
        <a href="/dashboard" class="btn" data-testid="dashboard-cta"><span aria-hidden="true">📊</span> Ir al Dashboard</a>
        <a href="${escapeHtml(otherAppUrl)}/tickets" class="btn btn-success" data-testid="sso-tickets-cta"><span aria-hidden="true">🎫</span> Probar SSO en Soporte IT</a>
      </div>`
    : `<div class="status-panel status-warn" data-testid="home-status" data-state="anonymous">
        <span class="status-indicator" aria-hidden="true"><span class="pulse-dot"></span></span>
        <div>
          <strong>No autenticado</strong>
          <p>El dashboard requiere autenticación a través de Keycloak</p>
        </div>
      </div>
      <div class="actions">
        <a href="/dashboard" class="btn btn-primary" data-testid="login-cta"><span aria-hidden="true">🔐</span> Iniciar sesión con SSO</a>
      </div>`;

  const content = `<main class="container">
    <section class="card hero reveal">
      <div class="hero-top">
        <span class="chip chip-accent">Realm: TechCorp</span>
        <span class="chip chip-outline">Cliente confidencial: app-rrhh</span>
        <span class="chip chip-live"><span class="pulse-dot"></span> OIDC · Authorization Code</span>
      </div>
      <div class="hero-heading">
        <div class="hero-icon" aria-hidden="true">👥</div>
        <div>
          <h1>Portal de Recursos Humanos</h1>
          <p class="lead">Sistema centralizado para gestión de empleados, nómina y desempeño.</p>
        </div>
      </div>
      ${statusPanel}
      <div class="flow-hint" aria-label="Flujo resumido">
        <span class="flow-hint-label">Así viaja tu identidad</span>
        <span class="flow-chip">Navegador</span>
        <span class="flow-arrow" aria-hidden="true">→</span>
        <span class="flow-chip chip-keycloak">Keycloak · ${escapeHtml(keycloakUrl)}</span>
        <span class="flow-arrow" aria-hidden="true">→</span>
        <span class="flow-chip">Token para app-rrhh</span>
      </div>
    </section>

    <section class="card reveal d1">
      <div class="section-head">
        <div>
          <span class="eyebrow">Fundamentos</span>
          <h2>¿Qué es esta PoC?</h2>
        </div>
        <span class="chip chip-outline">2 apps aisladas · 1 identidad</span>
      </div>
      <p class="body-copy">
        Esta aplicación forma parte de una demostración de <strong>Single Sign-On (SSO)</strong>
        usando Keycloak. Existen dos aplicaciones independientes que comparten una sola identidad:
        no comparten base de datos, sesiones HTTP ni estado interno.
      </p>
      <div class="grid grid-3">
        <article class="feature-card">
          <div class="icon-badge">🏢</div>
          <h3>Portal RRHH</h3>
          <p>Esta app · Puerto 3000 · cliente <code>app-rrhh</code></p>
        </article>
        <article class="feature-card">
          <div class="icon-badge icon-warm">🎫</div>
          <h3>Soporte IT</h3>
          <p>App hermana · Puerto 4000 · cliente <code>app-soporte</code></p>
        </article>
        <article class="feature-card">
          <div class="icon-badge icon-cyan">🔐</div>
          <h3>Keycloak</h3>
          <p>Identity Provider · <code>:8080</code> · emite tokens OIDC</p>
        </article>
      </div>
      <div class="callout">
        <strong>La clave:</strong> la sesión SSO vive en la cookie del navegador contra Keycloak.
        Cada app mantiene su propia sesión local y recibe su propio token con un <code>azp</code> distinto.
      </div>
    </section>
  </main>`;

  return layout({
    title: 'Portal RRHH · TechCorp',
    description: 'PoC de Single Sign-On con Keycloak y Express: Portal de Recursos Humanos.',
    isAuthenticated,
    username,
    otherAppUrl,
    content
  });
}

function renderDashboard({ userData, otherAppUrl, keycloakUrl }) {
  const username = userData.preferred_username || 'N/A';
  const fullName = userData.name || 'N/A';
  const email = userData.email || 'N/A';
  const realm = String(userData.iss || '').split('/').pop() || 'N/A';
  const clientId = userData.azp || 'N/A';
  const issuedAt = formatTime(userData.iat);
  const expiresAt = formatTime(userData.exp);
  const exp = Number(userData.exp || 0);
  const iat = Number(userData.iat || 0);
  const ttl = Math.max(1, exp - iat);
  const remaining = Math.max(0, exp - Math.floor(Date.now() / 1000));
  const issuer = userData.iss || 'N/A';

  const claim = (label, claimName, value, testId, copy = true) => `
    <div class="claim">
      <div class="claim-head">
        <span class="claim-label">${escapeHtml(label)}</span>
        <code class="claim-name">${escapeHtml(claimName)}</code>
      </div>
      <div class="claim-value-row">
        <span class="claim-value" data-testid="${escapeHtml(testId)}">${escapeHtml(value)}</span>
        ${copy ? `<button type="button" class="copy-btn" data-copy="${escapeHtml(value)}" aria-label="Copiar ${escapeHtml(label)}">Copiar</button>` : ''}
      </div>
    </div>`;

  const content = `<main class="container">
    <section class="card reveal">
      <div class="status-banner status-success" data-testid="session-banner">
        <span class="status-emoji" aria-hidden="true">🎉</span>
        <div class="status-copy">
          <strong>¡Bienvenido al Dashboard!</strong>
          <p>Has accedido a una zona protegida vía Keycloak</p>
        </div>
        <span class="chip chip-live"><span class="pulse-dot"></span> Sesión activa</span>
      </div>
      <div class="session-heading">
        <div>
          <span class="eyebrow">Sesión verificada</span>
          <h1>Hola, <span data-testid="session-username">${escapeHtml(username)}</span></h1>
          <p class="lead">Tu identidad fue confirmada por <code>${escapeHtml(realm)}</code> y traducida en un token propio para <code>${escapeHtml(clientId)}</code>.</p>
        </div>
        <div class="token-meter">
          <span class="countdown-label">El access token expira en</span>
          <span class="countdown" data-testid="token-countdown" data-exp="${exp}" data-iat="${iat}">--:--</span>
          <progress class="ttl-progress" max="${ttl}" value="${remaining}" aria-label="Vida restante del token"></progress>
        </div>
      </div>
    </section>

    <section class="card reveal d1">
      <div class="section-head">
        <div>
          <span class="eyebrow">JWT en tiempo real</span>
          <h2>📋 Información de tu Sesión</h2>
        </div>
        <span class="chip chip-outline">iss: ${escapeHtml(realm)}</span>
      </div>
      <div class="claim-grid">
        ${claim('Usuario', 'preferred_username', username, 'claim-username')}
        ${claim('Nombre completo', 'name', fullName, 'claim-name')}
        ${claim('Email', 'email', email, 'claim-email')}
        ${claim('Realm', 'iss', issuer, 'claim-iss')}
        ${claim('Cliente (Client ID)', 'azp', clientId, 'claim-azp')}
        ${claim('Token emitido', 'iat', issuedAt, 'claim-issued', false)}
        ${claim('Token expira', 'exp', expiresAt, 'claim-expires', false)}
      </div>
      <div class="callout callout-quiet">
        <strong>Observa el <code>azp</code>:</strong> aquí vale <code>app-rrhh</code>.
        Al entrar a Soporte IT valdrá <code>app-soporte</code>: Keycloak emite un token distinto para cada aplicación.
      </div>
    </section>

    <section class="card reveal d2">
      <div class="section-head">
        <div>
          <span class="eyebrow">Vista ilustrativa</span>
          <h2>⚡ Funcionalidades del Portal</h2>
        </div>
        <span class="chip chip-outline">Datos simulados</span>
      </div>
      <div class="grid grid-3">
        <article class="feature-card">
          <div class="icon-badge">💰</div>
          <h3>Nómina</h3>
          <p>Consulta tu recibo de pago</p>
        </article>
        <article class="feature-card">
          <div class="icon-badge icon-green">📈</div>
          <h3>Desempeño</h3>
          <p>Revisa tus evaluaciones</p>
        </article>
        <article class="feature-card">
          <div class="icon-badge icon-warm">🏖️</div>
          <h3>Vacaciones</h3>
          <p>Solicita tus días libres</p>
        </article>
      </div>
    </section>

    <section class="card reveal d3">
      <div class="section-head">
        <div>
          <span class="eyebrow">Hands-on</span>
          <h2>🎯 Demuestra el SSO ahora</h2>
        </div>
        <span class="chip chip-accent">Sin cerrar esta pestaña</span>
      </div>
      <div class="demo-steps">
        <h3>El "efecto wow"</h3>
        <ol class="timeline">
          <li>
            <span class="timeline-num">1</span>
            <div><strong>Tu sesión está activa en el Cliente: app-rrhh</strong>
            <p>El dashboard leyó los claims del token emitido para esta app.</p></div>
          </li>
          <li>
            <span class="timeline-num">2</span>
            <div><strong>Ahora visita el portal hermano: <code>${escapeHtml(otherAppUrl)}</code></strong>
            <p>Es otra aplicación, con otro puerto y otro <code>client_secret</code>.</p></div>
          </li>
          <li>
            <span class="timeline-num">3</span>
            <div><strong>Haz clic en "Ver mis tickets" sin cerrar esta pestaña</strong>
            <p>No hay sesión compartida entre apps: la magia ocurre en Keycloak.</p></div>
          </li>
          <li>
            <span class="timeline-num">4</span>
            <div><strong>✨ No te pedirá login · Keycloak reconoce tu sesión existente</strong>
            <p>Verás un token nuevo con <code>azp = app-soporte</code>.</p></div>
          </li>
        </ol>
      </div>
      <div class="actions">
        <a href="${escapeHtml(otherAppUrl)}/tickets" class="btn btn-success" data-testid="sso-tickets-cta"><span aria-hidden="true">🚀</span> Ir directo a Tickets (probar SSO)</a>
        <a href="/" class="btn btn-secondary">← Volver al inicio</a>
        <a href="/logout" class="btn btn-danger" data-testid="logout-link-dashboard">Cerrar sesión global</a>
      </div>
      <div class="session-info">
        <span aria-hidden="true">🔐</span>
        <span>Tu sesión en Keycloak es compartida entre todas las aplicaciones del realm <strong>TechCorp</strong>.
        Al cerrar sesión aquí, cerrarás sesión en todas las apps a la vez (Single Logout).</span>
      </div>
    </section>
  </main>`;

  return layout({
    title: 'Dashboard · RRHH',
    description: 'Dashboard protegido del Portal RRHH con claims del token OIDC.',
    isAuthenticated: true,
    username,
    otherAppUrl,
    content
  });
}

function renderOutage({ keycloakUrl, retryUrl = '', logoutMode = false, appLabel = 'Portal RRHH' }) {
  const title = logoutMode ? 'No se pudo completar el cierre de sesión global' : 'Keycloak no está disponible';
  const lead = logoutMode
    ? 'Tu sesión local fue cerrada. Para invalidar también la sesión SSO del navegador hace falta que Keycloak responda; lo reintentaremos automáticamente en cuanto vuelva.'
    : 'No se pudo contactar al Identity Provider. Esta aplicación sigue en línea y las sesiones ya establecidas continúan operando hasta que su token expire.';
  const retryLabel = logoutMode ? 'Reintentar cierre de sesión' : 'Reintentar ahora';
  const bodyAttrs = `data-outage="true" data-auto-retry="true" data-retry-url="${escapeHtml(retryUrl)}"`;
  const content = `<main class="container container-narrow">
    <section class="card outage-card reveal" data-testid="outage-page">
      <div class="outage-visual" aria-hidden="true">
        <span class="outage-ring"></span>
        <span class="outage-icon">🛰️</span>
      </div>
      <span class="chip chip-warn">Degradación controlada · HTTP 503</span>
      <h1>${escapeHtml(title)}</h1>
      <p class="lead">${escapeHtml(lead)}</p>
      <div class="status-panel status-warn">
        <span class="status-indicator" aria-hidden="true"><span class="pulse-dot"></span></span>
        <div>
          <strong>Reintentando automáticamente</strong>
          <p>Comprobando <code>/readyz</code> cada 2 segundos contra <code>${escapeHtml(keycloakUrl)}</code>.</p>
        </div>
      </div>
      <ul class="outage-facts">
        <li><span class="fact-ok" aria-hidden="true">✓</span> ${escapeHtml(appLabel)} sigue respondiendo (<code>/healthz</code> = 200).</li>
        <li><span class="fact-ok" aria-hidden="true">✓</span> Las sesiones locales con token vigente no se destruyen.</li>
        <li><span class="fact-warn" aria-hidden="true">!</span> Los nuevos inicios de sesión quedan en pausa hasta que vuelva el IdP.</li>
      </ul>
      <div class="actions">
        ${retryUrl ? `<a class="btn btn-primary" href="${escapeHtml(retryUrl)}" data-testid="outage-retry">${escapeHtml(retryLabel)}</a>` : ''}
        <a class="btn btn-secondary" href="/">Volver al inicio</a>
      </div>
      <p class="fine-print">Sin intervención manual: cuando Keycloak vuelva a responder, esta página continuará el flujo automáticamente.</p>
    </section>
  </main>`;
  return layout({
    title: `${title} · TechCorp`,
    description: 'Estado degradado controlado ante indisponibilidad de Keycloak.',
    bodyClass: 'is-outage',
    bodyAttrs,
    otherAppUrl: '',
    content
  });
}

function renderForbidden({ keycloakUrl, retryUrl = '/dashboard' }) {
  const content = `<main class="container container-narrow">
    <section class="card outage-card reveal" data-testid="forbidden-page">
      <div class="outage-visual outage-visual-danger" aria-hidden="true">
        <span class="outage-ring"></span>
        <span class="outage-icon">🚫</span>
      </div>
      <span class="chip chip-warn">HTTP 403</span>
      <h1>Keycloak rechazó la autenticación</h1>
      <p class="lead">No se pudo completar el intercambio OIDC. Puede que hayas cancelado el inicio de sesión o que el código de autorización haya expirado.</p>
      <div class="actions">
        <a class="btn btn-primary" href="${escapeHtml(retryUrl)}">Intentar de nuevo</a>
        <a class="btn btn-secondary" href="/">Volver al inicio</a>
      </div>
      <p class="fine-print">Identity Provider configurado: <code>${escapeHtml(keycloakUrl)}</code></p>
    </section>
  </main>`;
  return layout({
    title: 'Acceso denegado · TechCorp',
    description: 'Keycloak rechazó la autenticación.',
    otherAppUrl: '',
    content
  });
}

function renderError() {
  const content = `<main class="container container-narrow">
    <section class="card outage-card reveal" data-testid="error-page">
      <div class="outage-visual outage-visual-danger" aria-hidden="true">
        <span class="outage-ring"></span>
        <span class="outage-icon">⚠️</span>
      </div>
      <span class="chip chip-warn">HTTP 500</span>
      <h1>Algo salió mal</h1>
      <p class="lead">La aplicación encontró un error inesperado. El proceso sigue en línea; revisa los logs del servidor para más detalle.</p>
      <div class="actions">
        <a class="btn btn-primary" href="/">Volver al inicio</a>
      </div>
    </section>
  </main>`;
  return layout({
    title: 'Error · TechCorp',
    description: 'Error inesperado en la aplicación.',
    otherAppUrl: '',
    content
  });
}

function renderNotFound() {
  const content = `<main class="container container-narrow">
    <section class="card outage-card reveal" data-testid="not-found-page">
      <div class="outage-visual" aria-hidden="true">
        <span class="outage-ring"></span>
        <span class="outage-icon">🧭</span>
      </div>
      <span class="chip chip-outline">HTTP 404</span>
      <h1>Ruta no encontrada</h1>
      <p class="lead">La página que buscas no existe en este portal.</p>
      <div class="actions">
        <a class="btn btn-primary" href="/">Ir al inicio</a>
      </div>
    </section>
  </main>`;
  return layout({
    title: 'No encontrado · TechCorp',
    description: 'Ruta no encontrada.',
    otherAppUrl: '',
    content
  });
}

module.exports = {
  escapeHtml,
  renderHome,
  renderDashboard,
  renderOutage,
  renderForbidden,
  renderError,
  renderNotFound
};
