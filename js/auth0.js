/**
 * BâtiSwift — auth0.js
 * Connexion Auth0 : Authorization Code + PKCE, AUCUN Client Secret.
 *
 * Chaîne de confiance :
 *   /authorize (PKCE) → /oauth/token (Access Token) → Agent BTP
 *   /api/auth/exchange → JWT interne → Session.save()
 *
 * Règles de sécurité :
 * - Seul l'Access Token est envoyé à Agent BTP ; l'ID Token n'est jamais
 *   utilisé pour l'API.
 * - Le ``state`` est vérifié et la transaction est à usage unique (CSRF/rejeu).
 * - Les redirections sont validées (chemin local uniquement).
 * - Si aucun compte n'est associé, l'Access Token est conservé temporairement
 *   en sessionStorage pour une liaison après connexion email/mot de passe.
 */
var BatiSwiftAuth0 = (function () {
  'use strict';

  var TX_KEY = 'batiswift_auth0_tx';
  var PENDING_LINK_KEY = 'batiswift_auth0_pending_link';

  function isConfigured() {
    return !!(CONFIG.AUTH0_DOMAIN && CONFIG.AUTH0_CLIENT_ID);
  }

  /** Redirection locale uniquement (même règle que connexion.html). */
  function getSafeRedirect(value) {
    if (!value || typeof value !== 'string') return null;
    if (!value.startsWith('/') || value.startsWith('//') || value.indexOf(':') !== -1) return null;
    return value;
  }

  function _randomString(length) {
    var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
    var values = new Uint8Array(length);
    crypto.getRandomValues(values);
    var out = '';
    for (var i = 0; i < length; i++) out += chars[values[i] % chars.length];
    return out;
  }

  function _base64url(buffer) {
    var bytes = new Uint8Array(buffer);
    var str = '';
    for (var i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
    return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function _codeChallenge(verifier) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
      .then(_base64url);
  }

  /** Lance la connexion Auth0 (redirection vers /authorize). */
  function login(returnTo) {
    if (!isConfigured()) {
      window.location.href = '/connexion.html?auth0=unconfigured';
      return Promise.resolve();
    }
    var state = _randomString(32);
    var nonce = _randomString(32);
    var verifier = _randomString(64);
    var tx = {
      state: state,
      nonce: nonce,
      verifier: verifier,
      returnTo: getSafeRedirect(returnTo) || '/'
    };
    sessionStorage.setItem(TX_KEY, JSON.stringify(tx));
    return _codeChallenge(verifier).then(function (challenge) {
      var params = new URLSearchParams({
        response_type: 'code',
        client_id: CONFIG.AUTH0_CLIENT_ID,
        redirect_uri: CONFIG.AUTH0_REDIRECT_URI,
        scope: CONFIG.AUTH0_SCOPE,
        state: state,
        nonce: nonce,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        audience: CONFIG.AUTH0_AUDIENCE
      });
      window.location.assign('https://' + CONFIG.AUTH0_DOMAIN + '/authorize?' + params.toString());
    });
  }

  /**
   * Traite le callback Auth0. Retourne un objet résultat ; ne redirige pas
   * lui-même (la page callback s'en charge pour rester testable).
   */
  function handleCallback() {
    var params = new URLSearchParams(window.location.search);
    var auth0Error = params.get('error');
    if (auth0Error) {
      return Promise.resolve({
        ok: false,
        error: 'auth0_error',
        description: params.get('error_description') || auth0Error
      });
    }

    var code = params.get('code');
    var state = params.get('state');
    var raw = sessionStorage.getItem(TX_KEY);
    if (!raw) return Promise.resolve({ ok: false, error: 'missing_transaction' });
    var tx = JSON.parse(raw);
    // Consommation immédiate : une transaction ne peut être rejouée.
    sessionStorage.removeItem(TX_KEY);
    if (!code || !state || state !== tx.state) {
      return Promise.resolve({ ok: false, error: 'invalid_state' });
    }

    return fetch('https://' + CONFIG.AUTH0_DOMAIN + '/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: CONFIG.AUTH0_CLIENT_ID,
        code_verifier: tx.verifier,
        code: code,
        redirect_uri: CONFIG.AUTH0_REDIRECT_URI
      })
    }).then(function (tokenResponse) {
      if (!tokenResponse.ok) return { ok: false, error: 'token_exchange_failed' };
      return tokenResponse.json().then(function (tokens) {
        var accessToken = tokens.access_token;
        if (!accessToken) return { ok: false, error: 'missing_access_token' };
        // Échange contre le JWT interne ; AUCUN compte n'est créé ici.
        return fetch(CONFIG.API_URL + '/api/auth/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ access_token: accessToken })
        }).then(function (exchangeResponse) {
          return exchangeResponse.json().catch(function () { return {}; })
            .then(function (data) {
              if (exchangeResponse.status === 409 && data.code === 'AUTH0_ASSOCIATION_REQUIRED') {
                sessionStorage.setItem(PENDING_LINK_KEY, accessToken);
                return { ok: false, error: 'association_required', returnTo: tx.returnTo };
              }
              if (!exchangeResponse.ok) {
                return { ok: false, error: 'backend_exchange_failed', status: exchangeResponse.status };
              }
              Session.save(data.token, data.artisan);
              return { ok: true, returnTo: getSafeRedirect(tx.returnTo) || '/' };
            });
        });
      });
    }).catch(function () {
      return { ok: false, error: 'network_error' };
    });
  }

  /**
   * Après une connexion email/mot de passe réussie : si un Access Token
   * Auth0 est en attente, demande la liaison au backend (preuve de
   * propriété vérifiée côté serveur).
   */
  function linkPendingAccessToken() {
    var accessToken = sessionStorage.getItem(PENDING_LINK_KEY);
    if (!accessToken) return Promise.resolve({ ok: true, skipped: true });
    var token = Session.getToken();
    if (!token) return Promise.resolve({ ok: false, error: 'not_logged_in' });
    return fetch(CONFIG.API_URL + '/api/auth/link', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': 'Bearer ' + token
      },
      body: JSON.stringify({ access_token: accessToken })
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) {
          if (response.status === 403 || response.status === 409) {
            sessionStorage.removeItem(PENDING_LINK_KEY);
          }
          return { ok: false, error: data.code || 'link_failed', status: response.status };
        }
        sessionStorage.removeItem(PENDING_LINK_KEY);
        if (data.artisan) Session.save(token, data.artisan);
        return { ok: true };
      });
    }).catch(function () {
      return { ok: false, error: 'network_error' };
    });
  }

  /** Déconnexion locale + SSO Auth0 si configuré. */
  function logout() {
    if (isConfigured()) {
      var params = new URLSearchParams({
        client_id: CONFIG.AUTH0_CLIENT_ID,
        returnTo: CONFIG.AUTH0_LOGOUT_RETURN_TO
      });
      window.location.assign('https://' + CONFIG.AUTH0_DOMAIN + '/v2/logout?' + params.toString());
      return;
    }
    window.location.href = '/index.html';
  }

  return {
    isConfigured: isConfigured,
    login: login,
    handleCallback: handleCallback,
    linkPendingAccessToken: linkPendingAccessToken,
    logout: logout,
    getSafeRedirect: getSafeRedirect,
    TX_KEY: TX_KEY,
    PENDING_LINK_KEY: PENDING_LINK_KEY
  };
})();
