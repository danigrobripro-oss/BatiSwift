(() => {
  const section = document.getElementById('pro-agent');
  if (!section || !AIApi.getToken()) return;

  const historyEl = document.getElementById('pro-chat-history');
  const resultsEl = document.getElementById('pro-agent-results');
  const marketplaceResultsEl = document.getElementById('pro-marketplace-results');
  const statusEl = document.getElementById('pro-agent-access-message');
  const chatInput = document.getElementById('pro-chat-input');
  const chatForm = document.getElementById('pro-chat-form');
  const chatDocSelect = document.getElementById('pro-chat-doc');
  const chatSiteSelect = document.getElementById('pro-chat-site');
  const lazConnectEl = document.getElementById('pro-laz-connect');
  const lazStatusEl = document.getElementById('pro-laz-status');
  const lazToggleBtn = document.getElementById('pro-laz-toggle');
  const lazDisconnectBtn = document.getElementById('pro-laz-disconnect');
  const lazSyncRow = document.getElementById('pro-laz-sync-row');
  const lazSyncEnabled = document.getElementById('pro-laz-sync-enabled');
  const lazForm = document.getElementById('pro-laz-form');
  const lazCodeInput = document.getElementById('pro-laz-code');
  const lazCompanyInput = document.getElementById('pro-laz-company');
  const lazErrorEl = document.getElementById('pro-laz-error');
  const lazModulesEl = document.getElementById('pro-laz-modules');
  const lazModulesListEl = document.getElementById('pro-laz-modules-list');
  const lazSyncResultsEl = document.getElementById('pro-laz-sync-results');
  const autonomyForm = document.getElementById('pro-autonomy-form');
  const autonomyLevel = document.getElementById('pro-autonomy-level');
  const autonomyStatus = document.getElementById('pro-autonomy-status');
  const autonomySave = document.getElementById('pro-autonomy-save');
  const searchForm = document.getElementById('pro-search-form');
  const preferenceForm = document.getElementById('pro-preference-form');
  const preferenceSelect = document.getElementById('pro-preferences');
  const preferenceDelete = document.getElementById('pro-preference-delete');
  const conversationSelect = document.getElementById('pro-conversations');
  const conversationNew = document.getElementById('pro-conversation-new');
  const conversationDelete = document.getElementById('pro-conversation-delete');
  const documentForm = document.getElementById('pro-document-form');
  const documentTitle = document.getElementById('pro-document-title');
  const documentSite = document.getElementById('pro-document-site');
  const documentFile = document.getElementById('pro-document-file');
  const documentSelect = document.getElementById('pro-documents');
  const documentAskAgent = document.getElementById('pro-document-ask-agent');
  const documentDelete = document.getElementById('pro-document-delete');
  const documentStatus = document.getElementById('pro-document-status');
  const documentText = document.getElementById('pro-document-text');

  const dashboardKpis = document.getElementById('pro-dashboard-kpis');
  const dashboardAlerts = document.getElementById('pro-dashboard-alerts');
  const dashboardTasks = document.getElementById('pro-dashboard-tasks');
  const dashboardActivity = document.getElementById('pro-dashboard-activity');
  const dashboardOpportunities = document.getElementById('pro-dashboard-opportunities');
  const dashboardRefresh = document.getElementById('pro-dashboard-refresh');
  const quickAgentBtn = document.getElementById('pro-quick-agent-btn');
  const modeBadge = document.getElementById('pro-mode-badge');
  const userBadgeLabel = document.getElementById('ai-user-badge-label');
  const breadcrumbCurrent = document.getElementById('pro-breadcrumb-current');
  const navTasksCount = document.getElementById('nav-tasks-count');
  const skillsSection = document.getElementById('pro-skills-section');

  const taskCreateForm = document.getElementById('pro-task-create-form');
  const taskCreateStatus = document.getElementById('pro-task-create-status');
  const taskFilterStatus = document.getElementById('pro-task-filter-status');
  const tasksListEl = document.getElementById('pro-tasks-list');

  const synthesizeButton = node('button', 'pro-button pro-button-secondary', 'Synthétiser les résultats des compétences');
  synthesizeButton.type = 'button';
  synthesizeButton.hidden = true;
  if (chatForm) chatForm.after(synthesizeButton);

  const conversation = [];
  let preferences = [];
  let conversations = [];
  let documentsCache = [];
  let sitesCache = [];
  let currentConversationId = null;
  let completedSkillCount = 0;
  let skillSummaries = [];
  let hasProAccess = false;

  // Contexte de connexion Laz (code temporaire à usage unique + entreprise).
  // Le code ne transite que vers le backend (échange serveur-à-serveur) ;
  // il n'est jamais stocké durablement : seule l'entreprise est conservée
  // en sessionStorage pour transmettre le contexte aux conversations.
  const lazState = { companyId: null, authCode: null, connected: false, syncEnabled: false, expiresAt: null };

  const TAB_TITLES = {
    dashboard: 'Tableau de bord',
    agent: 'Agent IA Central',
    tasks: 'Tâches et activités',
    documents: 'Documents professionnels',
    marketplace: 'Recherche Marketplace',
    skills: 'Les 5 compétences BTP',
    settings: 'Paramètres & Autonomie',
  };

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function formatStatusLabel(status) {
    return {
      proposed: 'Proposée',
      prepared: 'Préparée',
      pending_validation: 'Validation requise',
      planned: 'Planifiée',
      in_progress: 'En cours',
      completed: 'Terminée',
      canceled: 'Annulée',
    }[status] || status;
  }

  function formatStatusBadgeClass(status) {
    if (status === 'completed') return 'ai-badge ai-badge-ok';
    if (status === 'pending_validation') return 'ai-badge ai-badge-warn';
    if (status === 'canceled') return 'ai-badge ai-badge-bad';
    if (status === 'in_progress' || status === 'planned') return 'ai-badge ai-badge-gold';
    return 'ai-badge ai-badge-neutral';
  }

  function formatPriorityLabel(priority) {
    return {
      urgent: 'Urgente',
      high: 'Haute',
      normal: 'Normale',
      low: 'Basse',
    }[priority] || 'Normale';
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('fr-FR');
  }

  function initMobileSidebar() {
    const toggle = document.getElementById('ai-menu-toggle');
    const sidebar = document.getElementById('ai-sidebar');
    const overlay = document.getElementById('ai-overlay');
    if (!toggle || !sidebar || !overlay) return;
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

  function switchTab(tabName) {
    const valid = TAB_TITLES[tabName] ? tabName : 'dashboard';
    document.querySelectorAll('[data-pro-tab]').forEach((btn) => {
      const active = btn.dataset.proTab === valid;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('[data-pro-nav]').forEach((link) => {
      link.classList.toggle('active', link.dataset.proNav === valid);
    });
    document.querySelectorAll('[data-pro-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.proPanel !== valid;
    });
    if (skillsSection) {
      skillsSection.hidden = hasProAccess ? valid !== 'skills' : false;
    }
    if (breadcrumbCurrent) {
      breadcrumbCurrent.textContent = TAB_TITLES[valid];
    }
    if (window.location.hash !== `#${valid}` && window.history && window.history.replaceState) {
      window.history.replaceState(null, '', `#${valid}`);
    }
    if (hasProAccess && valid === 'dashboard') {
      loadDashboard();
    } else if (hasProAccess && valid === 'tasks') {
      loadAllTasks();
    }
  }

  document.querySelectorAll('[data-pro-tab], [data-pro-nav]').forEach((el) => {
    el.addEventListener('click', (event) => {
      const target = el.dataset.proTab || el.dataset.proNav;
      if (!target || !hasProAccess) return;
      event.preventDefault();
      switchTab(target);
    });
  });

  if (quickAgentBtn) {
    quickAgentBtn.addEventListener('click', () => {
      if (hasProAccess) switchTab('agent');
      else window.location.href = '../tarifs.html';
    });
  }

  function showError(error, targetEl = resultsEl) {
    if (!targetEl) return;
    targetEl.replaceChildren(node('p', 'pro-agent-error', error.message || 'Une erreur est survenue.'));
  }

  function appendMessage(role, content) {
    const message = node('div', 'pro-chat-message', content);
    message.dataset.role = role;
    historyEl.appendChild(message);
    historyEl.scrollTop = historyEl.scrollHeight;
  }

  function renderLeadCard(lead) {
    const projectTypes = {
      depannage: 'Dépannage',
      intermediaire: 'Intervention intermédiaire',
      projet_moyen: 'Projet moyen',
      gros_projet: 'Gros projet',
      construction_complete: 'Construction complète',
    };
    const card = node('article', 'pro-lead-card');
    card.appendChild(node('h4', '', lead.trade || 'Travaux'));
    card.appendChild(node('p', '', lead.city || 'Ville non précisée'));
    if (lead.project_type) {
      card.appendChild(node('p', '', `Projet : ${projectTypes[lead.project_type] || lead.project_type}`));
    }
    if (lead.budget_estimate !== null && lead.budget_estimate !== undefined) {
      card.appendChild(node('p', '', `Budget estimé : ${lead.budget_estimate} €`));
    }
    if (lead.distance_km !== null && lead.distance_km !== undefined) {
      card.appendChild(node('p', '', `Distance approximative : ${lead.distance_km} km`));
    }
    card.appendChild(node('p', '', `Prix du lead : ${lead.price_eur ?? 'à vérifier'} €`));
    const link = node('a', 'pro-button', 'Vérifier et acheter dans la Marketplace');
    link.href = `/marketplace.html?lead=${encodeURIComponent(lead.id)}`;
    card.appendChild(link);
    return card;
  }

  function renderMarketplace(data, container = resultsEl) {
    if (!container) return;
    container.replaceChildren();
    if (data.notice) container.appendChild(node('p', 'pro-agent-notice', data.notice));
    const heading = node('p', '', `${data.total} opportunité(s) affichée(s)${data.has_more ? ' — résultats supplémentaires disponibles dans la Marketplace.' : ''}`);
    heading.style.gridColumn = '1 / -1';
    container.appendChild(heading);
    if (!data.results.length) {
      const emptyBox = node('p', 'pro-agent-notice', 'Aucun résultat ne correspond à ces critères.');
      emptyBox.style.gridColumn = '1 / -1';
      container.appendChild(emptyBox);
      return;
    }
    data.results.forEach((lead) => container.appendChild(renderLeadCard(lead)));
  }

  function renderRecommendations(recs) {
    if (!Array.isArray(recs) || !recs.length) return;
    const box = node('article', 'pro-rec-box');
    box.appendChild(node('h4', '', 'Recommandations (analyse sans exécution)'));
    const ul = node('ul', 'ai-list');
    recs.forEach((item) => ul.appendChild(node('li', '', item)));
    box.appendChild(ul);
    resultsEl.appendChild(box);
  }

  function formatLazActionStatus(status) {
    return {
      pending: 'En attente de confirmation',
      executed: 'Exécutée dans Laz',
      cancelled: 'Annulée',
      expired: 'Expirée',
      failed: 'Échec',
    }[status] || status || 'Statut inconnu';
  }

  function renderLazActions(actions, container = resultsEl) {
    if (!container || !Array.isArray(actions) || !actions.length) return;
    let section = container.querySelector('[data-laz-actions]');
    if (!section) {
      section = node('section', 'pro-agent-panel');
      section.dataset.lazActions = 'true';
      section.appendChild(node('h4', '', 'Actions Laz et compte rendu'));
      container.appendChild(section);
    }
    section.replaceChildren(node('h4', '', 'Actions Laz et compte rendu'));
    actions.forEach((action) => {
      const card = node('article', 'pro-skill-card');
      const operation = action.action_type || action.operation || 'opération Laz';
      card.appendChild(node('h5', '', `${operation} #${action.id}`));
      const status = node('p', 'pro-agent-notice', formatLazActionStatus(action.status));
      card.appendChild(status);
      if (action.params && Object.keys(action.params).length) {
        card.appendChild(node('pre', '', JSON.stringify(action.params, null, 2)));
      }
      if (action.status === 'pending') {
        const controls = node('div', 'pro-chat-submit-row');
        const confirmButton = node('button', 'pro-button', 'Confirmer l’exécution dans Laz');
        const cancelButton = node('button', 'pro-button pro-button-secondary', 'Annuler');
        confirmButton.type = 'button';
        cancelButton.type = 'button';
        controls.append(confirmButton, cancelButton);
        card.appendChild(controls);
        const actionStatus = node('p', 'pro-agent-notice', 'Aucune écriture n’a encore été effectuée.');
        card.appendChild(actionStatus);
        confirmButton.addEventListener('click', async () => {
          confirmButton.disabled = true;
          cancelButton.disabled = true;
          actionStatus.className = 'pro-agent-notice';
          actionStatus.textContent = 'Exécution dans Laz…';
          try {
            const data = await AIApi.post(`/api/pro/v1/actions/${encodeURIComponent(action.id)}/confirm`, {});
            actionStatus.className = 'pro-agent-notice';
            actionStatus.textContent = data.already_executed
              ? 'Cette action avait déjà été exécutée. Résultat recuperé.'
              : 'Action exécutée et enregistrée dans Laz.';
            if (data.laz_result) {
              card.appendChild(node('pre', '', JSON.stringify(data.laz_result, null, 2)));
            }
            await loadLazPendingActions();
          } catch (error) {
            actionStatus.className = 'pro-agent-error';
            actionStatus.textContent = error.message || 'L’action n’a pas pu être exécutée.';
            confirmButton.disabled = false;
            cancelButton.disabled = false;
          }
        });
        cancelButton.addEventListener('click', async () => {
          confirmButton.disabled = true;
          cancelButton.disabled = true;
          try {
            await AIApi.post(`/api/pro/v1/actions/${encodeURIComponent(action.id)}/cancel`, {});
            actionStatus.textContent = 'Action annulée. Aucune écriture Laz.';
            await loadLazPendingActions();
          } catch (error) {
            actionStatus.className = 'pro-agent-error';
            actionStatus.textContent = error.message || 'L’action n’a pas pu être annulée.';
            confirmButton.disabled = false;
            cancelButton.disabled = false;
          }
        });
      } else if (action.result) {
        card.appendChild(node('p', 'pro-agent-notice', 'Résultat retourné par Laz :'));
        card.appendChild(node('pre', '', JSON.stringify(action.result, null, 2)));
      }
      if (action.error) card.appendChild(node('p', 'pro-agent-error', action.error));
      section.appendChild(card);
    });
  }

  async function loadLazPendingActions() {
    try {
      const data = await AIApi.get('/api/pro/v1/actions');
      renderLazActions(data.actions || []);
    } catch (error) {
      if (!resultsEl.querySelector('[data-laz-actions]')) {
        resultsEl.appendChild(node('p', 'pro-agent-error', `Actions Laz indisponibles : ${error.message || 'erreur inconnue'}`));
      }
    }
  }

  function renderContextResult(data) {
    const labels = {
      quotes: 'devis',
      sites: 'chantiers',
      invoices: 'factures',
      extra_work: 'travaux supplémentaires',
      followups: 'actions de suivi',
      documents: 'documents professionnels',
    };
    const used = (data.context_used || []).map((scope) => labels[scope]).filter(Boolean);
    if (used.length) {
      const notice = node('p', 'pro-agent-notice', `Contexte consulté : ${used.join(', ')}.`);
      notice.style.gridColumn = '1 / -1';
      resultsEl.appendChild(notice);
    }
    if ((data.context_unavailable || []).length || data.workspace_unavailable) {
      const notice = node(
        'p',
        'pro-agent-notice',
        'Certains espaces demandés nécessitent leur abonnement individuel.'
      );
      notice.style.gridColumn = '1 / -1';
      resultsEl.appendChild(notice);
    }
    if (data.workspace && data.workspace.url) {
      const card = node('article', 'pro-skill-card');
      card.appendChild(node('h4', '', 'Poursuivre dans un espace spécialisé'));
      const link = node('a', 'pro-button', `Ouvrir ${data.workspace.name}`);
      link.href = data.workspace.url;
      card.appendChild(link);
      resultsEl.appendChild(card);
    }
  }

  function formField(labelText, control) {
    const label = node('label', 'pro-skill-label', labelText);
    label.appendChild(control);
    return label;
  }

  function cents(value) {
    return Number.isInteger(value) ? `${(value / 100).toFixed(2)} €` : 'non identifié';
  }

  function skillSummary(skill, result) {
    result = result && typeof result === 'object' ? result : {};
    if (skill.id === 'qualification') {
      const analysis = result.analysis || {};
      return `Analyse de devis n°${analysis.id} enregistrée. ${analysis.result && analysis.result.synthese || 'Consultez le résultat dans la carte ci-dessous.'}`;
    }
    if (skill.id === 'chantier') {
      const entry = result.entry || {};
      if (entry.kind === 'compte_rendu' && entry.ai && entry.ai.resume) {
        return `Compte rendu enregistré sur le chantier n°${entry.chantier_id} : ${entry.ai.resume}`;
      }
      if (entry.kind === 'audio' && entry.ai && entry.ai.transcription) {
        return `Audio transcrit sur le chantier n°${entry.chantier_id} : ${entry.ai.transcription}`;
      }
      if (entry.kind === 'photo' && entry.ai && entry.ai.description) {
        return `Photo analysée sur le chantier n°${entry.chantier_id} : ${entry.ai.description}`;
      }
      return `${entry.kind === 'note' ? 'Note' : 'Entrée de chantier'} n°${entry.id} enregistrée sur le chantier n°${entry.chantier_id}.`;
    }
    if (skill.id === 'achats') {
      const invoice = result.invoice || {};
      return `Facture n°${invoice.id} analysée. Catégorie : ${invoice.categorie || 'non déterminée'} ; total HT : ${cents(invoice.total_ht_cents)} ; total TTC : ${cents(invoice.total_ttc_cents)}.`;
    }
    if (skill.id === 'travaux_sup') {
      const analysis = result.analysis || {};
      return `Analyse de travaux supplémentaires n°${analysis.id} enregistrée. ${analysis.result && analysis.result.resume || 'Consultez les écarts dans la carte ci-dessous.'}`;
    }
    return `Brouillon de relance préparé pour l'action n°${result.followup_id}. Il n'a pas été envoyé. ${result.message || ''}`;
  }

  async function showSkillResult(card, skill, result, status, conversationId, taskId, onPersisted) {
    const details = node('details', 'pro-skill-output');
    details.appendChild(node('summary', '', 'Voir le résultat réel du module'));
    const output = node('pre');
    output.textContent = JSON.stringify(result, null, 2);
    details.appendChild(output);
    card.appendChild(details);
    const summary = skillSummary(skill, result).slice(0, 1300);
    appendMessage('assistant', summary);
    conversation.push({ role: 'assistant', content: summary });
    const recordSavedSummary = () => {
      if (taskId) {
        const savedResult = { skill_id: skill.id, summary, task_id: taskId };
        const existing = skillSummaries.findIndex(
          (item) => item.skill_id === skill.id && item.task_id === taskId
        );
        if (existing >= 0) skillSummaries[existing] = savedResult;
        else skillSummaries.push(savedResult);
        completedSkillCount = skillSummaries.filter(
          (item) => Number.isInteger(item.task_id)
        ).length;
        synthesizeButton.hidden = completedSkillCount < 2;
      }
      if (onPersisted) onPersisted();
    };
    const persist = async () => {
      await AIApi.post(
        `/api/pro/v1/conversations/${encodeURIComponent(conversationId)}/results`,
        {
          skill_id: skill.id,
          summary,
          ...(taskId ? { task_id: taskId } : {}),
        }
      );
      recordSavedSummary();
    };
    if (!conversationId) {
      recordSavedSummary();
      return true;
    }

    try {
      await persist();
      return true;
    } catch (error) {
      status.textContent = `Résultat exécuté, mais non ajouté à l’historique : ${error.message || 'erreur de sauvegarde.'}`;
      status.className = 'pro-agent-error';
      const retry = node('button', 'pro-button pro-button-secondary', 'Réessayer la sauvegarde du résultat');
      retry.type = 'button';
      retry.addEventListener('click', async () => {
        retry.disabled = true;
        try {
          await persist();
          retry.remove();
          status.className = 'pro-skill-status';
          status.textContent = 'Résultat sauvegardé; le plan peut reprendre.';
        } catch (saveError) {
          status.textContent = `La sauvegarde a échoué : ${saveError.message || 'erreur inconnue.'}`;
          status.className = 'pro-agent-error';
        } finally {
          retry.disabled = false;
        }
      });
      card.appendChild(retry);
      return false;
    }
  }

  function executeSkillForm(card, skill, form, status, submit, execute, prepare, conversationId, taskId) {
    async function run() {
      if (form.dataset.completed === 'true') return true;
      if (form.dataset.executed === 'true') {
        status.textContent = 'Cette opération a déjà réussi; utilisez le bouton de sauvegarde du résultat avant de relancer le plan.';
        status.className = 'pro-agent-error';
        return false;
      }
      submit.disabled = true;
      status.textContent = 'Exécution via le module sécurisé...';
      status.className = 'pro-skill-status';
      try {
        await prepare();
        if (!form.reportValidity()) {
          status.textContent = 'Complétez les informations requises avant de poursuivre.';
          return false;
        }
        const result = await execute();
        form.dataset.executed = 'true';
        Array.from(form.elements).forEach((element) => { element.disabled = true; });
        const markPersisted = () => { form.dataset.completed = 'true'; };
        if (!await showSkillResult(
          card,
          skill,
          result,
          status,
          conversationId,
          taskId,
          markPersisted
        )) {
          return false;
        }
        status.textContent = 'Résultat enregistré et tâche mise à jour.';
        return true;
      } catch (error) {
        status.textContent = error.message || 'Le module n’a pas pu exécuter cette action.';
        status.className = 'pro-agent-error';
        return false;
      } finally {
        submit.disabled = form.dataset.executed === 'true';
      }
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (form.dataset.coordinated === 'true') {
        status.textContent = 'Cette étape sera lancée avec le plan coordonné ci-dessous.';
        return;
      }
      await run();
    });
    return run;
  }

  async function renderSkill(skill, task, conversationId, taskId) {
    const card = node('article', 'pro-skill-card');
    const head = node('div', 'pro-list-card-head');
    head.appendChild(node('h4', '', skill.name));
    head.appendChild(node('span', 'ai-badge ai-badge-gold', 'Action proposée'));
    card.appendChild(head);
    resultsEl.appendChild(card);
    if (skill.available) {
      card.appendChild(node('p', '', `${skill.operation_label || 'Compétence sélectionnée'}. L’action sera exécutée par le module existant après validation.`));
      const form = node('form', 'pro-skill-form');
      const status = node('p', 'pro-skill-status', '');
      let execute;
      let prepare = async () => {};

      if (skill.id === 'qualification') {
        const title = node('input');
        title.maxLength = 150;
        title.value = task.slice(0, 150);
        title.placeholder = 'Titre du dossier';
        const text = node('textarea');
        text.maxLength = 30000;
        text.value = task;
        text.placeholder = 'Texte du devis (facultatif si un fichier est fourni)';
        const file = node('input');
        file.type = 'file';
        file.accept = '.pdf,image/jpeg,image/png,image/webp';
        text.required = true;
        file.addEventListener('change', () => {
          text.required = !file.files.length;
        });
        text.addEventListener('input', () => {
          file.required = !text.value.trim();
        });
        form.append(
          formField('Titre', title),
          formField('Texte du devis', text),
          formField('Fichier PDF ou image (facultatif)', file)
        );
        execute = () => {
          const data = new FormData();
          data.append('titre', title.value);
          data.append('texte', text.value);
          if (file.files[0]) data.append('fichier', file.files[0]);
          return AIApi.upload('/api/ai/qualification/analyze', data);
        };
      } else if (skill.id === 'chantier') {
        const site = node('select');
        const operation = node('select');
        [
          ['add_note', 'Enregistrer une note'],
          ['add_photo', 'Analyser une photo'],
          ['add_audio', 'Transcrire un audio'],
          ['generate_report', 'Générer un compte rendu'],
        ].forEach(([value, label]) => operation.add(new Option(label, value)));
        operation.value = skill.operation || 'add_note';
        const text = node('textarea');
        text.maxLength = 8000;
        text.value = task;
        const file = node('input');
        file.type = 'file';
        const textField = formField('Note ou légende', text);
        const fileField = formField('Photo / audio (selon l’action)', file);
        const dateStart = node('input');
        dateStart.type = 'date';
        dateStart.required = true;
        const dateEnd = node('input');
        dateEnd.type = 'date';
        dateEnd.required = true;
        const localDate = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        dateEnd.value = localDate(new Date());
        dateStart.value = localDate(new Date(Date.now() - 7 * 86400000));
        const contentFields = node('div', 'pro-skill-fields');
        const dateFields = node('div', 'pro-skill-fields');
        contentFields.append(textField, fileField);
        dateFields.append(
          formField('Du', dateStart),
          formField('Au', dateEnd)
        );
        form.append(
          formField('Chantier', site),
          formField('Action', operation),
          contentFields,
          dateFields
        );
        const updateOperationFields = () => {
          const isReport = operation.value === 'generate_report';
          dateFields.hidden = !isReport;
          contentFields.hidden = isReport;
          fileField.hidden = operation.value === 'add_note';
          file.required = ['add_photo', 'add_audio'].includes(operation.value);
          text.required = operation.value === 'add_note';
          file.accept = operation.value === 'add_photo'
            ? 'image/jpeg,image/png,image/webp'
            : 'audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/webm';
          if (operation.value === 'add_audio') text.value = '';
        };
        operation.addEventListener('change', updateOperationFields);
        updateOperationFields();
        status.textContent = 'Chargement des chantiers...';
        try {
          const data = await AIApi.get('/api/ai/chantier/sites');
          (data.sites || []).forEach((item) => site.add(new Option(item.nom, String(item.id))));
          if (!data.sites || !data.sites.length) {
            site.disabled = true;
            status.textContent = 'Aucun chantier enregistré. Créez-en un dans l’espace spécialisé avant de poursuivre.';
            const link = node('a', 'pro-button pro-button-secondary', 'Ouvrir Assistant de Chantier');
            link.href = skill.workspace_url;
            card.append(form, status, link);
            return;
          }
          status.textContent = '';
        } catch (error) {
          status.textContent = error.message || 'Impossible de charger les chantiers.';
          status.className = 'pro-agent-error';
        }
        execute = () => {
          if (operation.value === 'generate_report') {
            return AIApi.post(`/api/ai/chantier/sites/${encodeURIComponent(site.value)}/report`, {
              date_debut: dateStart.value,
              date_fin: dateEnd.value,
            });
          }
          const data = new FormData();
          const kind = { add_note: 'note', add_photo: 'photo', add_audio: 'audio' }[operation.value];
          data.append('kind', kind);
          data.append('texte', text.value);
          if (file.files[0]) data.append('fichier', file.files[0]);
          return AIApi.upload(`/api/ai/chantier/sites/${encodeURIComponent(site.value)}/entries`, data);
        };
      } else if (skill.id === 'achats') {
        const file = node('input');
        file.type = 'file';
        file.accept = '.pdf,image/jpeg,image/png,image/webp';
        file.required = true;
        const site = node('select');
        site.add(new Option('Sans affectation', ''));
        form.append(formField('Facture PDF ou image', file), formField('Chantier (facultatif)', site));
        status.textContent = 'Chargement des chantiers...';
        try {
          const data = await AIApi.get('/api/ai/achats/sites');
          (data.sites || []).forEach((item) => site.add(new Option(item.nom, String(item.id))));
          status.textContent = '';
        } catch (error) {
          status.textContent = error.message || 'Impossible de charger les chantiers.';
          status.className = 'pro-agent-error';
        }
        execute = () => {
          const data = new FormData();
          data.append('fichier', file.files[0]);
          if (site.value) data.append('chantier_id', site.value);
          return AIApi.upload('/api/ai/achats/invoices/analyze', data);
        };
      } else if (skill.id === 'travaux_sup') {
        const sources = node('select');
        sources.add(new Option('Coller le devis ci-dessous', ''));
        const quote = node('textarea');
        quote.maxLength = 30000;
        const observation = node('textarea');
        observation.maxLength = 30000;
        observation.value = task;
        observation.required = true;
        const sourceRequiredMessage = 'Sélectionnez une analyse existante ou collez le devis initial.';
        const validateSource = () => {
          quote.setCustomValidity(sources.value || quote.value.trim() ? '' : sourceRequiredMessage);
        };
        sources.addEventListener('change', validateSource);
        quote.addEventListener('input', validateSource);
        validateSource();
        const refreshSources = async (selectNewest) => {
          const previous = sources.value;
          const data = await AIApi.get('/api/ai/travaux_sup/sources');
          const analyses = data.analyses || [];
          sources.replaceChildren(new Option('Coller le devis ci-dessous', ''));
          analyses.forEach((item) => {
            sources.add(new Option(item.titre, String(item.id)));
          });
          if (analyses.some((item) => String(item.id) === previous)) {
            sources.value = previous;
          } else if (selectNewest && !quote.value.trim() && analyses.length) {
            sources.value = String(analyses[0].id);
          }
          validateSource();
        };
        form.append(
          formField('Analyse de devis existante (facultatif)', sources),
          formField('Devis initial', quote),
          formField('Constat de chantier', observation)
        );
        status.textContent = 'Chargement des analyses de devis...';
        try {
          await refreshSources(false);
          status.textContent = '';
        } catch (error) {
          status.textContent = error.message || 'Impossible de charger les analyses existantes.';
          status.className = 'pro-agent-error';
        }
        prepare = () => refreshSources(true);
        execute = async () => {
          const payload = {
            devis_text: quote.value,
            constat_text: observation.value,
          };
          if (sources.value) payload.quote_analysis_id = Number(sources.value);
          return AIApi.post('/api/ai/travaux_sup/analyze', payload);
        };
      } else if (skill.id === 'coordination') {
        const followup = node('select');
        const channel = node('select');
        [['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['email', 'E-mail']].forEach(([value, label]) => channel.add(new Option(label, value)));
        const tone = node('select');
        [['professionnel', 'Professionnel'], ['chaleureux', 'Chaleureux'], ['direct', 'Direct']].forEach(([value, label]) => tone.add(new Option(label, value)));
        form.append(
          formField('Action de suivi', followup),
          formField('Canal du brouillon', channel),
          formField('Ton', tone)
        );
        status.textContent = 'Chargement des actions de suivi...';
        try {
          const data = await AIApi.get('/api/ai/coordination/overview');
          const rows = (data.followups || []).filter((item) => item.statut === 'a_faire');
          rows.forEach((item) => followup.add(new Option(
            `${item.sujet} — ${item.due_date || 'sans échéance'}`,
            String(item.id)
          )));
          if (!rows.length) {
            status.textContent = 'Aucune action de suivi. Créez-en une dans l’espace spécialisé avant de préparer un brouillon.';
            const link = node('a', 'pro-button pro-button-secondary', 'Ouvrir Coordination et Relances');
            link.href = skill.workspace_url;
            card.append(form, status, link);
            return;
          }
          status.textContent = '';
        } catch (error) {
          status.textContent = error.message || 'Impossible de charger les actions de suivi.';
          status.className = 'pro-agent-error';
        }
        execute = async () => ({
          followup_id: Number(followup.value),
          ...(await AIApi.post('/api/ai/coordination/draft', {
            followup_id: Number(followup.value),
            canal: channel.value,
            ton: tone.value,
          })),
          sent: false,
        });
      } else {
        status.textContent = 'Action non disponible.';
        status.className = 'pro-agent-error';
        card.appendChild(status);
        return;
      }

      const submit = node('button', 'pro-button', skill.operation_label || 'Exécuter');
      submit.type = 'submit';
      const workspace = node('a', 'pro-button pro-button-secondary', 'Ouvrir l’espace spécialisé');
      workspace.href = skill.workspace_url;
      form.append(submit, workspace);
      card.append(form, status);
      const run = executeSkillForm(
        card,
        skill,
        form,
        status,
        submit,
        execute,
        prepare,
        conversationId,
        taskId
      );
      return { skill, form, status, submit, prepare, run };
    } else {
      card.appendChild(node('p', '', 'Abonnement individuel requis. Vos abonnements et droits existants restent inchangés.'));
      const link = node('a', 'pro-button pro-button-secondary', 'Consulter la compétence');
      link.href = skill.workspace_url;
      card.appendChild(link);
    }
  }

  function addCoordinatedExecution(task, controllers, conversationId) {
    const plannedSkills = Array.isArray(task.skills) ? task.skills.length : 0;
    if (plannedSkills < 2 || !controllers.length) return;
    controllers.forEach((controller) => {
      controller.form.dataset.coordinated = 'true';
      controller.submit.hidden = true;
    });

    const panel = node('div', 'pro-task-actions');
    panel.dataset.taskId = String(task.id);
    panel.appendChild(node('h4', '', 'Plan coordonné'));
    panel.appendChild(node(
      'p',
      '',
      `${controllers.length} étape(s) disponible(s) sur ${plannedSkills}. Les étapes seront exécutées dans l’ordre proposé par les modules existants. Si une étape manque d’informations, les résultats précédents restent sauvegardés et vous pourrez reprendre le plan.`
    ));
    const launch = node('button', 'pro-button', 'Exécuter le plan coordonné');
    launch.type = 'button';
    const status = node('p', 'pro-skill-status', '');
    status.setAttribute('aria-live', 'polite');
    panel.append(launch, status);
    resultsEl.appendChild(panel);

    launch.addEventListener('click', async () => {
      const pending = controllers.filter(
        (controller) => controller.form.dataset.completed !== 'true'
      );
      if (!pending.length) return;
      try {
        for (const controller of pending) {
          await controller.prepare();
          if (!controller.form.reportValidity()) {
            controller.status.textContent = 'Complétez les informations requises avant de poursuivre.';
            return;
          }
        }
      } catch (error) {
        status.className = 'pro-agent-error';
        status.textContent = error.message || 'Impossible de vérifier les informations des étapes.';
        return;
      }
      const operations = pending.map(
        (controller) => `${controller.skill.name} — ${controller.skill.operation_label || 'opération proposée'}`
      ).join('\n• ');
      if (!window.confirm(
        `Confirmer l’exécution coordonnée de ${pending.length} opération(s) ?\n\n• ${operations}\n\nAucun achat, paiement ou envoi externe ne sera effectué. Si plusieurs résultats sont disponibles, l’agent demandera ensuite une synthèse IA qui consomme le quota.`
      )) return;

      launch.disabled = true;
      for (let index = 0; index < pending.length; index += 1) {
        const controller = pending[index];
        status.className = 'pro-skill-status';
        status.textContent = `Étape ${index + 1}/${pending.length} : ${controller.skill.name}...`;
        if (!await controller.run()) {
          status.className = 'pro-agent-error';
          status.textContent = `Le plan est en pause à l’étape ${index + 1}. Les étapes déjà enregistrées sont conservées; corrigez les informations ou réessayez la sauvegarde.`;
          launch.disabled = false;
          return;
        }
      }

      status.textContent = 'Toutes les étapes disponibles sont exécutées et enregistrées.';
      const synthesisFailed = completedSkillCount >= 2
        && !await synthesizeCurrentResults();
      launch.disabled = true;
      try {
        await loadConversationTasks(conversationId);
      } catch (error) {
        status.className = 'pro-agent-error';
        status.textContent = `Résultats enregistrés, mais l’état de la tâche n’a pas pu être actualisé : ${error.message || 'erreur inconnue.'}`;
        return;
      }
      if (synthesisFailed) {
        resultsEl.appendChild(node(
          'p',
          'pro-agent-error',
          'Les résultats sont enregistrés, mais leur synthèse n’a pas abouti. Vous pouvez la relancer séparément.'
        ));
      }
    });
  }

  function storeLazCompanyId(value) {
    try {
      if (value) sessionStorage.setItem('batiswift_laz_company_id', value);
      else sessionStorage.removeItem('batiswift_laz_company_id');
    } catch (error) { /* sessionStorage indisponible : contexte en mémoire seulement */ }
  }

  function showLazError(message) {
    if (!lazErrorEl) return;
    lazErrorEl.hidden = !message;
    lazErrorEl.textContent = message || '';
  }

  function renderLazStatus() {
    if (!lazConnectEl || !lazStatusEl) return;
    const expired = lazState.connected && lazState.expiresAt
      && new Date(lazState.expiresAt).getTime() <= Date.now();
    const connected = lazState.connected && !expired;
    lazStatusEl.textContent = lazState.connected && expired
      ? `Laz connecté (entreprise ${lazState.companyId}) — session expirée, reconnectez-vous`
      : connected
        ? `Laz connecté (entreprise ${lazState.companyId})`
        : 'Laz non connecté';
    if (lazDisconnectBtn) lazDisconnectBtn.hidden = !lazState.companyId;
    if (lazSyncRow) lazSyncRow.hidden = !connected;
    if (lazSyncEnabled) lazSyncEnabled.checked = Boolean(lazState.syncEnabled);
  }

  async function refreshLazStatus() {
    try {
      const data = await AIApi.get('/api/artisan/laz-sync');
      const connections = Array.isArray(data.connections) ? data.connections : [];
      const current = connections.find((item) => item.company_id === lazState.companyId)
        || connections.find((item) => !item.token_expired)
        || null;
      if (current) {
        lazState.connected = !current.token_expired;
        lazState.companyId = current.company_id;
        lazState.expiresAt = current.expires_at || null;
        lazState.syncEnabled = Boolean(current.sync_enabled);
        storeLazCompanyId(current.company_id);
      } else {
        lazState.connected = false;
        lazState.syncEnabled = false;
        lazState.companyId = null;
        lazState.expiresAt = null;
        storeLazCompanyId(null);
      }
    } catch (error) {
      lazState.connected = false;
      lazState.syncEnabled = false;
    }
    renderLazStatus();
    if (lazState.connected) {
      loadLazModules();
    } else if (lazModulesEl) {
      lazModulesEl.hidden = true;
    }
  }

  // Synchronisation Laz par module (chantier 3) : LECTURE SEULE via
  // /api/pro/v1/laz/modules et /api/pro/v1/laz/sync/<module>. Les écritures
  // Laz restent portées par les actions en attente avec confirmation.
  async function loadLazModules() {
    if (!lazModulesEl) return;
    try {
      const data = await AIApi.get('/api/pro/v1/laz/modules');
      renderLazModules(data);
    } catch (error) {
      lazModulesEl.hidden = true;
    }
  }

  function renderLazModules(data) {
    if (!lazModulesListEl) return;
    const modules = Array.isArray(data.modules) ? data.modules : [];
    lazModulesListEl.replaceChildren();
    for (const module of modules) {
      const syncable = typeof LazSync !== 'undefined'
        ? LazSync.isSynchronizable(module)
        : module.available !== false;
      const card = node('div', 'pro-laz-module');
      card.appendChild(node('span', 'pro-agent-notice', module.label || module.key));
      const btn = node(
        'button',
        'pro-button pro-button-secondary',
        module.available === false ? 'Indisponible' : 'Synchroniser',
      );
      btn.type = 'button';
      btn.disabled = !syncable || !lazState.connected;
      if (module.available === false && module.reason) {
        // Module signalé indisponible (ex. documents : pas d'API Laz
        // documents) — la raison est exposée dans le titre du bouton.
        btn.title = module.reason;
      }
      btn.addEventListener('click', () => syncLazModule(module.key));
      card.appendChild(btn);
      lazModulesListEl.appendChild(card);
    }
    lazModulesEl.hidden = false;
  }

  async function syncLazModule(key) {
    if (!lazSyncResultsEl) return;
    lazSyncResultsEl.replaceChildren(node('p', 'pro-agent-notice', 'Synchronisation…'));
    try {
      const query = lazState.companyId
        ? `?laz_company_id=${encodeURIComponent(lazState.companyId)}`
        : '';
      const data = await AIApi.get(`/api/pro/v1/laz/sync/${encodeURIComponent(key)}${query}`);
      renderLazSyncResults(data);
    } catch (error) {
      const reconnect = error.data && error.data.requires_laz_reconnection;
      const companyRequired = error.data && error.data.requires_company_selection;
      const message = companyRequired
        ? 'Choisis l’entreprise Laz à synchroniser.'
        : (reconnect
          ? 'Reconnexion Laz requise pour synchroniser ce module.'
          : (error.message || 'Synchronisation impossible.'));
      lazSyncResultsEl.replaceChildren(node('p', 'pro-agent-error', message));
      if (reconnect) await refreshLazStatus();
    }
  }

  function renderLazSyncResults(data) {
    if (!lazSyncResultsEl) return;
    const children = [];
    const summary = typeof LazSync !== 'undefined' ? LazSync.summarizeSync(data) : [];
    for (const entry of summary) {
      children.push(node('p', 'pro-agent-notice', `${entry.name} : ${entry.count} élément(s)`));
    }
    if (typeof LazSync !== 'undefined') {
      for (const { field, cents } of LazSync.moneyEntries(data)) {
        children.push(node('p', 'pro-agent-notice', `${field} : ${LazSync.formatCents(cents)}`));
      }
    }
    for (const warning of (data.warnings || [])) {
      children.push(node('p', 'pro-agent-error', `Avertissement (${warning.read}) : ${warning.reason}`));
    }
    lazSyncResultsEl.replaceChildren(...children);
  }

  async function connectLaz(code, companyId) {
    showLazError('');
    try {
      const data = await AIApi.post('/api/artisan/laz-sync/connection', {
        laz_auth_code: code,
        laz_company_id: companyId,
      });
      lazState.authCode = null;
      lazState.companyId = data.company_id || companyId;
      lazState.connected = true;
      lazState.expiresAt = data.expires_at || null;
      lazState.syncEnabled = Boolean(data.sync_enabled);
      storeLazCompanyId(lazState.companyId);
      if (lazForm) lazForm.reset();
      if (lazForm) lazForm.hidden = true;
      await refreshLazStatus();
    } catch (error) {
      showLazError(error.message || 'Connexion Laz impossible. Demandez un nouveau code dans les paramètres Laz.');
    }
  }

  function captureLazRedirect() {
    let params;
    try {
      params = new URLSearchParams(window.location.search);
    } catch (error) {
      return;
    }
    const code = params.get('laz_auth_code');
    const company = params.get('laz_company_id');
    if (code && company) {
      lazState.authCode = code;
      lazState.companyId = company;
      // Le code est à usage unique : on le retire de l'URL immédiatement.
      params.delete('laz_auth_code');
      params.delete('laz_company_id');
      const query = params.toString();
      window.history.replaceState(
        {},
        '',
        window.location.pathname + (query ? `?${query}` : '') + window.location.hash,
      );
      connectLaz(code, company);
      return;
    }
    if (company) {
      lazState.companyId = company;
      storeLazCompanyId(company);
      return;
    }
    try {
      lazState.companyId = sessionStorage.getItem('batiswift_laz_company_id');
    } catch (error) { /* pas de contexte persisté */ }
  }

  async function submitChat(message, options = {}) {
    const submit = document.getElementById('pro-chat-send');
    const origSubmitHtml = submit ? submit.innerHTML : '';
    if (submit) {
      submit.disabled = true;
      submit.setAttribute('aria-busy', 'true');
      if (window.BatiSwiftLoader && window.BatiSwiftLoader.inline) {
        submit.replaceChildren(window.BatiSwiftLoader.inline('Envoi…'));
      }
    }
    if (!options.preserveResults) resultsEl.replaceChildren();
    appendMessage('user', message);
    let chatLoaderRow = null;
    if (window.BatiSwiftLoader && window.BatiSwiftLoader.block) {
      chatLoaderRow = window.BatiSwiftLoader.block('Analyse en cours…');
      resultsEl.appendChild(chatLoaderRow);
    }
    try {
      const request = {
        message,
        conversation_id: currentConversationId,
      };
      if (chatDocSelect && chatDocSelect.value) {
        request.document_ids = [Number(chatDocSelect.value)];
      }
      if (chatSiteSelect && chatSiteSelect.value) {
        request.site_id = Number(chatSiteSelect.value);
      }
      if (lazState.companyId) {
        // Le backend utilise la connexion Laz en cache ; le code temporaire
        // n'est transmis que s'il n'a pas encore été échangé.
        request.laz_company_id = lazState.companyId;
        if (lazState.authCode) request.laz_auth_code = lazState.authCode;
      }
      if (options.mode === 'synthesize_results') {
        request.mode = options.mode;
        request.results = options.results;
      }
      const data = await AIApi.post('/api/pro/v1/chat', request);
      currentConversationId = data.conversation_id || currentConversationId;
      const selectedConversation = conversations.find(
        (item) => item.id === currentConversationId
      );
      if (selectedConversation && data.conversation_title) {
        selectedConversation.title = data.conversation_title;
        const option = Array.from(conversationSelect.options).find(
          (item) => item.value === String(currentConversationId)
        );
        if (option) option.textContent = data.conversation_title;
      }
      appendMessage('assistant', data.reply);
      conversation.push({ role: 'user', content: message }, { role: 'assistant', content: data.reply });
      if (data.recommendations && data.recommendations.length) {
        renderRecommendations(data.recommendations);
      }
      if (data.marketplace) renderMarketplace(data.marketplace, resultsEl);
      if (data.context_used || data.context_unavailable || data.workspace) renderContextResult(data);
      if (data.pending_action) renderLazActions([data.pending_action]);
      await loadLazPendingActions();
      const skills = data.skills || (data.skill ? [data.skill] : []);
      const controllers = [];
      for (const skill of skills) {
        try {
          const controller = await renderSkill(
            skill,
            message,
            currentConversationId,
            data.task ? data.task.id : null
          );
          if (controller) controllers.push(controller);
        } catch (error) {
          const card = node('article', 'pro-skill-card');
          card.appendChild(node('h4', '', skill.name));
          card.appendChild(node(
            'p',
            'pro-agent-error',
            error.message || 'Les données nécessaires à cette compétence ne sont pas disponibles.'
          ));
          resultsEl.appendChild(card);
        }
      }
      if (data.task) addCoordinatedExecution(data.task, controllers, currentConversationId);
      chatInput.value = '';
      return true;
    } catch (error) {
      if (options.preserveResults) {
        resultsEl.appendChild(node(
          'p',
          'pro-agent-error',
          error.message || 'La synthèse n’a pas pu être réalisée.'
        ));
      } else {
        showError(error);
      }
      return false;
    } finally {
      if (chatLoaderRow && chatLoaderRow.parentNode) chatLoaderRow.remove();
      if (submit) {
        submit.disabled = false;
        submit.removeAttribute('aria-busy');
        submit.innerHTML = origSubmitHtml;
      }
    }
  }

  function readCriteria() {
    const criteria = {};
    const profession = document.getElementById('pro-search-trade').value.trim();
    const city = document.getElementById('pro-search-city').value.trim();
    const radius = document.getElementById('pro-search-radius').value;
    const budget = document.getElementById('pro-search-budget').value;
    if (profession) criteria.profession = profession;
    if (city) criteria.city = city;
    if (radius) criteria.radius_km = Number(radius);
    if (budget) criteria.budget_min = Number(budget);
    return criteria;
  }

  function fillCriteria(criteria) {
    document.getElementById('pro-search-trade').value = criteria.profession || '';
    document.getElementById('pro-search-city').value = criteria.city || '';
    document.getElementById('pro-search-radius').value = criteria.radius_km || '';
    document.getElementById('pro-search-budget').value = criteria.budget_min ?? '';
  }

  async function loadPreferences() {
    const data = await AIApi.get('/api/pro/v1/preferences');
    preferences = data.preferences || [];
    preferenceSelect.replaceChildren(new Option('Aucune préférence', ''));
    preferences.forEach((preference) => {
      preferenceSelect.add(new Option(preference.name, String(preference.id)));
    });
    preferenceDelete.disabled = !preferences.length;
  }

  async function loadAutonomySettings() {
    const labels = {
      observer: 'Observer',
      prepare: 'Préparer',
      authorize: 'Agir sous autorisation',
      supervised: 'Supervisé',
      assisted: 'Assisté',
    };
    try {
      const data = await AIApi.get('/api/pro/v1/settings');
      const settings = data.settings || {};
      const level = labels[settings.autonomy_level] ? settings.autonomy_level : 'supervised';
      autonomyLevel.value = level;
      if (modeBadge) {
        modeBadge.textContent = `Mode : ${labels[level]} · Validation humaine requise`;
      }
      autonomyStatus.className = 'pro-agent-notice';
      const policyText = level === 'observer'
        ? 'Mode Observer : lecture, analyse et recommandations uniquement.'
        : (settings.execution_policy && settings.execution_policy.planning_scope === 'proactive_suggestions')
          ? `Mode ${labels[level]} : l’agent prépare les étapes et compétences utiles.`
          : 'Mode supervisé : l’agent répond à la demande explicite.';
      autonomyStatus.textContent = `${policyText} Toute opération métier exige votre action explicite. Achats, paiements, envois de devis/avenants/relances et écritures externes ne sont jamais automatisés.`;
    } catch (error) {
      autonomyLevel.value = 'supervised';
      autonomyStatus.className = 'pro-agent-error';
      autonomyStatus.textContent = `Niveau enregistré non vérifié; le choix affiché n’a pas été appliqué. ${error.message || ''}`;
    }
  }

  async function loadConversationTasks(conversationId) {
    const data = await AIApi.get(
      `/api/pro/v1/tasks?conversation_id=${encodeURIComponent(conversationId)}`
    );
    resultsEl.replaceChildren();
    skillSummaries = [];
    completedSkillCount = 0;
    for (const task of (data.tasks || []).slice().reverse()) {
      const controllers = [];
      const taskPanel = node('section', 'pro-task-panel');
      taskPanel.appendChild(node('h4', '', `Tâche ${task.id} · ${formatStatusLabel(task.status)}`));
      taskPanel.appendChild(node('p', 'pro-agent-notice', task.input_text));
      if (['planned', 'proposed', 'prepared', 'pending_validation'].includes(task.status) && !(task.results || []).length) {
        const editForm = node('form', 'pro-task-edit');
        const editedRequest = node('textarea');
        editedRequest.rows = 3;
        editedRequest.maxLength = 6000;
        editedRequest.required = true;
        editedRequest.value = task.input_text;
        const editStatus = node('p', 'pro-skill-status', '');
        const saveEdit = node('button', 'pro-button pro-button-secondary', 'Enregistrer la demande');
        saveEdit.type = 'submit';
        editForm.append(
          formField('Modifier la demande (les compétences planifiées restent inchangées)', editedRequest),
          saveEdit,
          editStatus
        );
        editForm.addEventListener('submit', async (event) => {
          event.preventDefault();
          if (!editedRequest.reportValidity()) return;
          saveEdit.disabled = true;
          editStatus.className = 'pro-skill-status';
          editStatus.textContent = 'Enregistrement de la demande...';
          try {
            await AIApi.put(`/api/pro/v1/tasks/${encodeURIComponent(task.id)}`, {
              input_text: editedRequest.value,
            });
            await loadConversationTasks(conversationId);
          } catch (error) {
            editStatus.className = 'pro-agent-error';
            editStatus.textContent = error.message || 'La demande de la tâche n’a pas pu être enregistrée.';
            saveEdit.disabled = false;
          }
        });
        taskPanel.appendChild(editForm);
      }
      resultsEl.appendChild(taskPanel);
      for (const skill of task.skills || []) {
        const result = (task.results || []).find(
          (item) => item.skill_id === skill.id
        );
        if (!result) {
          const controller = await renderSkill(
            skill,
            task.input_text,
            conversationId,
            task.id
          );
          if (controller) controllers.push(controller);
          continue;
        }
        const card = node('article', 'pro-skill-card');
        card.appendChild(node('h4', '', skill.name));
        card.appendChild(node('p', 'pro-agent-notice', 'Résultat sauvegardé dans cette tâche.'));
        card.appendChild(node('p', '', result.summary));
        const link = node('a', 'pro-button pro-button-secondary', 'Ouvrir l’espace spécialisé');
        link.href = skill.workspace_url;
        card.appendChild(link);
        resultsEl.appendChild(card);
        const existing = skillSummaries.findIndex(
          (item) => item.skill_id === skill.id && item.task_id === task.id
        );
        const savedResult = { ...result, task_id: task.id };
        if (existing >= 0) skillSummaries[existing] = savedResult;
        else skillSummaries.push(savedResult);
      }
      addCoordinatedExecution(task, controllers, conversationId);
    }
    completedSkillCount = skillSummaries.filter(
      (item) => Number.isInteger(item.task_id)
    ).length;
    synthesizeButton.hidden = completedSkillCount < 2;
  }

  async function loadConversation(conversationId) {
    const data = await AIApi.get(
      `/api/pro/v1/conversations/${encodeURIComponent(conversationId)}`
    );
    const item = data.conversation;
    currentConversationId = item.id;
    conversationSelect.value = String(item.id);
    conversation.splice(0, conversation.length, ...(item.messages || []));
    historyEl.replaceChildren();
    conversation.forEach((message) => appendMessage(message.role, message.content));
    resultsEl.replaceChildren();
    await loadConversationTasks(item.id);
    await loadLazPendingActions();
  }

  async function loadConversations(selectedId) {
    const data = await AIApi.get('/api/pro/v1/conversations');
    conversations = data.conversations || [];
    if (!conversations.length) {
      const created = await AIApi.post('/api/pro/v1/conversations', {});
      conversations = [created.conversation];
    }
    conversationSelect.replaceChildren();
    conversations.forEach((item) => {
      conversationSelect.add(new Option(item.title, String(item.id)));
    });
    const target = conversations.find((item) => item.id === selectedId) || conversations[0];
    await loadConversation(target.id);
  }

  function syncDocumentSelectors() {
    if (chatDocSelect) {
      const prev = chatDocSelect.value;
      chatDocSelect.replaceChildren(new Option('Aucun document joint', ''));
      documentsCache.forEach((item) => {
        chatDocSelect.add(new Option(`${item.title} (${item.filename})`, String(item.id)));
      });
      if (documentsCache.some((item) => String(item.id) === prev)) {
        chatDocSelect.value = prev;
      }
    }
  }

  function syncSiteSelectors() {
    [chatSiteSelect, documentSite].forEach((sel) => {
      if (!sel) return;
      const prev = sel.value;
      const placeholder = sel === chatSiteSelect ? 'Tous les chantiers' : 'Aucun chantier associé';
      sel.replaceChildren(new Option(placeholder, ''));
      sitesCache.forEach((site) => {
        sel.add(new Option(site.nom, String(site.id)));
      });
      if (sitesCache.some((site) => String(site.id) === prev)) {
        sel.value = prev;
      }
    });
  }

  async function loadDocument(documentId) {
    const data = await AIApi.get(
      `/api/pro/v1/documents/${encodeURIComponent(documentId)}`
    );
    const item = data.document;
    documentSelect.value = String(item.id);
    documentText.textContent = item.extracted_text;
    documentText.hidden = false;
    documentStatus.className = 'pro-skill-status';
    documentStatus.textContent = item.extraction_method === 'ai_vision'
      ? 'Texte extrait avec l’IA ; le résultat peut nécessiter une vérification.'
      : 'Texte extrait localement sans appel IA.';
    documentDelete.disabled = false;
    if (documentAskAgent) documentAskAgent.disabled = false;
  }

  async function loadDocuments(selectedId) {
    const data = await AIApi.get('/api/pro/v1/documents');
    documentsCache = data.documents || [];
    syncDocumentSelectors();
    documentSelect.replaceChildren(new Option('Aucun document', ''));
    documentsCache.forEach((item) => {
      documentSelect.add(new Option(`${item.title} — ${item.filename}`, String(item.id)));
    });
    const selected = documentsCache.find((item) => item.id === selectedId) || documentsCache[0];
    if (selected) {
      await loadDocument(selected.id);
    } else {
      documentText.textContent = '';
      documentText.hidden = true;
      documentStatus.textContent = '';
      documentStatus.className = 'pro-skill-status';
      documentDelete.disabled = true;
      if (documentAskAgent) documentAskAgent.disabled = true;
    }
  }

  async function loadAllTasks() {
    if (!tasksListEl) return;
    tasksListEl.replaceChildren(node('p', 'pro-muted-desc', 'Chargement des tâches...'));
    const statusFilter = taskFilterStatus ? taskFilterStatus.value : '';
    const query = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
    try {
      const data = await AIApi.get(`/api/pro/v1/tasks${query}`);
      const tasks = data.tasks || [];
      tasksListEl.replaceChildren();
      if (!tasks.length) {
        tasksListEl.appendChild(node('div', 'ai-empty', 'Aucune tâche pour le moment. Créez une tâche ou demandez à l’Agent IA d’en préparer une.'));
        return;
      }
      tasks.forEach((task) => {
        const card = node('article', 'pro-task-card');
        const head = node('div', 'pro-list-card-head');
        head.appendChild(node('strong', '', task.title || `Tâche #${task.id}`));
        const badges = node('div', 'pro-badges-row');
        badges.appendChild(node('span', formatStatusBadgeClass(task.status), formatStatusLabel(task.status)));
        badges.appendChild(node('span', 'ai-badge ai-badge-neutral', `Priorité : ${formatPriorityLabel(task.priority)}`));
        if (task.due_date) {
          badges.appendChild(node('span', 'ai-badge ai-badge-neutral', `Échéance : ${formatDate(task.due_date)}`));
        }
        head.appendChild(badges);
        card.appendChild(head);
        card.appendChild(node('p', 'pro-muted-desc', task.input_text));

        if (task.skills && task.skills.length) {
          const skRow = node('div', 'pro-badges-row');
          task.skills.forEach((sk) => {
            skRow.appendChild(node('span', 'ai-badge ai-badge-gold', `${sk.name} · ${sk.operation_label}`));
          });
          card.appendChild(skRow);
        }

        if (task.results && task.results.length) {
          task.results.forEach((res) => {
            card.appendChild(node('div', 'ai-note-muted', `Résultat (${res.skill_id}) : ${res.summary}`));
          });
        }

        const actions = node('div', 'pro-task-card-actions');
        if (task.status === 'pending_validation') {
          const valBtn = node('button', 'pro-button', 'Valider et planifier');
          valBtn.type = 'button';
          valBtn.addEventListener('click', async () => {
            valBtn.disabled = true;
            try {
              await AIApi.put(`/api/pro/v1/tasks/${encodeURIComponent(task.id)}`, {
                status: 'planned',
                validated: true,
              });
              await loadAllTasks();
              loadDashboard();
            } catch (err) {
              alert(err.message);
              valBtn.disabled = false;
            }
          });
          actions.appendChild(valBtn);
        }
        if (['proposed', 'prepared', 'planned', 'in_progress'].includes(task.status) && !(task.skills && task.skills.length)) {
          const doneBtn = node('button', 'pro-button', 'Marquer terminée');
          doneBtn.type = 'button';
          doneBtn.addEventListener('click', async () => {
            doneBtn.disabled = true;
            try {
              await AIApi.put(`/api/pro/v1/tasks/${encodeURIComponent(task.id)}`, {
                status: 'completed',
              });
              await loadAllTasks();
              loadDashboard();
            } catch (err) {
              alert(err.message);
              doneBtn.disabled = false;
            }
          });
          actions.appendChild(doneBtn);
        }
        if (task.skills && task.skills.length && task.status !== 'completed' && task.status !== 'canceled') {
          const openConvBtn = node('button', 'pro-button pro-button-secondary', 'Ouvrir dans l’Agent IA');
          openConvBtn.type = 'button';
          openConvBtn.addEventListener('click', async () => {
            await loadConversation(task.conversation_id);
            switchTab('agent');
          });
          actions.appendChild(openConvBtn);
        }
        if (!['completed', 'canceled'].includes(task.status)) {
          const cancelBtn = node('button', 'pro-button pro-button-secondary', 'Annuler');
          cancelBtn.type = 'button';
          cancelBtn.addEventListener('click', async () => {
            cancelBtn.disabled = true;
            try {
              await AIApi.put(`/api/pro/v1/tasks/${encodeURIComponent(task.id)}`, { status: 'canceled' });
              await loadAllTasks();
              loadDashboard();
            } catch (err) {
              alert(err.message);
              cancelBtn.disabled = false;
            }
          });
          actions.appendChild(cancelBtn);
        }
        const delBtn = node('button', 'pro-button pro-button-secondary', 'Supprimer');
        delBtn.type = 'button';
        delBtn.addEventListener('click', async () => {
          if (!window.confirm('Supprimer cette tâche ?')) return;
          delBtn.disabled = true;
          try {
            await AIApi.del(`/api/pro/v1/tasks/${encodeURIComponent(task.id)}`);
            await loadAllTasks();
            loadDashboard();
          } catch (err) {
            alert(err.message);
            delBtn.disabled = false;
          }
        });
        actions.appendChild(delBtn);
        card.appendChild(actions);
        tasksListEl.appendChild(card);
      });
    } catch (error) {
      tasksListEl.replaceChildren(node('p', 'pro-agent-error', error.message || 'Impossible de charger les tâches.'));
    }
  }

  async function loadDashboard() {
    if (!dashboardKpis) return;
    try {
      const data = await AIApi.get('/api/pro/v1/dashboard');
      const ov = data.overview || {};
      sitesCache = data.sites || [];
      syncSiteSelectors();

      if (navTasksCount) {
        const openCount = ov.open_tasks || 0;
        navTasksCount.hidden = openCount === 0;
        navTasksCount.textContent = String(openCount);
        navTasksCount.className = `module-pill ${ov.pending_validation_tasks ? 'pill-active' : 'pill-inactive'}`;
      }

      const kpis = [
        { label: 'Chantiers en cours', value: ov.active_sites ?? 0 },
        { label: 'Tâches ouvertes', value: ov.open_tasks ?? 0 },
        { label: 'En attente de validation', value: ov.pending_validation_tasks ?? 0, warn: (ov.pending_validation_tasks || 0) > 0 },
        { label: 'Devis analysés', value: ov.quotes_count ?? 0 },
        { label: 'Factures contrôlées', value: ov.invoices_count ?? 0 },
        { label: 'Relances à faire', value: ov.followups_todo ?? 0 },
        { label: 'Documents extraits', value: ov.documents_count ?? 0 },
      ];
      dashboardKpis.replaceChildren();
      kpis.forEach((k) => {
        const box = node('div', `ai-kpi${k.warn ? ' warn' : ''}`);
        box.appendChild(node('span', '', k.label));
        box.appendChild(node('strong', '', String(k.value)));
        dashboardKpis.appendChild(box);
      });

      dashboardAlerts.replaceChildren();
      (data.alerts || []).forEach((al) => {
        const row = node('div', `pro-alert-item ${al.level || 'info'}`);
        const textWrap = node('div');
        textWrap.appendChild(node('strong', '', al.title));
        textWrap.appendChild(node('p', '', al.message));
        row.appendChild(textWrap);
        if (al.workspace_url) {
          const link = node('a', 'pro-button pro-button-secondary', 'Vérifier');
          link.href = al.workspace_url;
          if (al.workspace_url.includes('#tasks')) {
            link.addEventListener('click', (e) => {
              e.preventDefault();
              switchTab('tasks');
            });
          }
          row.appendChild(link);
        }
        dashboardAlerts.appendChild(row);
      });

      dashboardTasks.replaceChildren();
      const tasks = (data.tasks || []).slice(0, 5);
      if (!tasks.length) {
        dashboardTasks.appendChild(node('div', 'ai-empty', 'Aucune tâche en cours. Lancez une demande à l’Agent IA ou créez une tâche.'));
      } else {
        const stack = node('div', 'pro-list-stack');
        tasks.forEach((t) => {
          const item = node('div', 'pro-list-card');
          const head = node('div', 'pro-list-card-head');
          head.appendChild(node('strong', '', t.title || `Tâche #${t.id}`));
          head.appendChild(node('span', formatStatusBadgeClass(t.status), formatStatusLabel(t.status)));
          item.appendChild(head);
          item.appendChild(node('p', '', (t.input_text || '').slice(0, 120)));
          stack.appendChild(item);
        });
        dashboardTasks.appendChild(stack);
      }

      dashboardActivity.replaceChildren();
      const activityStack = node('div', 'pro-list-stack');
      (data.sites || []).slice(0, 3).forEach((s) => {
        const card = node('div', 'pro-list-card');
        const head = node('div', 'pro-list-card-head');
        head.appendChild(node('strong', '', s.nom));
        const budget = s.budget_summary || {};
        head.appendChild(node('span', `ai-badge ${budget.niveau === 'depassement' ? 'ai-badge-bad' : budget.niveau === 'vigilance' ? 'ai-badge-warn' : 'ai-badge-neutral'}`, `${s.invoices_count || 0} facture(s) · ${s.entries_count || 0} entrée(s)`));
        card.appendChild(head);
        if (budget.messages && budget.messages.length) {
          card.appendChild(node('p', '', budget.messages[0]));
        }
        activityStack.appendChild(card);
      });
      (data.recent_analyses?.quotes || []).slice(0, 2).forEach((q) => {
        const card = node('div', 'pro-list-card');
        card.appendChild(node('strong', '', `Devis : ${q.titre}`));
        card.appendChild(node('p', '', q.synthese || `Analysé le ${formatDate(q.created_at)}`));
        activityStack.appendChild(card);
      });
      if (!activityStack.children.length) {
        dashboardActivity.appendChild(node('div', 'ai-empty', 'Aucun chantier ni analyse enregistrée pour le moment.'));
      } else {
        dashboardActivity.appendChild(activityStack);
      }

      dashboardOpportunities.replaceChildren();
      const opps = data.opportunities || [];
      if (!opps.length) {
        dashboardOpportunities.appendChild(node('div', 'ai-empty', 'Aucune opportunité ne correspond actuellement à vos critères enregistrés.'));
      } else {
        opps.forEach((lead) => dashboardOpportunities.appendChild(renderLeadCard(lead)));
      }
    } catch (error) {
      dashboardAlerts.replaceChildren(node('p', 'pro-agent-error', error.message || 'Impossible de charger le tableau de bord.'));
    }
  }

  async function init() {
    initMobileSidebar();
    try {
      const status = await AIApi.get('/api/pro/v1/status');
      hasProAccess = Boolean(status && status.access);
      if (!hasProAccess) {
        section.hidden = true;
        statusEl.hidden = false;
        statusEl.replaceChildren();
        statusEl.appendChild(node('strong', '', 'BâtiSwift Pro : abonnement requis. '));
        statusEl.appendChild(document.createTextNode('L’espace intégré Assistant Central Pro nécessite un abonnement BâtiSwift Pro actif. Vos modules IA individuels restent accessibles ci-dessous selon leurs abonnements respectifs. '));
        const link = node('a', 'pro-inline-link', 'Consulter les tarifs');
        link.href = '../tarifs.html';
        statusEl.appendChild(link);
        if (modeBadge) modeBadge.textContent = 'Accès Pro : non activé';
        if (userBadgeLabel) userBadgeLabel.textContent = 'Compte Artisan';
        return;
      }
      if (userBadgeLabel) userBadgeLabel.textContent = 'Compte Artisan Pro';
      statusEl.hidden = true;
      section.hidden = false;
      await Promise.all([
        loadPreferences(),
        loadAutonomySettings(),
        loadConversations(currentConversationId),
        loadDocuments(),
      ]);
      if (lazConnectEl) lazConnectEl.hidden = false;
      captureLazRedirect();
      await refreshLazStatus();
      const hashTab = (window.location.hash || '').replace('#', '');
      switchTab(TAB_TITLES[hashTab] ? hashTab : 'dashboard');
    } catch (error) {
      section.hidden = true;
      statusEl.hidden = false;
      showError(error, statusEl);
    }
  }

  if (dashboardRefresh) {
    dashboardRefresh.addEventListener('click', loadDashboard);
  }

  if (taskFilterStatus) {
    taskFilterStatus.addEventListener('change', loadAllTasks);
  }

  if (taskCreateForm) {
    taskCreateForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      taskCreateStatus.className = 'pro-skill-status';
      taskCreateStatus.textContent = 'Création de la tâche...';
      try {
        await AIApi.post('/api/pro/v1/tasks', {
          title: document.getElementById('pro-task-title').value.trim(),
          input_text: document.getElementById('pro-task-desc').value.trim(),
          priority: document.getElementById('pro-task-priority').value,
          due_date: document.getElementById('pro-task-due').value || null,
          status: document.getElementById('pro-task-status').value,
        });
        taskCreateForm.reset();
        taskCreateStatus.textContent = 'Tâche enregistrée.';
        await loadAllTasks();
        loadDashboard();
      } catch (error) {
        taskCreateStatus.className = 'pro-agent-error';
        taskCreateStatus.textContent = error.message || 'Impossible de créer la tâche.';
      }
    });
  }

  chatForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const message = chatInput.value.trim();
    if (!message) return;
    await submitChat(message);
  });

  autonomyForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    autonomySave.disabled = true;
    autonomyStatus.className = 'pro-agent-notice';
    autonomyStatus.textContent = 'Enregistrement du niveau d’assistance...';
    try {
      await AIApi.put('/api/pro/v1/settings', {
        autonomy_level: autonomyLevel.value,
      });
      await loadAutonomySettings();
    } catch (error) {
      autonomyStatus.className = 'pro-agent-error';
      autonomyStatus.textContent = error.message || 'Le niveau n’a pas pu être enregistré.';
    } finally {
      autonomySave.disabled = false;
    }
  });

  conversationSelect.addEventListener('change', async () => {
    if (!conversationSelect.value) return;
    try {
      await loadConversation(Number(conversationSelect.value));
    } catch (error) {
      showError(error);
    }
  });

  conversationNew.addEventListener('click', async () => {
    conversationNew.disabled = true;
    try {
      const data = await AIApi.post('/api/pro/v1/conversations', {});
      await loadConversations(data.conversation.id);
    } catch (error) {
      showError(error);
    } finally {
      conversationNew.disabled = false;
    }
  });

  conversationDelete.addEventListener('click', async () => {
    if (!currentConversationId || !window.confirm('Supprimer définitivement cette conversation ?')) return;
    conversationDelete.disabled = true;
    try {
      await AIApi.del(`/api/pro/v1/conversations/${encodeURIComponent(currentConversationId)}`);
      currentConversationId = null;
      conversations = conversations.filter((item) => item.id !== Number(conversationSelect.value));
      if (!conversations.length) {
        const data = await AIApi.post('/api/pro/v1/conversations', {});
        conversations = [data.conversation];
      }
      await loadConversations(conversations[0].id);
    } catch (error) {
      showError(error);
    } finally {
      conversationDelete.disabled = false;
    }
  });

  documentForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!documentFile.files.length) return;
    const upload = document.getElementById('pro-document-upload');
    const origUploadHtml = upload ? upload.innerHTML : '';
    if (upload) {
      upload.disabled = true;
      if (window.BatiSwiftLoader && window.BatiSwiftLoader.inline) {
        upload.replaceChildren(window.BatiSwiftLoader.inline('Extraction…'));
      }
    }
    documentStatus.className = 'pro-skill-status';
    documentStatus.textContent = 'Extraction du document en cours...';
    try {
      const formData = new FormData();
      formData.append('title', documentTitle.value);
      if (documentSite && documentSite.value) {
        formData.append('chantier_id', documentSite.value);
      }
      formData.append('fichier', documentFile.files[0]);
      const data = await AIApi.upload('/api/pro/v1/documents', formData);
      documentForm.reset();
      await loadDocuments(data.document.id);
    } catch (error) {
      documentStatus.textContent = error.message || 'Le document n’a pas pu être importé.';
      documentStatus.className = 'pro-agent-error';
    } finally {
      if (upload) {
        upload.disabled = false;
        upload.innerHTML = origUploadHtml;
      }
    }
  });

  documentSelect.addEventListener('change', async () => {
    if (!documentSelect.value) {
      documentText.textContent = '';
      documentText.hidden = true;
      documentStatus.textContent = '';
      documentStatus.className = 'pro-skill-status';
      documentDelete.disabled = true;
      if (documentAskAgent) documentAskAgent.disabled = true;
      return;
    }
    try {
      await loadDocument(Number(documentSelect.value));
    } catch (error) {
      documentStatus.textContent = error.message || 'Le document n’a pas pu être chargé.';
      documentStatus.className = 'pro-agent-error';
    }
  });

  if (documentAskAgent) {
    documentAskAgent.addEventListener('click', () => {
      if (!documentSelect.value) return;
      if (chatDocSelect) chatDocSelect.value = documentSelect.value;
      switchTab('agent');
      if (chatInput && !chatInput.value.trim()) {
        chatInput.value = 'Analyse le document joint et indique les points clés et actions à prévoir.';
      }
      if (chatInput) chatInput.focus();
    });
  }

  documentDelete.addEventListener('click', async () => {
    if (!documentSelect.value || !window.confirm('Supprimer ce document et son texte extrait ?')) return;
    documentDelete.disabled = true;
    try {
      await AIApi.del(`/api/pro/v1/documents/${encodeURIComponent(documentSelect.value)}`);
      await loadDocuments();
    } catch (error) {
      documentStatus.textContent = error.message || 'Le document n’a pas pu être supprimé.';
      documentStatus.className = 'pro-agent-error';
      documentDelete.disabled = false;
    }
  });

  async function synthesizeCurrentResults() {
    if (completedSkillCount < 2) return;
    synthesizeButton.disabled = true;
    const success = await submitChat(
      'Synthétise les résultats des compétences exécutées.',
      {
        mode: 'synthesize_results',
        results: skillSummaries
          .filter((item) => Number.isInteger(item.task_id))
          .slice(-5),
        preserveResults: true,
      }
    );
    if (success) {
      completedSkillCount = 0;
      skillSummaries = [];
      synthesizeButton.hidden = true;
    }
    synthesizeButton.disabled = false;
    return success;
  }

  synthesizeButton.addEventListener('click', async () => {
    await synthesizeCurrentResults();
  });

  searchForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const data = await AIApi.post('/api/pro/v1/marketplace/search', { criteria: readCriteria() });
      renderMarketplace(data, marketplaceResultsEl || resultsEl);
    } catch (error) {
      showError(error, marketplaceResultsEl || resultsEl);
    }
  });

  preferenceForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = document.getElementById('pro-preference-name').value.trim();
    if (!name) return;
    try {
      await AIApi.post('/api/pro/v1/preferences', { name, criteria: readCriteria() });
      document.getElementById('pro-preference-name').value = '';
      await loadPreferences();
    } catch (error) {
      showError(error, marketplaceResultsEl || resultsEl);
    }
  });

  preferenceSelect.addEventListener('change', () => {
    const preference = preferences.find((item) => String(item.id) === preferenceSelect.value);
    if (preference) fillCriteria(preference.criteria);
    preferenceDelete.disabled = !preference;
  });

  preferenceDelete.addEventListener('click', async () => {
    if (!preferenceSelect.value) return;
    try {
      await AIApi.del(`/api/pro/v1/preferences/${encodeURIComponent(preferenceSelect.value)}`);
      await loadPreferences();
    } catch (error) {
      showError(error, marketplaceResultsEl || resultsEl);
    }
  });

  if (lazToggleBtn) {
    lazToggleBtn.addEventListener('click', () => {
      if (!lazForm) return;
      lazForm.hidden = !lazForm.hidden;
      showLazError('');
    });
  }

  if (lazForm) {
    lazForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const code = lazCodeInput.value.trim();
      const company = lazCompanyInput.value.trim();
      if (!code || !company) {
        showLazError('Code temporaire et entreprise Laz requis.');
        return;
      }
      await connectLaz(code, company);
    });
  }

  if (lazDisconnectBtn) {
    lazDisconnectBtn.addEventListener('click', async () => {
      if (!lazState.companyId) return;
      lazDisconnectBtn.disabled = true;
      try {
        await AIApi.post('/api/artisan/laz-sync/revoke', {
          laz_company_id: lazState.companyId,
        });
        lazState.companyId = null;
        lazState.authCode = null;
        lazState.connected = false;
        lazState.syncEnabled = false;
        lazState.expiresAt = null;
        storeLazCompanyId(null);
        showLazError('');
        await loadLazPendingActions();
      } catch (error) {
        showLazError(error.message || 'Révocation Laz impossible. La connexion locale est conservée.');
      } finally {
        lazDisconnectBtn.disabled = false;
        renderLazStatus();
      }
    });
  }

  if (lazSyncEnabled) {
    lazSyncEnabled.addEventListener('change', async () => {
      try {
        await AIApi.post('/api/artisan/laz-sync/enable', {
          enabled: lazSyncEnabled.checked,
          laz_company_id: lazState.companyId,
        });
        lazState.syncEnabled = lazSyncEnabled.checked;
        showLazError('');
      } catch (error) {
        lazSyncEnabled.checked = !lazSyncEnabled.checked;
        showLazError(error.message || 'Impossible de modifier la synchronisation.');
      }
    });
  }

  init();
})();
