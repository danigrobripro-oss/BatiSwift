/**
 * BâtiSwift — main.js
 * Injection header/footer + utilitaires globaux.
 * Chargé EN DERNIER, après session.js.
 */

// ─── INITIALISATION DU THÈME & FONDS BÂTISWIFT ───────────────
(function initBatiSwiftTheme() {
  try {
    var stored = localStorage.getItem("batiswift-theme");
    var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (stored === "dark" || (!stored && prefersDark)) {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.setAttribute("data-theme", "light");
    }
  } catch(e) {}
})();

// Fonction globale d'alternance de thème
window.toggleBatiSwiftTheme = function() {
  var isDark = document.documentElement.getAttribute("data-theme") === "dark";
  var newTheme = isDark ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", newTheme);
  try {
    localStorage.setItem("batiswift-theme", newTheme);
  } catch(e) {}
  document.dispatchEvent(new CustomEvent("theme:changed", { detail: { theme: newTheme } }));
  return newTheme;
};

// ─── INJECTION COMPOSANTS ────────────────────────────────────
async function loadComponent(containerId, filePath) {
  var container = document.getElementById(containerId);
  if (!container) return;
  try {
    var resp = await fetch(filePath, { cache: 'no-cache' });
    if (!resp.ok) return;
    container.innerHTML = await resp.text();
    // Réactive les scripts inline et les scripts externes insérés via innerHTML.
    for (const old of container.querySelectorAll('script')) {
      var s = document.createElement('script');
      for (const attribute of old.attributes) {
        s.setAttribute(attribute.name, attribute.value);
      }
      if (old.src) {
        s.async = false;
        await new Promise(function(resolve) {
          s.onload = resolve;
          s.onerror = resolve;
          old.parentNode.replaceChild(s, old);
        });
        continue;
      }
      s.textContent = old.textContent;
      old.parentNode.replaceChild(s, old);
    }
  } catch(e) {
    console.warn('Impossible de charger ' + filePath, e);
  }
}

async function initLayout() {
  var isMinimal = document.body.classList.contains('minimal-layout');
  var isClient = document.body.classList.contains('client-layout');
  var isPublic = document.body.classList.contains('public-layout');
  // <body class="no-header"> : page autonome (ex. sélection Client / Artisan).
  // Aucun header n'est injecté ; les autres pages ne sont pas concernées.
  var noHeader = document.body.classList.contains('no-header');
  var headerFile = '/header.html';
  if (isMinimal || isPublic) headerFile = '/header-minimal.html';
  else if (isClient) headerFile = '/header-client.html';
  if (!noHeader) {
    await loadComponent('header-container', headerFile);
    document.dispatchEvent(new Event('header:loaded'));
  }
  if (document.querySelector('[data-pro-only]')) {
    await Session.refreshProAccess();
  }
  Session.updateNav();
  highlightActiveNav();
  await loadComponent('footer-container', isMinimal ? '/footer-minimal.html' : '/footer.html');
}

function highlightActiveNav() {
  var current = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-link[href]').forEach(function(a) {
    var target = new URL(a.href, window.location.href).pathname.split('/').pop();
    a.classList.toggle('active', target === current);
  });
}

// ─── SCROLL REVEAL ───────────────────────────────────────────
function initReveal() {
  var els = document.querySelectorAll('.reveal');
  if (!els.length) return;
  var obs = new IntersectionObserver(function(entries) {
    entries.forEach(function(e, i) {
      if (e.isIntersecting) {
        setTimeout(function() { e.target.classList.add('visible'); }, i * 80);
        obs.unobserve(e.target);
      }
    });
  }, { threshold: 0.12 });
  els.forEach(function(el) { obs.observe(el); });
}

// ─── ALERTES ────────────────────────────────────────────────
function showAlert(id, message, type) {
  type = type || 'danger';
  var el = document.getElementById(id);
  if (!el) return;
  el.className = 'alert alert-' + type;
  el.textContent = message;
  el.style.display = 'flex';
  if (type === 'success') setTimeout(function() { el.style.display = 'none'; }, 5000);
}

function hideAlert(id) {
  var el = document.getElementById(id);
  if (el) el.style.display = 'none';
}

var _BS_ARROW_VB = '277.1 29.3 440.2 440.2';
var _BS_ARROW_D  = 'M393.167664,222.135361 C395.836517,216.346741 398.299530,210.879730 400.886688,205.472107 C402.713867,201.652969 401.828064,199.600952 397.687042,197.932022 C371.438080,187.353119 345.283661,176.539017 319.130066,165.725204 C317.242554,164.944763 315.608429,163.551605 313.856476,162.443344 C313.844757,161.916824 313.833008,161.390289 313.821289,160.863770 C317.229431,159.551041 320.562012,157.976562 324.057678,156.966873 C352.697083,148.694702 381.322418,140.368225 410.038605,132.368973 C446.290100,122.270676 482.635071,112.508537 518.916992,102.518913 C545.072021,95.317589 571.193542,87.994682 597.321899,80.696877 C604.207703,78.773628 611.004883,76.496323 617.952576,74.843231 C622.967957,73.649902 623.989197,75.065216 622.519165,80.126289 C611.607910,117.691093 600.536133,155.210022 589.808777,192.827225 C579.903259,227.562531 570.469543,262.432159 560.628113,297.186035 C552.963867,324.251465 545.015015,351.236572 537.094116,378.228424 C536.680847,379.636414 535.343628,380.773224 534.436646,382.036316 C533.194336,380.848877 531.400269,379.889954 530.798584,378.437195 C526.595764,368.289734 522.621338,358.047333 518.609131,347.821472 C512.529846,332.327362 506.569031,316.785889 500.366760,301.341309 C498.244965,296.057739 496.229919,295.575500 491.793060,299.283600 C487.721344,302.686523 484.038361,306.560974 480.245728,310.290283 C457.331512,332.821869 434.296814,355.233307 411.585815,377.968109 C398.506958,391.060669 386.558197,405.158081 376.635284,420.885620 C375.511597,422.666687 373.239960,423.723511 371.500641,425.116180 C370.167511,423.183594 367.908875,421.366638 367.650604,419.299713 C365.897430,405.269684 363.767761,391.215027 363.271515,377.115112 C362.350586,350.946106 363.755157,324.846710 368.990814,299.066650 C374.345795,272.698822 382.487366,247.220078 393.167664,222.135361 z';

function bsArrowInlineHtml(label) {
  if (window.BatiSwiftLoader && typeof window.BatiSwiftLoader.inlineHtml === 'function') {
    return window.BatiSwiftLoader.inlineHtml(label);
  }
  var safeLabel = label ? String(label).replace(/[&<>"']/g, function(c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  }) : '';
  return '<span class="bsl-inline"><span class="bsl-arrow bsl-arrow--inline" aria-hidden="true"><svg viewBox="' + _BS_ARROW_VB + '" focusable="false"><path fill="currentColor" d="' + _BS_ARROW_D + '"/></svg></span>' + (safeLabel ? '<span>' + safeLabel + '</span>' : '') + '</span>';
}

// ─── BOUTON LOADER ───────────────────────────────────────────
function btnLoading(btn, loading, fallback, label) {
  if (!btn) return;
  if (loading) {
    if (!btn._bslActive) {
      btn._txt = btn.innerHTML;
      btn._bslActive = true;
    }
    btn.innerHTML = bsArrowInlineHtml(label || '');
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
  } else {
    if (btn._bslActive) {
      btn.innerHTML = btn._txt || fallback || 'Envoyer';
      btn._bslActive = false;
    } else if (fallback) {
      btn.innerHTML = fallback;
    }
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
  }
}

// ─── TOAST ───────────────────────────────────────────────────
function toast(message, type, duration) {
  type = type || 'success';
  duration = duration || 3500;
  var colors = { success:'#10B981', danger:'#EF4444', warning:'#F59E0B', info:'#2B2B2B' };
  var t = document.createElement('div');
  t.style.cssText = [
    'position:fixed;bottom:24px;right:24px;z-index:9999',
    'background:' + (colors[type] || colors.info),
    'color:#fff;padding:13px 22px;border-radius:12px',
    'font-size:.9rem;font-weight:500',
    'box-shadow:0 8px 32px rgba(0,0,0,.2)',
    'max-width:340px;animation:fadeIn .3s ease both'
  ].join(';');
  t.innerHTML = message;
  document.body.appendChild(t);
  setTimeout(function() {
    t.style.opacity = '0';
    t.style.transform = 'translateY(10px)';
    t.style.transition = 'all .3s';
    setTimeout(function() { t.remove(); }, 300);
  }, duration);
}

// ─── STATS LIVE ──────────────────────────────────────────────
async function loadStats() {
  var containers = document.querySelectorAll('[data-stat]');
  if (!containers.length) return;
  try {
    var data = await API.stats();
    containers.forEach(function(el) {
      var key = el.dataset.stat;
      if (data[key] !== undefined) el.textContent = data[key];
    });
  } catch(e) { /* stats non critiques */ }
}

// ─── MODAL ───────────────────────────────────────────────────
function openModal(id) {
  var m = document.getElementById(id);
  if (m) { m.classList.add('open'); document.body.style.overflow = 'hidden'; }
}
function closeModal(id) {
  var m = document.getElementById(id);
  if (m) { m.classList.remove('open'); document.body.style.overflow = ''; }
}
document.addEventListener('click', function(e) {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('open'); document.body.style.overflow = '';
  }
});

// ─── PAGE LOADER BARRIER ─────────────────────────────────────
var _bsPageHoldCount = 0;
var _bsDomInitDone = false;
var _bsSafetyTimer = setTimeout(function() { forceHidePageLoader(); }, 15000);

function forceHidePageLoader() {
  if (_bsSafetyTimer) { clearTimeout(_bsSafetyTimer); _bsSafetyTimer = null; }
  var loader = document.getElementById('page-loader');
  if (loader) {
    loader.classList.add('hidden');
    setTimeout(function() { loader.remove(); }, 220);
  }
}

function hidePageLoader() {
  if (_bsPageHoldCount > 0) return;
  forceHidePageLoader();
}

window.BatiSwiftPageBarrier = {
  hold: function() {
    _bsPageHoldCount++;
    var released = false;
    return function release() {
      if (released) return;
      released = true;
      _bsPageHoldCount = Math.max(0, _bsPageHoldCount - 1);
      if (_bsDomInitDone && _bsPageHoldCount === 0) hidePageLoader();
    };
  },
  wrap: function(promise) {
    var rel = window.BatiSwiftPageBarrier.hold();
    return Promise.resolve(promise).finally(rel);
  }
};

// ─── INIT ────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async function() {
  var release = window.BatiSwiftPageBarrier.hold();
  try {
    await initLayout();
    initReveal();
    loadStats();
  } finally {
    _bsDomInitDone = true;
    release();
  }
});

window.addEventListener('pageshow', function(e) {
  if (e.persisted) {
    _bsPageHoldCount = 0;
    forceHidePageLoader();
  }
});
