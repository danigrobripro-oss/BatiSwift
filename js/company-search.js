/**
 * BatiSwift — company-search.js
 * Recherche internationale d'entreprise via le moteur central agent-btp.
 * - N'invente jamais de resultat ni de certification juridique.
 * - N'empeche jamais la creation d'un compte personnel si aucun resultat
 *   ou si un fournisseur externe est indisponible.
 * - Utilise exclusivement textContent (aucune injection HTML).
 */
(function () {
  'use strict';

  var TIER_LABELS = {
    official_registry: 'Registre officiel',
    official_aggregator: 'Source publique officielle',
    tax_validation: 'Validation fiscale',
    open_aggregator: 'Agregateur ouvert (non officiel)',
    commercial_aggregator: 'Agregateur commercial (non officiel)',
  };

  function apiBase() {
    if (typeof CONFIG !== 'undefined' && CONFIG.API_URL) return CONFIG.API_URL.replace(/\/+$/, '');
    return '';
  }

  function makeEl(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  async function searchCompanies(params) {
    var res = await fetch(apiBase() + '/api/companies/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(params || {}),
    });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      throw new Error(data.error || ('Recherche indisponible (' + res.status + ').'));
    }
    return data;
  }

  function renderResults(container, data, onSelect) {
    container.textContent = '';

    var msg = makeEl('p', 'bs-cs-message', data.message || '');
    msg.style.cssText = 'font-size:0.88rem;color:#5A5A66;margin:0.5rem 0;';
    container.appendChild(msg);

    if (data.all_providers_unavailable || data.degraded) {
      var warn = makeEl(
        'div',
        'alert alert-warning',
        'Certaines sources externes sont indisponibles. Vous pouvez poursuivre en saisie manuelle ou creer un compte personnel.'
      );
      warn.style.cssText = 'display:block;font-size:0.84rem;margin:0.5rem 0;padding:0.65rem 0.85rem;';
      container.appendChild(warn);
    }

    var list = Array.isArray(data.companies) ? data.companies : [];
    list.forEach(function (company) {
      var card = makeEl('div', 'bs-cs-card');
      card.style.cssText = 'border:1px solid #E2E2E8;border-radius:8px;padding:0.85rem;margin:0.5rem 0;background:#fff;text-align:left;';

      var title = makeEl('div', 'bs-cs-title', company.legal_name || 'Entreprise');
      title.style.cssText = 'font-weight:700;color:#17131F;margin-bottom:0.25rem;';
      card.appendChild(title);

      var primarySource = (company.sources && company.sources[0]) || {};
      var tierLabel = TIER_LABELS[primarySource.source_tier] || 'Source externe';
      var metaParts = [tierLabel];
      if (company.country_code) metaParts.push(company.country_code);
      if (company.registration_number) metaParts.push('ID : ' + company.registration_number);
      if (company.activity_status && company.activity_status !== 'unknown') metaParts.push(company.activity_status);
      var meta = makeEl('div', 'bs-cs-meta', metaParts.join(' · '));
      meta.style.cssText = 'font-size:0.8rem;color:#5A5A66;margin-bottom:0.25rem;';
      card.appendChild(meta);

      if (company.address && (company.address.formatted || company.address.city)) {
        var addr = makeEl('div', 'bs-cs-addr', company.address.formatted || company.address.city);
        addr.style.cssText = 'font-size:0.8rem;color:#5A5A66;margin-bottom:0.35rem;';
        card.appendChild(addr);
      }

      var dup = company.duplicate_assessment || {};
      if (dup.block_auto_create) {
        var dupBadge = makeEl(
          'div',
          'bs-cs-dup',
          'Entreprise deja referencee sur BatiSwift — votre demande creera une demande de rattachement soumise a verification.'
        );
        dupBadge.style.cssText = 'font-size:0.78rem;color:#7a5b1a;background:rgba(201,168,76,0.15);padding:0.35rem 0.6rem;border-radius:4px;margin-bottom:0.4rem;';
        card.appendChild(dupBadge);
      }

      var disclaimer = makeEl(
        'div',
        'bs-cs-disclaimer',
        'Score technique indicatif uniquement — ne constitue pas une certification juridique ni une preuve d’autorite.'
      );
      disclaimer.style.cssText = 'font-size:0.74rem;color:#8D8D99;margin-bottom:0.45rem;';
      card.appendChild(disclaimer);

      var btn = makeEl(
        'button',
        'btn btn-secondary',
        dup.block_auto_create ? 'Demander le rattachement' : 'Selectionner cette entreprise'
      );
      btn.type = 'button';
      btn.style.cssText = 'font-size:0.82rem;padding:0.4rem 0.85rem;';
      btn.addEventListener('click', function () {
        if (typeof onSelect === 'function') onSelect(company);
      });
      card.appendChild(btn);
      container.appendChild(card);
    });
  }

  window.BatiSwiftCompanySearch = {
    search: searchCompanies,
    renderResults: renderResults,
    TIER_LABELS: TIER_LABELS,
  };
})();
