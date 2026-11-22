/**
 * BâtiSwift — Gestionnaire de consentement Cookies & Traceurs (Conforme RGPD / CNIL)
 * Gère le consentement par catégorie : essentiel (toujours activé) et audience (optionnel).
 */
(function() {
  var STORAGE_KEY = 'batiswift_cookie_consent';

  var CATEGORIES = {
    essential: true,      // toujours activé, ne nécessite pas de consentement
    audience: false       // nécessite le consentement de l'utilisateur
  };

  function getConsent() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch(e) {
      return null;
    }
  }

  function setConsent(categories) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(categories));
    } catch(e) {}
    var banner = document.getElementById('batiswift-cookie-banner');
    if (banner) {
      banner.style.opacity = '0';
      setTimeout(function() {
        if (banner.parentNode) banner.parentNode.removeChild(banner);
      }, 300);
    }
    document.dispatchEvent(new CustomEvent('cookie:consent', { detail: { consent: categories } }));
  }

  function isConsented(category) {
    var consent = getConsent();
    if (!consent) return false;
    if (category === 'essential') return true;
    return !!consent[category];
  }

  window.openCookieSettings = function() {
    var existing = document.getElementById('batiswift-cookie-banner');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    createBanner(true);
  };

  window.isCookieConsented = function(category) {
    return isConsented(category);
  };

  function createBanner(isExplicit) {
    var consent = getConsent();
    if (consent && !isExplicit) return;

    var banner = document.createElement('div');
    banner.id = 'batiswift-cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-live', 'polite');
    banner.setAttribute('aria-label', 'Gestion du consentement aux cookies');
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
      'line-height:1.5',
      'transition:opacity 0.3s ease, transform 0.3s ease',
      'transform:translateY(0)'
    ].join(';');

    var audienceChecked = consent ? (consent.audience !== false) : false;

    banner.innerHTML = [
      '<div style="font-weight:700;margin-bottom:8px;font-size:1rem;display:flex;align-items:center;gap:8px">',
      '  <span style="font-size:1.2rem">🍪</span> Respect de votre vie privée',
      '</div>',
      '<div style="color:rgba(255,255,255,0.85);margin-bottom:16px">',
      '  BâtiSwift utilise des cookies essentiels au bon fonctionnement du site et, avec votre accord, des traceurs de mesure d\u2019audience anonymis\u00e9e pour perfectionner nos services.',
      '  Pour en savoir plus, consultez notre <a href="/politique-confidentialite.html#cookies" style="color:var(--bleu,#a77df5);text-decoration:underline">Politique de Confidentialit\u00e9</a>.',
      '</div>',
      '<div style="margin-bottom:16px;padding:12px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06)">',
      '  <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-size:0.88rem;color:#fff;margin:0">',
      '    <input type="checkbox" id="cookie-audience" style="accent-color:var(--bleu,#7138d5);width:16px;height:16px;margin:0" ' + (audienceChecked ? 'checked' : '') + '>',
      '    <span>Autoriser les traceurs de mesure d\u2019audience (anonymis\u00e9s)</span>',
      '  </label>',
      '</div>',
      '<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end">',
      '  <button type="button" id="cookie-customize" style="background:transparent;border:1px solid rgba(255,255,255,0.25);color:#fff;padding:8px 16px;border-radius:6px;cursor:pointer;font-size:0.88rem;font-weight:600">Personnaliser</button>',
      '  <button type="button" id="cookie-refuse" style="background:transparent;border:1px solid rgba(255,255,255,0.25);color:#fff;padding:8px 16px;border-radius:6px;cursor:pointer;font-size:0.88rem;font-weight:600">Tout refuser</button>',
      '  <button type="button" id="cookie-accept" style="background:var(--bleu,#7138d5);border:none;color:#fff;padding:8px 18px;border-radius:6px;cursor:pointer;font-size:0.88rem;font-weight:600">Tout accepter</button>',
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
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { createBanner(false); });
  } else {
    createBanner(false);
  }
})();
