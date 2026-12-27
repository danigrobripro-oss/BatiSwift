/**
 * BâtiSwift — Mesure d'audience conditionnée au consentement.
 * - Les événements ne sont envoyés qu'après un choix valide d'acceptation.
 * - Annule la requête en cours et vide la file locale au retrait.
 */
(function() {
  'use strict';

  if (window.BatiSwiftAudienceLoaded) return;
  window.BatiSwiftAudienceLoaded = true;

  var ENDPOINT_PATH = '/api/audience';
  var BATCH_INTERVAL_MS = 30000;
  var MAX_BATCH = 20;
  var MAX_QUEUE = 20;
  var MAX_SESSION_DURATION_MS = 86400000;

  function resolveEndpoint() {
    var base = '';
    if (typeof CONFIG !== 'undefined' && CONFIG && typeof CONFIG.API_URL === 'string') {
      base = CONFIG.API_URL;
    } else if (window.CONFIG && typeof window.CONFIG.API_URL === 'string') {
      base = window.CONFIG.API_URL;
    }
    return (base ? base.replace(/\/+$/, '') : '') + ENDPOINT_PATH;
  }
  var SAFE_PAGES = new Set([
    '/', '/index.html', '/404.html', '/achats.html', '/aide.html',
    '/artisan.html', '/artisan-public.html', '/carte.html', '/carte-client.html',
    '/cgu.html', '/cgv.html', '/client.html', '/client-dashboard.html',
    '/connexion.html', '/dashboard.html', '/forgot-password.html',
    '/inscription.html', '/leads.html', '/marketplace.html', '/mentions-legales.html',
    '/parametres.html', '/politique-confidentialite.html', '/profil.html',
    '/reset-password.html', '/stripe.html', '/tarifs.html', '/vitrine.html',
    '/app-ai/index.html', '/app-ai/modules/achats.html',
    '/app-ai/modules/chantier.html', '/app-ai/modules/coordination.html',
    '/app-ai/modules/qualification.html', '/app-ai/modules/travaux-sup.html'
  ]);
  var SAFE_EVENTS = new Set(['click_cta', 'outbound_click']);

  var consented = false;
  var queue = [];
  var timer = null;
  var activeRequest = null;
  var consentGeneration = 0;
  var pageStartTime = Date.now();

  function safePagePath() {
    // Seuls les chemins statiques connus sont transmis, jamais les paramètres ou fragments.
    var path = window.location.pathname;
    return SAFE_PAGES.has(path) ? path : '';
  }

  function isEnabled() {
    return typeof window.isCookieConsented === 'function' && window.isCookieConsented('audience');
  }

  function enable() {
    if (consented) return;
    consented = true;
    if (!timer) {
      timer = setInterval(flush, BATCH_INTERVAL_MS);
    }
    trackPageView();
  }

  function disable() {
    consented = false;
    consentGeneration += 1;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (activeRequest && activeRequest.controller) {
      activeRequest.controller.abort();
    }
    activeRequest = null;
    queue = [];
  }

  function trackPageView() {
    if (!consented) return;
    var event = {
      t: 'pageview',
      ts: Date.now()
    };
    var path = safePagePath();
    if (path) event.p = path;
    queue.push(event);
  }

  function trackEvent(name) {
    if (!consented || !SAFE_EVENTS.has(name)) return;
    queue.push({ t: 'event', en: name, ts: Date.now() });
    if (queue.length >= MAX_QUEUE) flush();
  }

  function flush() {
    if (!consented || activeRequest || queue.length === 0) return;
    var batch = queue.splice(0, MAX_BATCH);
    var generation = consentGeneration;
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var requestState = { controller: controller };
    activeRequest = requestState;
    var options = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events: batch, ts: Date.now() }),
      keepalive: true,
      credentials: 'omit'
    };
    if (controller) options.signal = controller.signal;

    var request;
    try {
      request = fetch(resolveEndpoint(), options);
    } catch (e) {
      activeRequest = null;
      if (consented && generation === consentGeneration) queue = batch.concat(queue);
      return;
    }

    Promise.resolve(request).catch(function() {
      // Une requête annulée ou issue d'un ancien choix ne doit pas repeupler la file.
      if (consented && generation === consentGeneration && activeRequest === requestState) {
        queue = batch.concat(queue);
      }
    }).then(function() {
      if (activeRequest === requestState) activeRequest = null;
    });
  }

  function init() {
    document.addEventListener('cookie:consent', function(evt) {
      var c = evt.detail && evt.detail.consent ? evt.detail.consent : {};
      var audience = c.audience === true || !!(c.categories && c.categories.audience === true);
      if (audience) enable();
      else disable();
    });

    if (isEnabled()) enable();

    document.addEventListener('click', function(e) {
      if (!consented) return;
      var a = e.target.closest('a[href]');
      if (!a) return;
      var href = a.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('/') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
      trackEvent('outbound_click');
    });

    window.addEventListener('beforeunload', function() {
      if (!consented) return;
      var duration = Math.min(MAX_SESSION_DURATION_MS, Math.max(0, Date.now() - pageStartTime));
      var sessionEvent = { t: 'session', d: duration, ts: Date.now() };
      var path = safePagePath();
      if (path) sessionEvent.p = path;
      queue.push(sessionEvent);
      flush();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.BatiSwiftAudience = {
    track: trackEvent,
    enabled: function() { return consented; },
    flush: flush
  };
})();
