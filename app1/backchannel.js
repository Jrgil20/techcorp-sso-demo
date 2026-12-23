'use strict';

const crypto = require('node:crypto');

const BACKCHANNEL_EVENT = 'http://schemas.openid.net/event/backchannel-logout';
const ALGORITHMS = {
  RS256: 'RSA-SHA256',
  RS384: 'RSA-SHA384',
  RS512: 'RSA-SHA512'
};

function decodeJwtSegment(segment) {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
}

/**
 * Receptor mínimo de OIDC Back-Channel Logout.
 *
 * Keycloak envía un `logout_token` firmado (JWT) al registrar la sesión SSO;
 * aquí se valida su firma contra el JWKS del realm y se revoca el `sid`
 * (o `sub`) para que la próxima petición de la app destruya su sesión local.
 * Esto completa el Single Logout real entre apps independientes sin
 * compartir estado entre ellas.
 */
function createBackchannelLogout({ keycloakUrl, realm, clientId, timeoutMs = 3000 }) {
  const issuer = `${keycloakUrl}/realms/${realm}`;
  const jwksUrl = `${issuer}/protocol/openid-connect/certs`;
  const revokedSids = new Map();
  const revokedSubs = new Map();
  let jwksCache = { keys: [], fetchedAt: 0 };

  async function fetchJwks({ force = false } = {}) {
    const now = Date.now();
    if (!force && jwksCache.keys.length > 0 && now - jwksCache.fetchedAt < 5 * 60 * 1000) {
      return jwksCache.keys;
    }
    const response = await fetch(jwksUrl, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!response.ok) throw new Error(`JWKS respondió HTTP ${response.status}`);
    const body = await response.json();
    if (!body || !Array.isArray(body.keys)) throw new Error('JWKS inválido');
    jwksCache = { keys: body.keys, fetchedAt: Date.now() };
    return jwksCache.keys;
  }

  async function getSigningKey(kid) {
    let keys = await fetchJwks();
    let jwk = keys.find((key) => key.kid === kid);
    if (!jwk) {
      keys = await fetchJwks({ force: true });
      jwk = keys.find((key) => key.kid === kid);
    }
    if (!jwk) throw new Error('No se encontró la clave de firma del logout token');
    return crypto.createPublicKey({ key: jwk, format: 'jwk' });
  }

  function pruneRevoked() {
    const now = Date.now();
    for (const [sid, expiresAt] of revokedSids) {
      if (expiresAt <= now) revokedSids.delete(sid);
    }
    for (const [sub, expiresAt] of revokedSubs) {
      if (expiresAt <= now) revokedSubs.delete(sub);
    }
  }

  async function verifyLogoutToken(token) {
    if (typeof token !== 'string' || token.trim() === '') {
      throw new Error('logout_token ausente');
    }
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('logout_token malformado');

    let header;
    let payload;
    try {
      header = decodeJwtSegment(parts[0]);
      payload = decodeJwtSegment(parts[1]);
    } catch {
      throw new Error('logout_token no decodificable');
    }

    const verifyAlgorithm = ALGORITHMS[header.alg];
    if (!verifyAlgorithm) throw new Error(`Algoritmo no soportado: ${header.alg}`);

    const publicKey = await getSigningKey(header.kid);
    const signatureOk = crypto.verify(
      verifyAlgorithm,
      Buffer.from(`${parts[0]}.${parts[1]}`),
      publicKey,
      Buffer.from(parts[2], 'base64url')
    );
    if (!signatureOk) throw new Error('Firma del logout_token inválida');

    if (payload.iss !== issuer) throw new Error('issuer inesperado');
    const audience = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audience.includes(clientId)) throw new Error('audience no corresponde al cliente');

    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= now) throw new Error('logout_token expirado');
    if (typeof payload.iat !== 'number' || payload.iat > now + 60) throw new Error('iat inválido');
    if (payload.nonce !== undefined) throw new Error('logout_token no debe incluir nonce');
    if (!payload.events || typeof payload.events !== 'object' || !payload.events[BACKCHANNEL_EVENT]) {
      throw new Error('events de back-channel logout ausente');
    }
    if (!payload.sid && !payload.sub) throw new Error('logout_token sin sid ni sub');
    return payload;
  }

  async function handleBackchannelLogout(req, res) {
    try {
      const body = req.body;
      let token = null;
      if (body && typeof body === 'object') {
        token = body.logout_token || body.token || null;
      } else if (typeof body === 'string') {
        token = body.trim();
      }
      const payload = await verifyLogoutToken(token);
      const expiresAt = (payload.exp * 1000) + 60000;
      if (payload.sid) {
        revokedSids.set(payload.sid, expiresAt);
      } else if (payload.sub) {
        // Sin sid solo podemos revocar por usuario (logout global del subject).
        revokedSubs.set(payload.sub, expiresAt);
      }
      pruneRevoked();
      res.status(200).json({ ok: true, revoked: Boolean(payload.sid || payload.sub) });
    } catch (error) {
      console.warn(`[backchannel-logout] token rechazado: ${error.message}`);
      res.status(400).json({ error: 'invalid_logout_token' });
    }
  }

  function isSessionRevoked(accessTokenContent) {
    pruneRevoked();
    if (!accessTokenContent) return false;
    if (accessTokenContent.sid && revokedSids.has(accessTokenContent.sid)) return true;
    if (accessTokenContent.sub && revokedSubs.has(accessTokenContent.sub)) return true;
    return false;
  }

  function revokeMiddleware(req, res, next) {
    const grant = req.kauth && req.kauth.grant;
    if (!grant || !grant.access_token || !isSessionRevoked(grant.access_token.content)) {
      return next();
    }
    const finish = () => {
      if (req.kauth) delete req.kauth.grant;
      next();
    };
    if (req.session) return req.session.destroy(finish);
    return finish();
  }

  return {
    handleBackchannelLogout,
    revokeMiddleware,
    verifyLogoutToken,
    isSessionRevoked,
    revokedSids,
    revokedSubs
  };
}

module.exports = { createBackchannelLogout, BACKCHANNEL_EVENT };
