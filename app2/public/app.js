'use strict';

(function enhanceUi() {
  const body = document.body;

  // Barra de progreso superior al navegar: feedback inmediato, navegación fluida.
  document.addEventListener('click', (event) => {
    const link = event.target.closest && event.target.closest('a[href]');
    if (!link) return;
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.target === '_blank' || link.hasAttribute('download')) return;
    const href = link.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
    body.classList.add('is-navigating');
  });

  // Copiar claims al portapapeles con feedback tipo toast.
  const toast = document.querySelector('.toast');
  let toastTimer = null;

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 1800);
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.className = 'clipboard-helper';
    document.body.appendChild(helper);
    helper.select();
    const ok = document.execCommand('copy');
    helper.remove();
    if (!ok) throw new Error('copy-failed');
  }

  document.addEventListener('click', async (event) => {
    const button = event.target.closest && event.target.closest('[data-copy]');
    if (!button) return;
    try {
      await copyText(button.dataset.copy || '');
      const original = button.textContent;
      button.textContent = 'Copiado ✓';
      setTimeout(() => {
        button.textContent = original;
      }, 1500);
      showToast('Valor copiado al portapapeles');
    } catch {
      showToast('No se pudo copiar automáticamente');
    }
  });

  // Cuenta regresiva viva del access token (exp - ahora).
  const countdown = document.querySelector('[data-testid="token-countdown"]');
  if (countdown) {
    const exp = Number(countdown.dataset.exp || 0);
    const iat = Number(countdown.dataset.iat || 0);
    const total = Math.max(1, exp - iat);
    const progress = document.querySelector('.ttl-progress');

    const renderCountdown = () => {
      const remaining = Math.max(0, exp - Math.floor(Date.now() / 1000));
      const minutes = String(Math.floor(remaining / 60)).padStart(2, '0');
      const seconds = String(remaining % 60).padStart(2, '0');
      countdown.textContent = `${minutes}:${seconds}`;
      countdown.classList.toggle('is-expired', remaining === 0);
      if (progress) {
        progress.max = total;
        progress.value = remaining;
      }
      return remaining;
    };

    renderCountdown();
    const timer = setInterval(() => {
      if (renderCountdown() === 0) clearInterval(timer);
    }, 1000);
  }

  // Filtro interactivo de tickets por estado.
  const filterButtons = Array.from(document.querySelectorAll('.filter-btn'));
  const tickets = Array.from(document.querySelectorAll('.ticket'));
  const ticketCount = document.querySelector('[data-testid="ticket-count"]');
  if (filterButtons.length && tickets.length) {
    const applyFilter = (filter) => {
      let visible = 0;
      tickets.forEach((ticket) => {
        const match = filter === 'all' || ticket.dataset.status === filter;
        ticket.hidden = !match;
        if (match) visible += 1;
      });
      filterButtons.forEach((button) => {
        const active = button.dataset.filter === filter;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      if (ticketCount) {
        ticketCount.textContent = visible === 1 ? '1 ticket' : `${visible} tickets`;
      }
    };
    filterButtons.forEach((button) => {
      button.addEventListener('click', () => applyFilter(button.dataset.filter || 'all'));
    });
  }

  // Modo indisponibilidad: sondear /readyz y continuar el flujo cuando vuelva el IdP.
  if (body.dataset.autoRetry === 'true') {
    const retryUrl = body.dataset.retryUrl || '';
    let stopped = false;

    const probe = async () => {
      if (stopped) return;
      try {
        const response = await fetch('/readyz', { headers: { accept: 'application/json' }, cache: 'no-store' });
        if (response.ok) {
          stopped = true;
          if (retryUrl) {
            window.location.assign(retryUrl);
          } else {
            window.location.reload();
          }
          return;
        }
      } catch {
        // El propio servidor local puede estar reiniciándose; reintentamos.
      }
      setTimeout(probe, 2000);
    };
    setTimeout(probe, 1500);
  }
})();
