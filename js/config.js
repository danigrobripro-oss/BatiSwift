/**
 * BâtiSwift — config.js
 * UNIQUEMENT les constantes de configuration.
 * Doit être chargé EN PREMIER sur toutes les pages.
 */
const CONFIG = {
  API_URL:   (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
               ? 'http://localhost:8000'
               : 'https://agent-btp.onrender.com',
  TOKEN_KEY:   'batiswift_token',
  USER_KEY:    'batiswift_user',
  CONTEXT_KEY: 'batiswift_context',
  VERSION:     '2.0.0',

  // ─── AUTH0 (Authorization Code + PKCE, aucun secret dans le frontend) ──
  // Client ID de l'application SPA « BâtiSwift » dans Auth0 (valeur publique,
  // non secrète). Google et Apple restent désactivés : la connexion publique
  // repose sur le compte BâtiSwift classique ou sur ce fournisseur Auth0.
  AUTH0_DOMAIN:   'dev-zh1dj2euowm8g574.eu.auth0.com',
  AUTH0_CLIENT_ID: 'SsuoSVVOF7XIhdBhe9gPE41eyaga7Hr6',
  AUTH0_AUDIENCE: 'https://api.batiswift.com',
  AUTH0_SCOPE:    'openid profile email',
  AUTH0_REDIRECT_URI: (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
                        ? window.location.origin + '/auth/callback.html'
                        : 'https://batiswift.com/auth/callback.html',
  AUTH0_LOGOUT_RETURN_TO: (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
                        ? window.location.origin + '/index.html'
                        : 'https://batiswift.com/index.html',
};