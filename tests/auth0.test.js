/**
 * Tests unitaires de js/auth0.js (BâtiSwift frontend).
 *
 * Exécution : node --test tests/auth0.test.js
 * Le module est chargé dans un contexte vm avec des globals navigateur
 * factices (sessionStorage, window, fetch, Session, CONFIG).
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { webcrypto } = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const AUTH0_SOURCE = fs.readFileSync(path.join(ROOT, 'js', 'auth0.js'), 'utf8');

function makeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function makeContext(overrides = {}) {
  const sessionStorage = makeStorage();
  const localStorage = makeStorage();
  const context = {
    console,
    URLSearchParams,
    TextEncoder,
    Uint8Array,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    crypto: webcrypto,
    sessionStorage,
    localStorage,
    CONFIG: {
      API_URL: 'https://agent-btp.test',
      TOKEN_KEY: 'batiswift_token',
      USER_KEY: 'batiswift_user',
      AUTH0_DOMAIN: 'dev-test.auth0.com',
      AUTH0_CLIENT_ID: 'spa-client-id',
      AUTH0_AUDIENCE: 'https://api.batiswift.com',
      AUTH0_SCOPE: 'openid profile email',
      AUTH0_REDIRECT_URI: 'https://batiswift.com/auth/callback.html',
      AUTH0_LOGOUT_RETURN_TO: 'https://batiswift.com/index.html',
    },
    window: {
      location: {
        href: '',
        search: '',
        assigned: null,
        assign(url) { this.assigned = url; },
        replace() {},
      },
    },
    Session: {
      saveCalls: [],
      save(token, user) { this.saveCalls.push({ token, user }); },
      getToken() { return 'internal-jwt'; },
    },
    fetch: async () => { throw new Error('fetch non configuré'); },
    ...overrides,
  };
  vm.createContext(context);
  vm.runInContext(AUTH0_SOURCE, context);
  return { context, sessionStorage, localStorage };
}

function jsonResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  };
}

test('getSafeRedirect n’accepte que des chemins locaux', () => {
  const { context } = makeContext();
  const auth0 = context.BatiSwiftAuth0;
  assert.strictEqual(auth0.getSafeRedirect('/dashboard.html'), '/dashboard.html');
  assert.strictEqual(auth0.getSafeRedirect('//evil.example.com'), null);
  assert.strictEqual(auth0.getSafeRedirect('https://evil.example.com'), null);
  assert.strictEqual(auth0.getSafeRedirect('/a:b'), null);
  assert.strictEqual(auth0.getSafeRedirect(''), null);
  assert.strictEqual(auth0.getSafeRedirect(null), null);
});

test('isConfigured dépend du Client ID (aucun secret requis)', () => {
  const { context } = makeContext();
  assert.strictEqual(context.BatiSwiftAuth0.isConfigured(), true);
  context.CONFIG.AUTH0_CLIENT_ID = '';
  assert.strictEqual(context.BatiSwiftAuth0.isConfigured(), false);
});

test('login redirige vers /authorize avec PKCE, state, nonce et audience', async () => {
  const { context, sessionStorage } = makeContext();
  await context.BatiSwiftAuth0.login('/dashboard.html');
  const assigned = context.window.location.assigned;
  assert.ok(assigned.startsWith('https://dev-test.auth0.com/authorize?'));
  const params = new URLSearchParams(assigned.split('?')[1]);
  assert.strictEqual(params.get('response_type'), 'code');
  assert.strictEqual(params.get('client_id'), 'spa-client-id');
  assert.strictEqual(params.get('redirect_uri'), 'https://batiswift.com/auth/callback.html');
  assert.strictEqual(params.get('audience'), 'https://api.batiswift.com');
  assert.strictEqual(params.get('code_challenge_method'), 'S256');
  assert.ok(params.get('code_challenge'));
  assert.ok(params.get('state'));
  assert.ok(params.get('nonce'));
  const tx = JSON.parse(sessionStorage.getItem(context.BatiSwiftAuth0.TX_KEY));
  assert.strictEqual(tx.state, params.get('state'));
  assert.strictEqual(tx.returnTo, '/dashboard.html');
  assert.ok(tx.verifier.length >= 43);
});

test('login neutralise une returnTo externe', async () => {
  const { context, sessionStorage } = makeContext();
  await context.BatiSwiftAuth0.login('https://evil.example.com');
  const tx = JSON.parse(sessionStorage.getItem(context.BatiSwiftAuth0.TX_KEY));
  assert.strictEqual(tx.returnTo, '/');
});

test('handleCallback sans transaction est refusé', async () => {
  const { context } = makeContext();
  context.window.location.search = '?code=abc&state=xyz';
  const result = await context.BatiSwiftAuth0.handleCallback();
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.error, 'missing_transaction');
});

test('handleCallback refuse un state invalide et consomme la transaction', async () => {
  const { context, sessionStorage } = makeContext();
  const auth0 = context.BatiSwiftAuth0;
  sessionStorage.setItem(auth0.TX_KEY, JSON.stringify({
    state: 'right', nonce: 'n', verifier: 'v', returnTo: '/',
  }));
  context.window.location.search = '?code=abc&state=wrong';
  const result = await auth0.handleCallback();
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.error, 'invalid_state');
  assert.strictEqual(sessionStorage.getItem(auth0.TX_KEY), null);
});

test('handleCallback échange le code, puis l’Access Token contre le JWT interne', async () => {
  const calls = [];
  const { context, sessionStorage } = makeContext({
    fetch: async (url, options) => {
      calls.push({ url, options });
      if (url.includes('/oauth/token')) {
        return jsonResponse(200, { access_token: 'auth0-access-token', id_token: 'id-token-ne-pas-utiliser' });
      }
      if (url.endsWith('/api/auth/exchange')) {
        return jsonResponse(200, { token: 'internal-jwt', artisan: { id: 42 } });
      }
      throw new Error('URL inattendue ' + url);
    },
  });
  const auth0 = context.BatiSwiftAuth0;
  sessionStorage.setItem(auth0.TX_KEY, JSON.stringify({
    state: 'right', nonce: 'n', verifier: 'verifier-123', returnTo: '/dashboard.html',
  }));
  context.window.location.search = '?code=auth-code&state=right';

  const result = await auth0.handleCallback();
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.returnTo, '/dashboard.html');
  assert.strictEqual(context.Session.saveCalls.length, 1);
  assert.strictEqual(context.Session.saveCalls[0].token, 'internal-jwt');

  // Le backend reçoit l’Access Token, jamais l’ID Token.
  const exchangeCall = calls.find((c) => c.url.endsWith('/api/auth/exchange'));
  const body = JSON.parse(exchangeCall.options.body);
  assert.strictEqual(body.access_token, 'auth0-access-token');
  assert.ok(!('id_token' in body));

  // Rejeu impossible : la transaction a été consommée.
  const replay = await auth0.handleCallback();
  assert.strictEqual(replay.error, 'missing_transaction');
});

test('handleCallback sans compte associé conserve le jeton pour la liaison', async () => {
  const { context, sessionStorage } = makeContext({
    fetch: async (url) => {
      if (url.includes('/oauth/token')) {
        return jsonResponse(200, { access_token: 'auth0-access-token' });
      }
      return jsonResponse(409, { code: 'AUTH0_ASSOCIATION_REQUIRED' });
    },
  });
  const auth0 = context.BatiSwiftAuth0;
  sessionStorage.setItem(auth0.TX_KEY, JSON.stringify({
    state: 'right', nonce: 'n', verifier: 'v', returnTo: '/',
  }));
  context.window.location.search = '?code=auth-code&state=right';

  const result = await auth0.handleCallback();
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.error, 'association_required');
  assert.strictEqual(
    sessionStorage.getItem(auth0.PENDING_LINK_KEY), 'auth0-access-token'
  );
  assert.strictEqual(context.Session.saveCalls.length, 0);
});

test('linkPendingAccessToken utilise le JWT interne en Bearer', async () => {
  const calls = [];
  const { context, sessionStorage } = makeContext({
    fetch: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse(200, { success: true, artisan: { id: 42 } });
    },
  });
  const auth0 = context.BatiSwiftAuth0;
  sessionStorage.setItem(auth0.PENDING_LINK_KEY, 'auth0-access-token');

  const result = await auth0.linkPendingAccessToken();
  assert.strictEqual(result.ok, true);
  const call = calls[0];
  assert.ok(call.url.endsWith('/api/auth/link'));
  assert.strictEqual(call.options.headers.Authorization, 'Bearer internal-jwt');
  assert.strictEqual(JSON.parse(call.options.body).access_token, 'auth0-access-token');
  assert.strictEqual(sessionStorage.getItem(auth0.PENDING_LINK_KEY), null);
});

test('linkPendingAccessToken sans jeton en attente ne fait rien', async () => {
  const { context } = makeContext();
  const result = await context.BatiSwiftAuth0.linkPendingAccessToken();
  assert.strictEqual(result.skipped, true);
});

test('logout redirige vers Auth0 /v2/logout quand configuré', () => {
  const { context } = makeContext();
  context.BatiSwiftAuth0.logout();
  const assigned = context.window.location.assigned;
  assert.ok(assigned.startsWith('https://dev-test.auth0.com/v2/logout?'));
  const params = new URLSearchParams(assigned.split('?')[1]);
  assert.strictEqual(params.get('client_id'), 'spa-client-id');
  assert.strictEqual(params.get('returnTo'), 'https://batiswift.com/index.html');
});

test('logout sans configuration conserve le comportement historique', () => {
  const { context } = makeContext();
  context.CONFIG.AUTH0_CLIENT_ID = '';
  context.BatiSwiftAuth0.logout();
  assert.strictEqual(context.window.location.href, '/index.html');
  assert.strictEqual(context.window.location.assigned, null);
});

test('handleCallback gère les erreurs Auth0 et réseau', async () => {
  const { context } = makeContext();
  context.window.location.search = '?error=access_denied&error_description=Annul%C3%A9';
  const denied = await context.BatiSwiftAuth0.handleCallback();
  assert.strictEqual(denied.error, 'auth0_error');

  const { context: netContext, sessionStorage } = makeContext({
    fetch: async () => { throw new Error('network down'); },
  });
  sessionStorage.setItem(netContext.BatiSwiftAuth0.TX_KEY, JSON.stringify({
    state: 'right', nonce: 'n', verifier: 'v', returnTo: '/',
  }));
  netContext.window.location.search = '?code=abc&state=right';
  const failed = await netContext.BatiSwiftAuth0.handleCallback();
  assert.strictEqual(failed.error, 'network_error');
});
