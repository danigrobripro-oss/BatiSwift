/**
 * BâtiSwift AI — ai-ui.js
 * Composants TRANSVERSAUX uniquement (aucune interface métier) : construction DOM sûre, notifications,
 * fenêtres modales/confirmation, formats, et amorçage d'un module (contrôle d'accès serveur + paywall).
 * Toute donnée affichée passe par textContent : jamais de HTML construit à partir de données utilisateur/IA.
 * Dépend de : ai-api.js, ai-auth.js.
 */
const AIUI = (() => {
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    children.flat().forEach((c) => {
      if (c == null || c === false) return;
      el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    });
    return el;
  }

  const fmtEur = (cents) => (cents == null ? '—' :
    (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }));
  const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '—');
  const fmtDateTime = (iso) => (iso ? new Date(iso.endsWith('Z') || iso.includes('+') ? iso : iso + 'Z')
    .toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
  const dayKey = (iso) => (iso || '').slice(0, 10);

  function toast(message, kind = 'info') {
    let box = document.getElementById('ai-toasts');
    if (!box) { box = h('div', { id: 'ai-toasts', 'aria-live': 'polite' }); document.body.appendChild(box); }
    const t = h('div', { class: `ai-toast ai-toast-${kind}`, role: kind === 'error' ? 'alert' : 'status', text: message });
    box.appendChild(t);
    setTimeout(() => t.remove(), kind === 'error' ? 7000 : 3500);
  }

  function modal(title, content, { wide = false, onClose } = {}) {
    const close = () => { overlay.remove(); document.removeEventListener('keydown', esc); if (onClose) onClose(); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    const overlay = h('div', { class: 'ai-modal-overlay', onclick: (e) => { if (e.target === overlay) close(); } },
      h('div', { class: `ai-modal${wide ? ' wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('div', { class: 'ai-modal-head' }, h('h3', { text: title }),
          h('button', { type: 'button', class: 'ai-x', 'aria-label': 'Fermer', onclick: close, text: '×' })),
        h('div', { class: 'ai-modal-body' }, content)));
    document.body.appendChild(overlay);
    document.addEventListener('keydown', esc);
    return { close };
  }

  function confirmBox(message, okLabel = 'Confirmer') {
    return new Promise((resolve) => {
      let m;
      const done = (v) => { m.close(); resolve(v); };
      m = modal('Confirmation', h('div', null,
        h('p', { text: message, style: 'margin-bottom:1.25rem' }),
        h('div', { class: 'ai-actions' },
          h('button', { type: 'button', class: 'btn', onclick: () => done(false), text: 'Annuler' }),
          h('button', { type: 'button', class: 'btn btn-primary', onclick: () => done(true), text: okLabel }))),
        { onClose: () => resolve(false) });
    });
  }

  // Désactive un bouton pendant une opération asynchrone et affiche la flèche BâtiSwift sans masquer l'état réel.
  async function run(btn, fn, okMsg) {
    const origHtml = btn ? btn.innerHTML : null;
    if (btn) {
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      if (window.BatiSwiftLoader && window.BatiSwiftLoader.inline) {
        btn.replaceChildren(window.BatiSwiftLoader.inline('En cours…'));
      } else {
        btn.textContent = 'En cours…';
      }
    }
    try {
      const r = await fn();
      if (okMsg) toast(okMsg, 'success');
      return r;
    } catch (e) {
      if (!(e && e.redirecting)) toast(e.message || 'Une erreur est survenue.', 'error');
      return undefined;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        btn.innerHTML = origHtml;
      }
    }
  }

  const badge = (text, kind = 'neutral') => h('span', { class: `ai-badge ai-badge-${kind}`, text });
  const loading = (text = 'Chargement…') => {
    if (window.BatiSwiftLoader && window.BatiSwiftLoader.block) {
      const row = window.BatiSwiftLoader.block(text);
      row.classList.add('ai-loading');
      return row;
    }
    const VB = '277.1 29.3 440.2 440.2';
    const D = 'M393.167664,222.135361 C395.836517,216.346741 398.299530,210.879730 400.886688,205.472107 C402.713867,201.652969 401.828064,199.600952 397.687042,197.932022 C371.438080,187.353119 345.283661,176.539017 319.130066,165.725204 C317.242554,164.944763 315.608429,163.551605 313.856476,162.443344 C313.844757,161.916824 313.833008,161.390289 313.821289,160.863770 C317.229431,159.551041 320.562012,157.976562 324.057678,156.966873 C352.697083,148.694702 381.322418,140.368225 410.038605,132.368973 C446.290100,122.270676 482.635071,112.508537 518.916992,102.518913 C545.072021,95.317589 571.193542,87.994682 597.321899,80.696877 C604.207703,78.773628 611.004883,76.496323 617.952576,74.843231 C622.967957,73.649902 623.989197,75.065216 622.519165,80.126289 C611.607910,117.691093 600.536133,155.210022 589.808777,192.827225 C579.903259,227.562531 570.469543,262.432159 560.628113,297.186035 C552.963867,324.251465 545.015015,351.236572 537.094116,378.228424 C536.680847,379.636414 535.343628,380.773224 534.436646,382.036316 C533.194336,380.848877 531.400269,379.889954 530.798584,378.437195 C526.595764,368.289734 522.621338,358.047333 518.609131,347.821472 C512.529846,332.327362 506.569031,316.785889 500.366760,301.341309 C498.244965,296.057739 496.229919,295.575500 491.793060,299.283600 C487.721344,302.686523 484.038361,306.560974 480.245728,310.290283 C457.331512,332.821869 434.296814,355.233307 411.585815,377.968109 C398.506958,391.060669 386.558197,405.158081 376.635284,420.885620 C375.511597,422.666687 373.239960,423.723511 371.500641,425.116180 C370.167511,423.183594 367.908875,421.366638 367.650604,419.299713 C365.897430,405.269684 363.767761,391.215027 363.271515,377.115112 C362.350586,350.946106 363.755157,324.846710 368.990814,299.066650 C374.345795,272.698822 382.487366,247.220078 393.167664,222.135361 z';
    const wrap = h('div', { class: 'ai-loading bsl-loading-row', role: 'status' });
    const sp = h('span', { class: 'bsl-arrow bsl-arrow--md', 'aria-hidden': 'true' });
    sp.innerHTML = `<svg viewBox="${VB}" focusable="false"><path fill="currentColor" d="${D}"/></svg>`;
    wrap.append(sp, h('span', { text }));
    return wrap;
  };
  const empty = (text) => h('div', { class: 'ai-empty', text });
  const field = (label, input, hint) => h('label', { class: 'ai-field' }, h('span', { text: label }), input,
    hint ? h('small', { text: hint }) : null);

  function dropzone(accept, onFiles, label, multiple = false) {
    const input = h('input', { type: 'file', accept, multiple, hidden: true, onchange: () => { onFiles([...input.files]); input.value = ''; } });
    const zone = h('div', { class: 'ai-drop', tabindex: '0', role: 'button',
      onclick: () => input.click(), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } },
      ondragover: (e) => { e.preventDefault(); zone.classList.add('over'); },
      ondragleave: () => zone.classList.remove('over'),
      ondrop: (e) => { e.preventDefault(); zone.classList.remove('over'); onFiles([...e.dataTransfer.files]); } },
      h('strong', { text: label }), h('small', { text: 'Glisser-déposer ou cliquer pour choisir' }), input);
    return zone;
  }

  function tabs(defs) {
    const bar = h('div', { class: 'ai-tabs', role: 'tablist' });
    const panel = h('div', { class: 'ai-tabpanel' });
    const btns = defs.map((d, i) => h('button', { type: 'button', role: 'tab', class: 'ai-tab', onclick: () => select(i) },
      d.label, d.count ? h('span', { class: 'ai-tab-count', text: String(d.count) }) : null));
    btns.forEach((b) => bar.appendChild(b));
    function select(i) { btns.forEach((b, j) => b.classList.toggle('active', i === j)); panel.replaceChildren(defs[i].render()); }
    select(0);
    return h('div', null, bar, panel);
  }

  const list = (items, cls = 'ai-list') => (items && items.length
    ? h('ul', { class: cls }, items.map((t) => h('li', { text: t }))) : null);

  function header(title, subtitle) {
    return h('div', { class: 'ai-pagehead' }, h('h1', { text: title }), subtitle ? h('p', { text: subtitle }) : null);
  }

  function initMobileSidebar() {
    const toggle = document.getElementById('ai-menu-toggle');
    const sidebar = document.getElementById('ai-sidebar');
    const overlay = document.getElementById('ai-overlay');
    if (!toggle || !sidebar || !overlay || toggle.dataset.bound === '1') return;
    toggle.dataset.bound = '1';
    const close = () => {
      sidebar.classList.remove('open');
      overlay.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    };
    toggle.addEventListener('click', () => {
      const opening = !sidebar.classList.contains('open');
      sidebar.classList.toggle('open', opening);
      overlay.classList.toggle('open', opening);
      toggle.setAttribute('aria-expanded', String(opening));
    });
    overlay.addEventListener('click', close);
    sidebar.querySelectorAll('a').forEach((link) => link.addEventListener('click', close));
  }

  /**
   * Amorce un module : l'accès est décidé par le SERVEUR (/api/ai/<module>/status).
   * 403 « abonnement requis » → paywall (prix lu depuis l'API) ; autre erreur → message d'erreur + réessayer.
   */
  async function bootModule({ id, render }) {
    initMobileSidebar();
    if (!AIAuth.init()) return;
    const container = document.getElementById('module-content');
    container.replaceChildren(loading("Vérification des droits d'accès au module…"));
    try {
      await AIApi.checkModuleStatus(id);
    } catch (err) {
      if (!AIApi.isPaywall(err)) { AIApi.renderError(container, err); return; }
      await renderPaywall(container, id);
      return;
    }
    container.replaceChildren();
    try {
      await render(container);
      document.dispatchEvent(new CustomEvent('ai:module-rendered', { detail: { id, container } }));
    } catch (e) {
      if (!(e && e.redirecting)) AIApi.renderError(container, e);
    }
  }

  async function renderPaywall(container, id) {
    let mod = { name: id, short_desc: '', price_eur: null, features: [] };
    try { mod = ((await AIApi.getModules()).modules || []).find((m) => m.id === id) || mod; } catch (_) { /* affichage minimal */ }
    const btn = h('button', { type: 'button', class: 'btn-activate-module', style: 'padding:0.75rem 2rem;font-size:1rem;',
      onclick: () => run(btn, async () => {
        const r = await AIApi.createCheckoutSession(id);
        if (!r.checkout_url) throw new Error("L'URL de paiement n'a pas été générée.");
        window.location.href = r.checkout_url;
      }), text: 'Activer ce module maintenant' });
    container.replaceChildren(h('div', { class: 'ai-paywall-container' },
      h('h2', { class: 'paywall-title', text: mod.name }),
      h('p', { class: 'paywall-desc', text: mod.short_desc }),
      list(mod.features),
      mod.price_eur != null ? h('div', { class: 'paywall-price-box' },
        h('div', { class: 'paywall-price-val', text: `${mod.price_eur}€` }),
        h('div', { class: 'paywall-price-period', text: 'par mois • sans engagement' })) : null,
      h('div', null, btn)));
  }

  return { h, fmtEur, fmtDate, fmtDateTime, dayKey, toast, modal, confirmBox, run, badge, loading, empty, field,
           dropzone, tabs, list, header, bootModule };
})();
