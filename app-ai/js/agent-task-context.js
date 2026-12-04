(() => {
  function mountBanner() {
    let task;
    try {
      task = sessionStorage.getItem('batiswift_agent_task');
    } catch (error) {
      console.warn('Le contexte de la demande de l’assistant est indisponible.', error);
      return;
    }
    const content = document.getElementById('module-content');
    if (!task || !content || content.querySelector('[data-agent-task-banner]')) return;

    const banner = document.createElement('section');
    banner.setAttribute('data-agent-task-banner', '1');
    banner.setAttribute('role', 'status');
    banner.style.cssText = 'margin-bottom:1rem;padding:1rem;border:1px solid var(--bs-grey-light);border-radius:12px;background:var(--bs-primary-bg)';
    const title = document.createElement('strong');
    title.textContent = 'Demande transmise par l’assistant';
    const text = document.createElement('p');
    text.style.margin = '.5rem 0';
    text.textContent = task;
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'btn btn-secondary btn-sm';
    clear.textContent = 'Effacer le contexte';
    clear.addEventListener('click', () => {
      try {
        sessionStorage.removeItem('batiswift_agent_task');
      } catch (error) {
        console.warn('Le contexte de la demande ne peut pas être effacé.', error);
      }
      banner.remove();
    });
    banner.append(title, text, clear);
    content.prepend(banner);
  }

  mountBanner();
  document.addEventListener('ai:module-rendered', mountBanner);
})();
