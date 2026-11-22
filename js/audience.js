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

  var consented = false;
  var queue = [];
  var timer = null;
  var pageStartTime = Date.now();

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
    flush();  // envoi final des événements en attente
    queue = [];
  }

  // ─── ÉVÉNEMENTS ───
  function trackPageView() {
    if (!consented) return;
    queue.push({
      t: 'pageview',
      p: window.location.pathname + window.location.search,
      r: document.referrer || '',
      w: window.screen.width,
      h: window.screen.height,
      ts: Date.now(),
      ua: navigator.userAgent.substring(0, 100)  // tronqué, pas d'identification précise
    });
  }

  function trackEvent(name, props) {
    if (!consented) return;
    queue.push(Object.assign({ t: 'event', en: name, ts: Date.now() }, props || {}));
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
      queue = batch.concat(queue);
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
      trackEvent('outbound_click', { to: href.substring(0, 200) });
    });

    // Tracking du temps passé sur la page (beforeunload)
    window.addEventListener('beforeunload', function() {
      if (!consented) return;
      var duration = Date.now() - pageStartTime;
      queue.push({ t: 'session', p: window.location.pathname, d: duration, ts: Date.now() });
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
