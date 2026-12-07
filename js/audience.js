/**
 * BâtiSwift — Mesure d'audience (RGPD-friendly, sans prestataire tiers)
 * - Ne se active qu'après consentement explicite (catégorie 'audience')
 * - Ne collecte aucune donnée personnelle (pas d'email, pas de nom, pas d'IP)
 * - Envoie des beacons anonymisés à l'endpoint /api/audience
 * - Respecte le retrait du consentement (événement cookie:consent)
 */
(function() {
  'use strict';

  var ENDPOINT = '/api/audience';
  var BATCH_INTERVAL_MS = 30000;  // envoi par lots toutes les 30s
  var MAX_QUEUE = 50;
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
  var pageStartTime = Date.now();

  function safePagePath() {
    // Whitelist only known static pages; query, fragment and dynamic identifiers never pass.
    var path = window.location.pathname;
    return SAFE_PAGES.has(path) ? path : '';
  }

  function isEnabled() {
    return typeof window.isCookieConsented === 'function' && window.isCookieConsented('audience');
  }

  function enable() {
    consented = true;
    if (!timer) {
      timer = setInterval(flush, BATCH_INTERVAL_MS);
    }
    trackPageView();
  }

  function disable() {
    consented = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    // Le retrait du consentement annule aussi les événements pas encore envoyés.
    queue = [];
  }

  // ─── ÉVÉNEMENTS ───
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

  // ─── ENVOI ───
  function flush() {
    if (!consented || queue.length === 0) return;
    var batch = queue.splice(0, queue.length);
    var payload = { events: batch, ts: Date.now() };
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
      credentials: 'omit'
    }).catch(function() {
      // silencieux : l'audience ne doit jamais bloquer l'utilisateur
      // on remet les événements en queue pour un prochain essai
      if (consented) queue = batch.concat(queue);
    });
  }

  // ─── INITIALISATION ───
  function init() {
    // Écoute le consentement cookie (événement dispatché par cookie-consent.js)
    document.addEventListener('cookie:consent', function(evt) {
      var c = evt.detail && evt.detail.consent ? evt.detail.consent : {};
      if (c.audience && !consented) {
        enable();
      } else if (!c.audience && consented) {
        disable();
      }
    });

    // Si déjà consenti au chargement (rechargement de page)
    if (isEnabled() && !consented) {
      enable();
    }

    // Tracking des clics sur les liens sortants (optionnel, anonymisé)
    document.addEventListener('click', function(e) {
      if (!consented) return;
      var a = e.target.closest('a[href]');
      if (!a) return;
      var href = a.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('/') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
      // The event count is useful; the destination URL may contain identifiers or tokens.
      trackEvent('outbound_click');
    });

    // Tracking du temps passé sur la page (beforeunload)
    window.addEventListener('beforeunload', function() {
      if (!consented) return;
      var duration = Date.now() - pageStartTime;
      var sessionEvent = { t: 'session', d: duration, ts: Date.now() };
      var path = safePagePath();
      if (path) sessionEvent.p = path;
      queue.push(sessionEvent);
      flush();
    });

    trackPageView();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.BatiSwiftAudience = {
    track: trackEvent,
    enabled: function() { return consented; }
  };
})();
