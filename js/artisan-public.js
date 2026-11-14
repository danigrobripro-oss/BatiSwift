(function () {
  'use strict';

  let artisanId = null;
  let submissionKey = null;
  let submitting = false;

  function showError(message) {
    const status = document.getElementById('public-artisan-status');
    status.dataset.state = 'error';
    status.textContent = message;
  }

  function newSubmissionKey() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    if (!window.crypto || typeof window.crypto.getRandomValues !== 'function') {
      throw new Error('Ce navigateur ne permet pas de sécuriser la soumission. Réessayez avec un navigateur récent.');
    }
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, function (value) {
      return value.toString(16).padStart(2, '0');
    }).join('');
    return [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20)
    ].join('-');
  }

  function setRequestStatus(message, state) {
    const status = document.getElementById('public-artisan-request-status');
    status.textContent = message;
    status.dataset.state = state || 'info';
    status.hidden = !message;
  }

  function openRequestForm() {
    const panel = document.getElementById('public-artisan-request');
    const button = document.getElementById('public-artisan-contact');
    const form = document.getElementById('public-artisan-request-form');
    const fields = document.getElementById('public-artisan-request-fields');
    const status = document.getElementById('public-artisan-request-status');

    if (status.dataset.state === 'success') {
      form.reset();
      fields.hidden = false;
      submissionKey = null;
      setRequestStatus('', '');
      prefillClient();
    }
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    try {
      submissionKey = submissionKey || newSubmissionKey();
    } catch (error) {
      setRequestStatus(error.message, 'error');
    }
    document.getElementById('direct-client-name').focus();
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function closeRequestForm() {
    document.getElementById('public-artisan-request').hidden = true;
    document.getElementById('public-artisan-contact').setAttribute('aria-expanded', 'false');
  }

  function prefillClient() {
    if (typeof Session === 'undefined' || typeof Session.getUser !== 'function') return;
    const user = Session.getUser();
    if (!user || typeof user !== 'object') return;
    const name = document.getElementById('direct-client-name');
    const phone = document.getElementById('direct-client-phone');
    const city = document.getElementById('direct-client-city');
    if (!name.value) name.value = String(user.nom || '').slice(0, 100);
    if (!phone.value) phone.value = String(user.telephone || '').slice(0, 24);
    if (!city.value) city.value = String(user.ville || '').slice(0, 100);
  }

  function bindRequestForm() {
    document.getElementById('public-artisan-contact').addEventListener('click', openRequestForm);
    document.getElementById('public-artisan-cancel').addEventListener('click', closeRequestForm);
    document.getElementById('public-artisan-request-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      if (submitting || !this.reportValidity()) return;
      if (!submissionKey) {
        try {
          submissionKey = newSubmissionKey();
        } catch (error) {
          setRequestStatus(error.message, 'error');
          return;
        }
      }

      const submit = document.getElementById('public-artisan-submit');
      submitting = true;
      submit.disabled = true;
      submit.textContent = 'Envoi en cours…';
      setRequestStatus('', '');

      const payload = {
        client_nom: document.getElementById('direct-client-name').value.trim(),
        client_telephone: document.getElementById('direct-client-phone').value.trim(),
        client_ville: document.getElementById('direct-client-city').value.trim(),
        description: document.getElementById('direct-work-description').value.trim(),
        type_travaux: document.getElementById('direct-work-type').value,
        urgence: document.getElementById('direct-work-urgency').value,
        consentement_coordonnees: document.getElementById('direct-contact-consent').checked,
        submission_key: submissionKey
      };

      try {
        const response = await API.post(
          '/api/artisans/public/' + artisanId + '/requests',
          payload
        );
        const reference = response.lead_id ? ' Référence #' + response.lead_id + '.' : '';
        setRequestStatus(
          'Demande enregistrée.' + reference + ' Vos coordonnées restent masquées jusqu’à la confirmation de l’achat du lead par cet artisan.',
          'success'
        );
        this.reset();
        document.getElementById('public-artisan-request-fields').hidden = true;
        submissionKey = null;
      } catch (error) {
        setRequestStatus(error.message || 'Impossible d’envoyer la demande. Réessayez.', 'error');
      } finally {
        submitting = false;
        submit.disabled = false;
        submit.textContent = 'Envoyer ma demande';
      }
    });
  }

  function renderProfile(artisan) {
    const card = document.getElementById('public-artisan-card');
    const status = document.getElementById('public-artisan-status');
    const name = String(artisan.nom_entreprise || '').trim();
    const city = String(artisan.ville || '').trim();
    const trades = Array.isArray(artisan.specialites)
      ? artisan.specialites.filter(function (trade) { return typeof trade === 'string' && trade.trim(); })
      : [];

    document.getElementById('public-artisan-name').textContent = name || 'Entreprise non renseignée';
    document.getElementById('public-artisan-city').textContent = city || 'Ville non renseignée';
    document.getElementById('public-artisan-request-target').textContent = name || 'cet artisan';

    const tradeList = document.getElementById('public-artisan-trades');
    tradeList.replaceChildren();
    if (trades.length) {
      trades.forEach(function (trade) {
        const chip = document.createElement('span');
        chip.className = 'public-artisan-trade';
        chip.textContent = trade;
        tradeList.appendChild(chip);
      });
    } else {
      const empty = document.createElement('p');
      empty.className = 'public-artisan-empty';
      empty.textContent = 'Aucun métier renseigné dans ce profil.';
      tradeList.appendChild(empty);
    }

    status.hidden = true;
    card.hidden = false;
  }

  async function init() {
    const id = Number(new URLSearchParams(window.location.search).get('id'));
    if (!Number.isSafeInteger(id) || id < 1) {
      showError('Ce profil public est introuvable.');
      return;
    }

    try {
      const response = await API.get('/api/artisans/public/' + id);
      if (!response.artisan) {
        showError('Ce profil public est introuvable.');
        return;
      }
      artisanId = id;
      bindRequestForm();
      renderProfile(response.artisan);
      prefillClient();
      if (new URLSearchParams(window.location.search).get('contact') === '1') {
        openRequestForm();
      }
    } catch (error) {
      showError(error.message || 'Impossible de charger ce profil public.');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
