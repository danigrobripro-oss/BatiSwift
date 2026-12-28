/**
 * BâtiSwift — api.js
 * Couche réseau centralisée.
 * Chargé EN SECOND, après config.js.
 */

function getAntiSpamToken() {
  if (typeof window !== 'undefined' && window.BatiSwiftAntiSpam && typeof window.BatiSwiftAntiSpam.getToken === 'function') {
    return window.BatiSwiftAntiSpam.getToken();
  }
  try {
    const raw = sessionStorage.getItem('batiswift_submit_token');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.token === 'string' && parsed.expiresAt > Date.now()) {
      return parsed.token;
    }
  } catch (e) {}
  return null;
}

// ─── FETCH DE BASE ───────────────────────────────────────────
async function apiFetch(endpoint, options = {}, _retry = true) {
  const token = localStorage.getItem(CONFIG.TOKEN_KEY);
  const method = String(options.method || 'GET').toUpperCase();
  const retrySafe = ['GET', 'HEAD', 'OPTIONS'].includes(method);
  const isMutating = /^(POST|PUT|PATCH|DELETE)$/.test(method);
  // Jeton anti-spam généré côté client (js/anti-spam.js, sessionStorage)
  const antiSpamToken = isMutating ? getAntiSpamToken() : null;
  const url   = CONFIG.API_URL + endpoint;

  const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  if (options.headers) Object.assign(headers, options.headers);

  let bodyStr = options.body;
  // Ajoute le jeton anti-spam au corps JSON des requêtes modifiant des données
  if (isMutating) {
    if (bodyStr && typeof bodyStr === 'string') {
      try {
        const body = JSON.parse(bodyStr);
        if (body && typeof body === 'object' && !Array.isArray(body) && antiSpamToken) {
          body._submit_token = antiSpamToken;
          bodyStr = JSON.stringify(body);
          if (window.BatiSwiftAntiSpam && typeof window.BatiSwiftAntiSpam.rotateToken === 'function') {
            window.BatiSwiftAntiSpam.rotateToken();
          }
        }
      } catch (e) {}
    } else if (bodyStr == null && antiSpamToken) {
      bodyStr = JSON.stringify({ _submit_token: antiSpamToken });
      if (window.BatiSwiftAntiSpam && typeof window.BatiSwiftAntiSpam.rotateToken === 'function') {
        window.BatiSwiftAntiSpam.rotateToken();
      }
    }
  }

  // Timeout 60s (Render free tier peut mettre 30-60s à réveiller le service)
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);

  let res;
  try {
    res = await fetch(url, { ...options, method, body: bodyStr, headers, signal: controller.signal });
  } catch (e) {
    clearTimeout(timer);
    // Si première tentative et erreur réseau → retry unique après 3s
    if (_retry && retrySafe) {
      await new Promise(r => setTimeout(r, 3000));
      return apiFetch(endpoint, options, false);
    }
    if (e.name === 'AbortError') {
      throw new Error('Le serveur met trop de temps à répondre. Réessayez dans un instant.');
    }
    throw new Error('Connexion au serveur impossible. Vérifiez votre réseau ou réessayez dans un instant.');
  } finally {
    clearTimeout(timer);
  }

  let data = {};
  try { data = await res.json(); } catch {}

  if (!res.ok) {
    // Token expiré → déconnexion automatique
    if (res.status === 401) {
      localStorage.removeItem(CONFIG.TOKEN_KEY);
      localStorage.removeItem(CONFIG.USER_KEY);
      if (!window.location.pathname.includes('connexion')) {
        window.location.href = '/connexion.html?expired=1';
      }
    }
    throw new Error(data.error || ('Erreur serveur ' + res.status));
  }

  return data;
}

// ─── OBJET API — tous les endpoints du backend ───────────────
const API = {

  // ─── Méthodes génériques (GET, POST, PUT, DELETE) ──────────
  get: function(endpoint, options) {
    return apiFetch(endpoint, Object.assign({ method: 'GET' }, options || {}));
  },

  post: function(endpoint, body, options) {
    return apiFetch(endpoint, Object.assign({
      method: 'POST',
      body: JSON.stringify(body)
    }, options || {}));
  },

  put: function(endpoint, body, options) {
    return apiFetch(endpoint, Object.assign({
      method: 'PUT',
      body: JSON.stringify(body)
    }, options || {}));
  },

  delete: function(endpoint, options) {
    return apiFetch(endpoint, Object.assign({ method: 'DELETE' }, options || {}));
  },

  // Auth
  register: function(body) {
    return apiFetch('/api/artisan/register', { method: 'POST', body: JSON.stringify(body) });
  },
  login: function(email, password) {
    return apiFetch('/api/artisan/login', { method: 'POST', body: JSON.stringify({ email: email, password: password }) });
  },
  me: function() {
    return apiFetch('/api/me');
  },
  logout: function() {
    return apiFetch('/api/artisan/logout', { method: 'POST' });
  },
  updateProfile: function(body) {
    return apiFetch('/api/artisan/profile', {
      method: 'PUT',
      body: JSON.stringify(body)
    });
  },
  
  updateNotifs: function(body) {
    return apiFetch('/api/artisan/notifications', {
      method: 'PUT',
      body: JSON.stringify(body)
    });
  },
  
  // Notifications (LOT 5)
  getNotifications: function() {
    return apiFetch('/api/artisan/notifications');
  },
  getNotification: function(notificationId) {
    return apiFetch('/api/artisan/notifications/' + notificationId);
  },
  getNotificationCount: function() {
    return apiFetch('/api/artisan/notification-count');
  },
  markNotificationRead: function(notificationId) {
    return apiFetch('/api/artisan/notifications/mark-read/' + notificationId, { method: 'POST' });
  },
  getLeadNotifications: function(leadId) {
    return apiFetch('/api/leads/' + leadId + '/notifications');
  },
  
  updateSettings: function(body) {
    return apiFetch('/api/artisan/settings', {
      method: 'PUT',
      body: JSON.stringify(body)
    });
  },

  // ─── Agent IA (CORRIGÉ : utilise /api/client/request) ──────
  ask: function(message, historique, extras) {
    // On mappe 'message' → 'description' pour la route /api/client/request
    var body = Object.assign({ description: message, historique: historique || [] }, extras || {});
    return apiFetch('/api/client/request', { method: 'POST', body: JSON.stringify(body) });
  },

  // Leads
  leadsAvailable: function() {
    return apiFetch('/api/leads/available');
  },
  artisanLeads: function() {
    return apiFetch('/api/artisan/leads');
  },
  // Demandes du client connecté (route sécurisée : filtrée par le JWT côté serveur)
  clientLeads: function() {
    return apiFetch('/api/client/leads');
  },
  // Renvoi de l'email de confirmation (route publique, par adresse email)
  resendConfirmation: function(email) {
    return apiFetch('/api/resend-confirmation', { method: 'POST', body: JSON.stringify({ email: email }) });
  },
  addTag: function(leadId, tag) {
    return apiFetch('/api/leads/' + leadId + '/tag', { method: 'POST', body: JSON.stringify({ tag: tag }) });
  },
  feedback: function(leadId, body) {
    return apiFetch('/api/leads/' + leadId + '/feedback', { method: 'POST', body: JSON.stringify(body) });
  },
  getQuote: function(leadId) {
    return apiFetch('/api/leads/' + leadId + '/quote');
  },
  relance: function(leadId, message) {
    return apiFetch('/api/leads/' + leadId + '/relance', { method: 'POST', body: JSON.stringify({ message: message || '' }) });
  },
  history: function(leadId) {
    return apiFetch('/api/leads/' + leadId + '/history');
  },

  // Stats & dashboard
  stats: function() {
    return apiFetch('/api/stats');
  },
  dashboardStats: function() {
    return apiFetch('/api/artisan/dashboard-stats');
  },

    // Paiement
    createPaymentIntent: function(leadId, requestKey) {
      return apiFetch('/api/create-payment-intent', {
        method: 'POST',
        headers: { 'Idempotency-Key': requestKey },
        body: JSON.stringify({ lead_id: leadId, request_key: requestKey })
      });
    },
  
    // Stripe Connect
    stripeStatus: function() {
      return apiFetch('/api/artisan/stripe/status');
    },
    stripeConnect: function() {
      return apiFetch('/api/artisan/stripe/connect', { method: 'POST' });
    },
  };
