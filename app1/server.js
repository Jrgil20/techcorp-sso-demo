'use strict';

const path = require('node:path');
const express = require('express');
const session = require('express-session');
const Keycloak = require('keycloak-connect');
const { createBackchannelLogout } = require('./backchannel');
const views = require('./views');

const config = {
  appName: 'app-rrhh',
  appLabel: 'Portal RRHH',
  port: Number(process.env.PORT || 3000),
  keycloakUrl: (process.env.KEYCLOAK_URL || 'http://localhost:8080').replace(/\/$/, ''),
  realm: process.env.KEYCLOAK_REALM || 'TechCorp',
  clientId: process.env.KEYCLOAK_CLIENT_ID || 'app-rrhh',
  clientSecret: process.env.KEYCLOAK_CLIENT_SECRET || 'app-rrhh-secret',
  sessionSecret: process.env.SESSION_SECRET || 'app-rrhh-secret-session',
  cookieName: 'techcorp.rrhh.sid',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  otherAppUrl: (process.env.OTHER_APP_URL || 'http://localhost:4000').replace(/\/$/, ''),
  idpProbeTimeoutMs: Number(process.env.IDP_PROBE_TIMEOUT_MS || 1500),
  idpProbeCacheMs: Number(process.env.IDP_PROBE_CACHE_MS || 1000)
};

const app = express();
app.disable('x-powered-by');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
  );
  next();
});

// --- Sonda de disponibilidad del Identity Provider -------------------------
// La app no depende de Keycloak para vivir: si el IdP cae, el proceso sigue
// en línea, /healthz responde 200, /readyz informa 503 y las rutas que
// necesitan al IdP muestran una página de degradación controlada.
let idpProbeCache = { ok: false, checkedAt: 0 };

async function checkIdp({ force = false } = {}) {
  const now = Date.now();
  if (!force && now - idpProbeCache.checkedAt < config.idpProbeCacheMs) {
    return idpProbeCache.ok;
  }
  let ok = false;
  try {
    const response = await fetch(
      `${config.keycloakUrl}/realms/${encodeURIComponent(config.realm)}/.well-known/openid-configuration`,
      {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(config.idpProbeTimeoutMs)
      }
    );
    ok = response.ok;
    if (response.body && typeof response.body.cancel === 'function') {
      response.body.cancel().catch(() => {});
    }
  } catch {
    ok = false;
  }
  idpProbeCache = { ok, checkedAt: Date.now() };
  return ok;
}

app.get('/healthz', (req, res) => {
  res.json({ status: 'ok', app: config.appName, uptimeSeconds: Math.round(process.uptime()) });
});

app.get('/readyz', async (req, res) => {
  const idpUp = await checkIdp({ force: true });
  res.status(idpUp ? 200 : 503).json({
    status: idpUp ? 'ready' : 'degraded',
    app: config.appName,
    idp: idpUp ? 'up' : 'down'
  });
});

app.use('/static', express.static(path.join(__dirname, 'public'), { maxAge: '5m' }));

const backchannel = createBackchannelLogout({
  keycloakUrl: config.keycloakUrl,
  realm: config.realm,
  clientId: config.clientId,
  timeoutMs: config.idpProbeTimeoutMs
});

// Receptor de OIDC Back-Channel Logout: Keycloak notifica aquí cuando la
// sesión SSO global termina, incluso si el logout se inició en la app hermana.
app.post(
  '/backchannel-logout',
  express.urlencoded({ extended: false, limit: '32kb' }),
  express.json({ limit: '32kb' }),
  express.text({ type: ['application/jwt', 'text/plain'], limit: '32kb' }),
  backchannel.handleBackchannelLogout
);

const memoryStore = new session.MemoryStore();

app.use(
  session({
    name: config.cookieName,
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    store: memoryStore,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      maxAge: 1800000
    }
  })
);

const keycloakConfig = {
  clientId: config.clientId,
  bearerOnly: false,
  serverUrl: config.keycloakUrl,
  realm: config.realm,
  credentials: {
    secret: config.clientSecret
  }
};

const keycloak = new Keycloak({ store: memoryStore }, keycloakConfig);

// Keycloak 26 añade `iss` a la redirect_uri del callback; keycloak-connect no
// lo limpia y el navegador quedaría con /dashboard?iss=... Hacemos la limpieza
// antes de que PostAuth construya la URL final.
app.use((req, res, next) => {
  if (req.query && Object.prototype.hasOwnProperty.call(req.query, 'iss')) {
    delete req.query.iss;
  }
  next();
});

// La ruta /logout la gestiona esta app para poder destruir la sesión local
// incluso cuando el IdP está caído; el logout interno de keycloak-connect se
// mueve a una ruta privada para que no intercepte /logout.
app.use(keycloak.middleware({ logout: '/__keycloak_logout' }));
app.use(backchannel.revokeMiddleware);

keycloak.accessDenied = (req, res) => {
  if (res.headersSent) return;
  checkIdp({ force: true })
    .then((idpUp) => {
      if (res.headersSent) return;
      if (idpUp) {
        res.status(403).send(
          views.renderForbidden({
            keycloakUrl: config.keycloakUrl,
            retryUrl: req.path === '/' ? '/dashboard' : req.path
          })
        );
        return;
      }
      res.status(503);
      res.setHeader('Retry-After', '5');
      res.send(
        views.renderOutage({
          keycloakUrl: config.keycloakUrl,
          retryUrl: req.path === '/' ? '/dashboard' : req.path,
          appLabel: config.appLabel
        })
      );
    })
    .catch(() => {
      if (!res.headersSent) res.status(403).end('Access denied');
    });
};

function sendOutage(res, { retryUrl, logoutMode = false }) {
  res.status(503);
  res.setHeader('Retry-After', '5');
  res.type('html').send(
    views.renderOutage({
      keycloakUrl: config.keycloakUrl,
      retryUrl,
      logoutMode,
      appLabel: config.appLabel
    })
  );
}

function idpGate(req, res, next) {
  if (req.kauth && req.kauth.grant) return next();
  checkIdp()
    .then((idpUp) => {
      if (idpUp) return next();
      return sendOutage(res, { retryUrl: req.originalUrl || '/' });
    })
    .catch(next);
}

function renderHomePage(req, res) {
  const isAuthenticated = Boolean(req.kauth && req.kauth.grant);
  const userData = isAuthenticated ? req.kauth.grant.access_token.content : null;
  res.send(
    views.renderHome({
      isAuthenticated,
      userData,
      otherAppUrl: config.otherAppUrl,
      keycloakUrl: config.keycloakUrl
    })
  );
}

app.get('/', renderHomePage);

app.get('/dashboard', idpGate, keycloak.protect(), (req, res) => {
  const userData = req.kauth.grant.access_token.content;
  res.send(
    views.renderDashboard({
      userData,
      otherAppUrl: config.otherAppUrl,
      keycloakUrl: config.keycloakUrl
    })
  );
});

app.get('/logout', async (req, res, next) => {
  try {
    const idToken =
      req.kauth && req.kauth.grant && req.kauth.grant.id_token
        ? req.kauth.grant.id_token.token
        : null;
    const redirectUri = `${req.protocol}://${req.get('host')}/`;
    const logoutUrl = new URL(
      `${config.keycloakUrl}/realms/${encodeURIComponent(config.realm)}/protocol/openid-connect/logout`
    );
    logoutUrl.searchParams.set('client_id', config.clientId);
    logoutUrl.searchParams.set('post_logout_redirect_uri', redirectUri);
    if (idToken) logoutUrl.searchParams.set('id_token_hint', idToken);

    await new Promise((resolve) => req.session.destroy(resolve));
    res.clearCookie(config.cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure
    });

    const idpUp = await checkIdp({ force: true });
    if (idpUp) return res.redirect(logoutUrl.toString());

    return res.status(503).setHeader('Retry-After', '5').type('html').send(
      views.renderOutage({
        keycloakUrl: config.keycloakUrl,
        retryUrl: logoutUrl.toString(),
        logoutMode: true,
        appLabel: config.appLabel
      })
    );
  } catch (error) {
    return next(error);
  }
});

app.use((req, res) => {
  res.status(404).send(views.renderNotFound());
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  console.error(`[${config.appName}] error no controlado: ${error.message}`);
  checkIdp({ force: true })
    .then((idpUp) => {
      if (res.headersSent) return;
      if (idpUp) {
        res.status(500).send(views.renderError());
        return;
      }
      sendOutage(res, { retryUrl: req.originalUrl || '/' });
    })
    .catch(() => {
      if (!res.headersSent) res.status(500).send(views.renderError());
    });
});

if (require.main === module) {
  app.listen(config.port, () => {
    console.log('\n  ╔══════════════════════════════════════════╗');
    console.log('  ║  🏢 Portal RRHH · TechCorp               ║');
    console.log('  ╠══════════════════════════════════════════╣');
    console.log(`  ║  Home:      http://localhost:${config.port}        ║`);
    console.log(`  ║  Dashboard: http://localhost:${config.port}/dashboard ║`);
    console.log(`  ║  Health:    http://localhost:${config.port}/healthz  ║`);
    console.log('  ╚══════════════════════════════════════════╝\n');
  });
}

module.exports = { app, config, checkIdp };
