/*
 * Smart Coach for the home view. Renders into #coachSlot (created by home.js).
 * Keeps the .dpp-coach-* classes and the dpp:coach-rendered event that
 * pantry-v019.js uses to add its "No tengo esto / Otra comida / Despensa" actions.
 */
(function () {
  'use strict';

  const ENDPOINT = '/api/smart-coach/day';
  let turn = 0;

  const line = (label, value) => value ? `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>` : '';

  function render(slot, data) {
    const c = data.coach || {};
    const next = c.next_meal || {}, messages = c.messages || {}, pantry = c.pantry || {};
    const used = Array.isArray(pantry.used) ? pantry.used : [];
    const avoid = Array.isArray(next.avoid) ? next.avoid.filter(Boolean) : [];
    slot.querySelector('.coach-body').innerHTML = `
      <div class="dpp-coach-visual">
        <div class="dpp-coach-main">
          <div class="dpp-coach-label">COACH · SIGUIENTE COMIDA</div>
          <div class="dpp-coach-decision">${esc(next.primary || 'Registra comida real para afinar la recomendación.')}</div>
          <div class="dpp-coach-why">${esc(next.why || c.headline || '')}</div>
        </div>
        <details class="dpp-coach-grid coach-why">
          <summary>Por qué esta comida</summary>
          <dl>${line('Proteína', messages.protein)}${line('Recuperación', messages.biocharge)}${line('Ayer', messages.yesterday)}${line('De tu despensa', used.join(' · '))}</dl>
        </details>
        ${avoid.length ? `<p class="dpp-coach-avoid">Hoy mejor sin: ${esc(avoid.join(' · ').toLowerCase())}</p>` : ''}
      </div>`;
  }

  async function load(forDate) {
    const slot = document.getElementById('coachSlot');
    if (!slot) return;
    const mine = ++turn; // changing day quickly: only the last request may draw
    const date = typeof forDate === 'string' && forDate ? forDate : day();
    try {
      const res = await fetch(`${ENDPOINT}?date=${encodeURIComponent(date)}`, {credentials: 'same-origin', cache: 'no-store'});
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (mine !== turn || !document.body.contains(slot)) return;
      render(slot, data);
      document.dispatchEvent(new CustomEvent('dpp:coach-rendered', {detail: data}));
    } catch (err) {
      const body = slot.querySelector('.coach-body');
      if (mine === turn && body) body.innerHTML = '<span class="coach-kicker">COACH · SIGUIENTE COMIDA</span><p class="muted dpp-coach-error">Necesita conexión con la Raspberry para proponerte la siguiente comida.</p><button type="button" class="btn secondary sm" data-coach-refresh>Reintentar</button>';
    }
  }

  document.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-coach-refresh]')) { ev.preventDefault(); load(); }
  });

  // Called by static/js/features/home.js right after the home view renders.
  window.DPPCoachV17 = {load};
})();
