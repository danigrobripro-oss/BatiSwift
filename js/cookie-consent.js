/**
 * BâtiSwift — Gestionnaire de consentement Cookies & Traceurs.
 * Gère le consentement par catégorie : essentiel (toujours activé) et audience (optionnel).
 */
(function() {
  'use strict';

  if (window.BatiSwiftCookieConsentLoaded) return;
  window.BatiSwiftCookieConsentLoaded = true;

  var STORAGE_KEY = 'batiswift_cookie_consent';
  var CONSENT_VERSION = '1.0';
  var lastFocusedElement = null;

  function normalizeCategories(value) {
    if (!value || typeof value !== 'object') return null;
    var source = value.categories && typeof value.categories === 'object'
      ? value.categories
      : value;
    if (typeof source.audience !== 'boolean') return null;
    return { essential: true, audience: source.audience };
  }

  function getConsent() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      var categories = normalizeCategories(parsed);
      if (!categories) return null;
      return {
        essential: true,
        audience: categories.audience,
        version: parsed && typeof parsed.version === 'string' ? parsed.version : null,
        date: parsed && typeof parsed.date === 'string' ? parsed.date : null
      };
    } catch (e) {
      return null;
    }
  }

  function removeBanner() {
    var banner = document.getElementById('batiswift-cookie-banner');
    if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
  }

  function closeBanner() {
    removeBanner();
    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      lastFocusedElement.focus();
    }
    lastFocusedElement = null;
  }

  function setConsent(categories) {
    var normalized = normalizeCategories(categories);
    if (!normalized) return;
    var consent = {
      essential: true,
      audience: normalized.audience,
      version: CONSENT_VERSION,
      date: new Date().toISOString()
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(consent));
    } catch (e) {}
    document.dispatchEvent(new CustomEvent('cookie:consent', {
      detail: { consent: consent }
    }));
    closeBanner();
  }

  function isConsented(category) {
    if (category === 'essential') return true;
    var consent = getConsent();
    return !!consent && consent.audience === true;
  }

  window.openCookieSettings = function() {
    lastFocusedElement = document.activeElement;
    removeBanner();
    createBanner(true);
  };

  window.isCookieConsented = function(category) {
    return isConsented(category);
  };

  function createBanner(isExplicit) {
    var consent = getConsent();
    if (consent && !isExplicit) return;
    removeBanner();

    var banner = document.createElement('div');
    banner.id = 'batiswift-cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-labelledby', 'batiswift-cookie-title');
    banner.setAttribute('aria-describedby', 'batiswift-cookie-description');
    banner.setAttribute('tabindex', '-1');
    banner.style.cssText = [
      'position:fixed',
      'bottom:20px',
      'left:20px',
      'right:20px',
      'max-width:540px',
      'margin:0 auto',
      'background:var(--card-bg, #1e1b29)',
      'color:var(--texte, #f3f3f5)',
      'border:1px solid rgba(255,255,255,0.15)',
      'border-radius:12px',
      'box-shadow:0 12px 36px rgba(0,0,0,0.4)',
      'padding:20px 24px',
      'z-index:99999',
      'font-family:system-ui,-apple-system,sans-serif',
      'font-size:0.92rem',
      'line-height:1.5'
    ].join(';');

    var audienceChecked = !!(consent && consent.audience === true);
    var currentChoice = consent
      ? (consent.audience ? 'Choix actuel : mesure d’audience acceptée.' : 'Choix actuel : mesure d’audience refusée.')
      : '';
    var buttonStyle = 'background:transparent;border:1px solid rgba(255,255,255,0.35);color:#fff;padding:10px 16px;border-radius:6px;cursor:pointer;font-size:0.88rem;font-weight:600;min-height:44px';

    banner.innerHTML = [
      '<div id="batiswift-cookie-title" style="font-weight:700;margin-bottom:8px;font-size:1rem">',
      '  Respect de votre vie privée',
      '</div>',
      '<div id="batiswift-cookie-description" style="color:rgba(255,255,255,0.85);margin-bottom:16px">',
      '  BâtiSwift utilise des traceurs essentiels au bon fonctionnement du site et, avec votre accord, des traceurs de mesure d’audience.',
      '  Vous pouvez modifier ou retirer votre choix à tout moment via « Gestion des cookies ».',
      '  Pour en savoir plus, consultez notre <a href="/politique-confidentialite.html#cookies" style="color:var(--bleu,#a77df5);text-decoration:underline">Politique de Confidentialité</a>.',
      '</div>',
      currentChoice ? '<p style="margin:0 0 12px;color:rgba(255,255,255,0.85)">' + currentChoice + '</p>' : '',
      '<div style="margin-bottom:16px;padding:12px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06)">',
      '  <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-size:0.88rem;color:#fff;margin:0">',
      '    <input type="checkbox" id="cookie-audience" style="accent-color:var(--bleu,#7138d5);width:18px;height:18px;margin:0" ' + (audienceChecked ? 'checked' : '') + '>',
      '    <span>Autoriser les traceurs de mesure d’audience</span>',
      '  </label>',
      '</div>',
      '<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end">',
      '  <button type="button" id="cookie-customize" style="' + buttonStyle + '">Personnaliser</button>',
      '  <button type="button" id="cookie-refuse" style="' + buttonStyle + '">Tout refuser</button>',
      '  <button type="button" id="cookie-accept" style="' + buttonStyle + '">Tout accepter</button>',
      isExplicit && consent ? '<button type="button" id="cookie-close" style="' + buttonStyle + '">Fermer</button>' : '',
      '</div>'
    ].join('');

    document.body.appendChild(banner);

    document.getElementById('cookie-accept').addEventListener('click', function() {
      setConsent({ essential: true, audience: true });
    });
    document.getElementById('cookie-refuse').addEventListener('click', function() {
      setConsent({ essential: true, audience: false });
    });
    document.getElementById('cookie-customize').addEventListener('click', function() {
      var audience = document.getElementById('cookie-audience').checked;
      setConsent({ essential: true, audience: audience });
    });
    var closeButton = document.getElementById('cookie-close');
    if (closeButton) {
      closeButton.addEventListener('click', closeBanner);
    }
    banner.addEventListener('keydown', function(event) {
      if (event.key === 'Escape' && isExplicit) {
        event.preventDefault();
        closeBanner();
      }
    });

    if (isExplicit) {
      var acceptButton = document.getElementById('cookie-accept');
      if (acceptButton) acceptButton.focus();
      else banner.focus();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { createBanner(false); });
  } else {
    createBanner(false);
  }
})();
