'use strict';

/**
 * Vistas HTML del Portal de Soporte IT.
 * Los valores dinámicos se escapan antes de interpolarlos (anti-XSS).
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

const TICKETS = [
  { id: 'TKT-001', title: 'Problema con acceso a red WiFi corporativa', status: 'progress', label: 'En progreso' },
  { id: 'TKT-002', title: 'Solicitud de instalación de software', status: 'open', label: 'Abierto' },
  { id: 'TKT-003', title: 'Reseteo de contraseña corporativa', status: 'resolved', label: 'Resuelto' },
  { id: 'TKT-004', title: 'Solicitud de monitor adicional', status: 'open', label: 'Abierto' }
];

function layout({ title, description, bodyClass = '', bodyAttrs = '', isAuthenticated = false, username = '', otherAppUrl = '', content }) {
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
<body class="app-soporte ${escapeHtml(bodyClass)}" ${bodyAttrs}>
  <div class="nav-progress" aria-hidden="true"></div>
  <div class="ambient" aria-hidden="true">
    <span class="orb orb-a"></span>
    <span class="orb orb-b"></span>
    <span class="orb orb-c"></span>
    <span class="noise"></span>
  </div>
  <header class="topbar">
    <nav class="navbar" aria-label="Navegación principal">
      <a class="brand" href="/" aria-label="Soporte IT, inicio">
        <span class="brand-mark" aria-hidden="true">🎫</span>
        <span class="brand-text"><strong>TechCorp</strong><span>Soporte IT</span></span>
      </a>
      <div class="nav-actions">
        <span class="chip chip-realm">Realm TechCorp</span>
        ${otherAppUrl ? `<a class="nav-link nav-link-external" href="${escapeHtml(otherAppUrl)}" data-testid="cross-app-link">
          <span aria-hidden="true">🏢</span> Portal RRHH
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
    ? `<div class="status-banner wow" data-testid="sso-banner">
        <span class="status-emoji" aria-hidden="true">✨</span>
        <div class="status-copy">
          <strong>¡SSO en acción!</strong>
          <p>Tu sesión de RRHH se reconoció automáticamente como <span class="mono">${escapeHtml(username)}</span></p>
        </div>
        <span class="chip chip-live"><span class="pulse-dot"></span> Sin pedir credenciales</span>
      </div>
      <div class="actions">
        <a href="/tickets" class="btn btn-primary" data-testid="tickets-cta"><span aria-hidden="true">🎫</span> Ver mis tickets</a>
      </div>`
    : `<div class="status-panel status-warn" data-testid="home-status" data-state="anonymous">
        <span class="status-indicator" aria-hidden="true"><span class="pulse-dot"></span></span>
        <div>
          <strong>No autenticado</strong>
          <p>Si ya tienes sesión en otra app del realm, se reconocerá automáticamente</p>
        </div>
      </div>
      <div class="actions">
        <a href="/tickets" class="btn btn-primary" data-testid="login-cta"><span aria-hidden="true">🔐</span> Iniciar sesión y ver tickets</a>
      </div>`;

  const content = `<main class="container">
    <section class="card hero reveal">
      <div class="hero-top">
        <span class="chip chip-accent">Realm: TechCorp</span>
        <span class="chip chip-outline">Cliente confidencial: app-soporte</span>
        <span class="chip chip-live"><span class="pulse-dot"></span> OIDC · Authorization Code</span>
      </div>
      <div class="hero-heading">
        <div class="hero-icon" aria-hidden="true">🛠️</div>
        <div>
          <h1>Portal de Soporte IT</h1>
          <p class="lead">Gestión de incidencias, tickets y solicitudes técnicas para empleados.</p>
        </div>
      </div>
      ${statusPanel}
      <div class="flow-hint" aria-label="Flujo resumido">
        <span class="flow-hint-label">La magia del SSO</span>
        <span class="flow-chip">Cookie KEYCLOAK_SESSION</span>
        <span class="flow-arrow" aria-hidden="true">→</span>
        <span class="flow-chip chip-keycloak">Keycloak · ${escapeHtml(keycloakUrl)}</span>
        <span class="flow-arrow" aria-hidden="true">→</span>
        <span class="flow-chip">Token para app-soporte</span>
      </div>
    </section>

    <section class="card reveal d1">
      <div class="section-head">
        <div>
          <span class="eyebrow">Aislamiento real</span>
          <h2>Aplicación independiente, misma identidad</h2>
        </div>
        <span class="chip chip-outline">Sin BD ni sesiones compartidas</span>
      </div>
      <p class="body-copy">
        Esta es una <strong>aplicación completamente separada</strong> de la del portal de RRHH. No comparten base de datos,
        no comparten sesiones HTTP, no se conocen entre sí. Lo único que comparten es <strong>el Identity Provider (Keycloak)</strong>.
      </p>
      <div class="grid grid-3">
        <article class="feature-card">
          <div class="icon-badge">🏢</div>
          <h3>Portal RRHH</h3>
          <p>App hermana · Puerto 3000 · cliente <code>app-rrhh</code></p>
        </article>
        <article class="feature-card">
          <div class="icon-badge icon-warm">🎫</div>
          <h3>Soporte IT</h3>
          <p>Esta app · Puerto 4000 · cliente <code>app-soporte</code></p>
        </article>
        <article class="feature-card">
          <div class="icon-badge icon-cyan">🔐</div>
          <h3>Keycloak</h3>
          <p>Identity Provider · <code>:8080</code> · sesión SSO central</p>
        </article>
      </div>
      <div class="callout">
        <strong>Dato académico:</strong> aunque el usuario percibe un acceso inmediato, esta app canjea su propio
        authorization code por un JWT nuevo con <code>azp = app-soporte</code>. Nada se copia desde la app hermana.
      </div>
    </section>
  </main>`;

  return layout({
    title: 'Soporte IT · TechCorp',
    description: 'PoC de Single Sign-On con Keycloak y Express: Portal de Soporte IT.',
    isAuthenticated,
    username,
    otherAppUrl,
    content
  });
}

function renderTickets({ userData, otherAppUrl, keycloakUrl }) {
  const username = userData.preferred_username || 'N/A';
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

  const ticketRows = TICKETS.map((ticket) => `
    <article class="ticket" data-status="${ticket.status}" data-testid="ticket-${ticket.id}">
      <span class="ticket-icon" aria-hidden="true">${ticket.status === 'resolved' ? '✅' : ticket.status === 'progress' ? '🛠️' : '📬'}</span>
      <div class="ticket-meta">
        <span class="ticket-id">${ticket.id}</span>
        <span class="ticket-title">${escapeHtml(ticket.title)}</span>
      </div>
      <span class="ticket-status ${ticket.status}">${ticket.label}</span>
    </article>`).join('');

  const content = `<main class="container">
    <section class="card reveal">
      <div class="status-banner wow" data-testid="sso-banner-tickets">
        <span class="status-emoji" aria-hidden="true">✨</span>
        <div class="status-copy">
          <strong>¡Esto es SSO funcionando!</strong>
          <p><span class="mono">${escapeHtml(username)}</span>, tu sesión se reconoció sin necesidad de ingresar credenciales otra vez.</p>
        </div>
        <span class="chip chip-live"><span class="pulse-dot"></span> SSO verificado</span>
      </div>
      <div class="session-heading">
        <div>
          <span class="eyebrow">Zona protegida</span>
          <h1>Tus tickets de soporte</h1>
          <p class="lead">La ruta <code>/tickets</code> está protegida por <code>keycloak.protect()</code> y respondió con un token emitido para <code>${escapeHtml(clientId)}</code>.</p>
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
        ${claim('Email', 'email', email, 'claim-email')}
        ${claim('Realm', 'iss', issuer, 'claim-iss')}
        ${claim('Cliente (Client ID)', 'azp', clientId, 'claim-azp')}
        ${claim('Token emitido', 'iat', issuedAt, 'claim-issued', false)}
        ${claim('Token expira', 'exp', expiresAt, 'claim-expires', false)}
      </div>
      <div class="callout callout-quiet">
        <strong>Compara con RRHH:</strong> el mismo usuario tiene allí <code>azp = app-rrhh</code>.
        Aquí el <code>azp</code> es <code>app-soporte</code>: dos tokens independientes, una sola sesión SSO.
      </div>
    </section>

    <section class="card reveal d2">
      <div class="section-head">
        <div>
          <span class="eyebrow">Datos simulados</span>
          <h2>🎫 Tus Tickets</h2>
        </div>
        <span class="chip chip-outline" data-testid="ticket-count">4 tickets</span>
      </div>
      <div class="filters" role="group" aria-label="Filtrar tickets por estado">
        <button type="button" class="filter-btn is-active" data-filter="all" aria-pressed="true">Todos</button>
        <button type="button" class="filter-btn" data-filter="open" aria-pressed="false">Abierto</button>
        <button type="button" class="filter-btn" data-filter="progress" aria-pressed="false">En progreso</button>
        <button type="button" class="filter-btn" data-filter="resolved" aria-pressed="false">Resuelto</button>
      </div>
      <div class="ticket-list" data-testid="ticket-list">
        ${ticketRows}
      </div>
    </section>

    <section class="card reveal d3">
      <div class="section-head">
        <div>
          <span class="eyebrow">Hands-on</span>
          <h2>🔄 ¿Qué acaba de pasar?</h2>
        </div>
        <span class="chip chip-accent">Detrás del telón</span>
      </div>
      <div class="demo-steps">
        <h3>Detrás del telón</h3>
        <ol class="timeline">
          <li>
            <span class="timeline-num">1</span>
            <div><strong>Ingresaste a <code>/tickets</code> en el puerto <strong>4000</strong></strong>
            <p>El navegador aún no tenía sesión local en esta aplicación.</p></div>
          </li>
          <li>
            <span class="timeline-num">2</span>
            <div><strong><code>keycloak-connect</code> detectó que no había sesión local</strong>
            <p>El middleware interceptó la petición antes del handler de la ruta.</p></div>
          </li>
          <li>
            <span class="timeline-num">3</span>
            <div><strong>Redirigió a Keycloak (<code>${escapeHtml(keycloakUrl)}</code>)</strong>
            <p>Con <code>client_id</code>, <code>state</code>, <code>redirect_uri</code> y <code>response_type=code</code>.</p></div>
          </li>
          <li>
            <span class="timeline-num">4</span>
            <div><strong>Keycloak vio que ya tenías una sesión activa (cookie del SSO)</strong>
            <p>No mostró el formulario de credenciales.</p></div>
          </li>
          <li>
            <span class="timeline-num">5</span>
            <div><strong>Emitió un nuevo token para <code>app-soporte</code> sin pedir credenciales</strong>
            <p>El intercambio <code>code → token</code> ocurrió por el back-channel.</p></div>
          </li>
          <li>
            <span class="timeline-num">6</span>
            <div><strong>Volviste a esta app, autenticado ✨</strong>
            <p>Con una sesión local propia y un grant vinculado a tu sesión Express.</p></div>
          </li>
        </ol>
      </div>
      <div class="actions">
        <a href="${escapeHtml(otherAppUrl)}/dashboard" class="btn btn-primary-alt" data-testid="back-rrhh-cta">← Volver al Dashboard RRHH</a>
        <a href="/" class="btn btn-secondary">Inicio Soporte</a>
        <a href="/logout" class="btn btn-danger" data-testid="logout-link-dashboard">Cerrar sesión global</a>
      </div>
      <div class="session-info">
        <span aria-hidden="true">🔐</span>
        <span>Al cerrar sesión aquí, Keycloak invalidará tu sesión en <strong>todas las aplicaciones del realm</strong> (Single Logout).
        Verifica volviendo al puerto 3000 después del logout.</span>
      </div>
    </section>
  </main>`;

  return layout({
    title: 'Tickets · Soporte IT',
    description: 'Vista protegida de tickets con información del token OIDC.',
    isAuthenticated: true,
    username,
    otherAppUrl,
    content
  });
}

function renderOutage({ keycloakUrl, retryUrl = '', logoutMode = false, appLabel = 'Portal Soporte IT' }) {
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
    content
  });
}

function renderForbidden({ keycloakUrl, retryUrl = '/tickets' }) {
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
    content
  });
}

module.exports = {
  escapeHtml,
  TICKETS,
  renderHome,
  renderTickets,
  renderOutage,
  renderForbidden,
  renderError,
  renderNotFound
};
