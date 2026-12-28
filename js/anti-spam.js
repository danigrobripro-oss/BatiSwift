/**
 * BâtiSwift — Protection anti-spam (sans prestataire tiers)
 * - Honeypot : champ caché, les bots le remplissent, les humains non
 * - Timestamp : soumission trop rapide (< 2s) = probablement un bot
 * - Token de soumission : token unique généré au chargement, validé au submit
 * - Rate limiting simple : max 3 soumissions par minute par formulaire (sessionStorage)
 */
(function() {
  'use strict';

  var MIN_SUBMIT_DELAY_MS = 2000;       // délai minimum entre chargement et submit
  var MAX_SUBMISSIONS_PER_MIN = 3;      // max 3 soumissions par minute par formulaire
  var STORAGE_KEY_PREFIX = 'batiswift_antispam_';
  var TOKEN_KEY = 'batiswift_submit_token';
  var TOKEN_TTL_MS = 10 * 60 * 1000;    // token valide 10 minutes

  // ─── GÉNÉRATION DU TOKEN DE SOUMISSION ───
  function ensureToken() {
    var stored = sessionStorage.getItem(TOKEN_KEY);
    var now = Date.now();
    if (stored) {
      try {
        var parsed = JSON.parse(stored);
        if (parsed.expiresAt > now) return parsed.token;
      } catch(e) {}
    }
    var token = (Math.random().toString(36).substring(2, 15) +
                 Math.random().toString(36).substring(2, 15) +
                 now.toString(36));
    sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token: token, expiresAt: now + TOKEN_TTL_MS }));
    return token;
  }

  function rotateToken() {
    var now = Date.now();
    var token = (Math.random().toString(36).substring(2, 15) +
                 Math.random().toString(36).substring(2, 15) +
                 now.toString(36));
    try {
      sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token: token, expiresAt: now + TOKEN_TTL_MS }));
    } catch(e) {}
    return token;
  }

  function getToken() {
    var stored = sessionStorage.getItem(TOKEN_KEY);
    if (!stored) return null;
    try {
      var parsed = JSON.parse(stored);
      if (parsed.expiresAt > Date.now()) return parsed.token;
    } catch(e) {}
    return null;
  }

  // ─── RATE LIMITING (sessionStorage) ───
  function getSubmissions(formId) {
    var key = STORAGE_KEY_PREFIX + formId;
    try {
      var raw = sessionStorage.getItem(key);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      var now = Date.now();
      return arr.filter(function(ts) { return now - ts < 60000; }); // dernière minute
    } catch(e) { return []; }
  }

  function recordSubmission(formId) {
    var key = STORAGE_KEY_PREFIX + formId;
    var arr = getSubmissions(formId);
    arr.push(Date.now());
    try { sessionStorage.setItem(key, JSON.stringify(arr)); } catch(e) {}
  }

  function isRateLimited(formId) {
    return getSubmissions(formId).length >= MAX_SUBMISSIONS_PER_MIN;
  }

  // ─── HONEYPOT ───
  function addHoneypot(form) {
    if (form.querySelector('.antispam-honeypot')) return;
    var hp = document.createElement('input');
    hp.type = 'text';
    hp.name = 'website';
    hp.autocomplete = 'off';
    hp.tabIndex = -1;
    hp.className = 'antispam-honeypot';
    hp.style.cssText = 'position:absolute !important;left:-9999px !important;width:1px !important;height:1px !important;opacity:0 !important;overflow:hidden !important;margin:0 !important;padding:0 !important;border:0 !important;';
    hp.setAttribute('aria-hidden', 'true');
    hp.setAttribute('data-antispam', 'true');
    form.insertBefore(hp, form.firstChild);
  }

  function hasHoneypotFilled(form) {
    var hp = form.querySelector('.antispam-honeypot');
    return hp && hp.value.trim().length > 0;
  }

  // ─── VÉRIFICATION ANTI-SPAM ───
  function checkAntiSpam(form) {
    var formId = form.id || form.getAttribute('name') || 'unknown';

    // 1. Rate limiting
    if (isRateLimited(formId)) {
      return { ok: false, reason: 'Trop de soumissions. Veuillez patienter avant de réessayer.' };
    }

    // 2. Honeypot rempli
    if (hasHoneypotFilled(form)) {
      return { ok: false, reason: 'Soumission rejetée (anti-spam).' };
    }

    // 3. Timestamp : soumission trop rapide
    var loadTime = window.__batiswift_page_load_time || Date.now();
    if (Date.now() - loadTime < MIN_SUBMIT_DELAY_MS) {
      return { ok: false, reason: 'Soumission trop rapide. Veuillez patienter quelques instants.' };
    }

    // 4. Token de soumission
    var token = getToken();
    if (!token) {
      return { ok: false, reason: 'Jeton de sécurité manquant. Rafraîchissez la page.' };
    }

    return { ok: true, token: token, formId: formId };
  }

  // ─── INITIALISATION ───
  window.__batiswift_page_load_time = Date.now();

  function init() {
    ensureToken();

    document.querySelectorAll('form[data-antispam]').forEach(function(form) {
      addHoneypot(form);

      form.addEventListener('submit', function(e) {
        var result = checkAntiSpam(form);
        if (!result.ok) {
          e.preventDefault();
          e.stopImmediatePropagation();
          var alertId = form.getAttribute('data-alert-id') || 'alert-' + (form.id || 'form');
          var alertEl = document.getElementById(alertId);
          if (alertEl) {
            alertEl.textContent = result.reason;
            alertEl.className = 'alert alert-danger';
            alertEl.style.display = 'flex';
            setTimeout(function() { alertEl.style.display = 'none'; }, 5000);
          } else {
            toast(result.reason, 'danger');
          }
          return;
        }

        // Enregistre la soumission pour le rate limiting
        recordSubmission(result.formId);

        // Ajoute ou met à jour le token en champ caché pour transmission au backend
        var existingTokenField = form.querySelector('input[name="_submit_token"]');
        if (!existingTokenField) {
          var tf = document.createElement('input');
          tf.type = 'hidden';
          tf.name = '_submit_token';
          tf.value = result.token;
          form.appendChild(tf);
        } else {
          existingTokenField.value = result.token;
        }

        // Régénère un nouveau jeton après le cycle synchrone de soumission
        setTimeout(function() { rotateToken(); }, 0);
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Expose pour utilisation manuelle si besoin
  window.BatiSwiftAntiSpam = {
    check: checkAntiSpam,
    getToken: getToken,
    ensureToken: ensureToken,
    rotateToken: rotateToken
  };
})();
