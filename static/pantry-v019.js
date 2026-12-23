/* Diet Pro Planner · Coach actions on what is at home (the pantry page is js/features/pantry.js) */
(function () {
  'use strict';

  let lastAlternativeUsed = [];

  const esc = (value) => String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#039;');

  function currentDay() {
    const input = document.querySelector('#dashDate') || document.querySelector("input[type='date']");
    return input?.value || (typeof day === 'function' ? day() : new Date().toISOString().slice(0, 10));
  }

  function applyAlternative(result) {
    const alternative = result.alternative || {};
    if (!alternative.primary) return;
    lastAlternativeUsed = alternative.pantry_used || [];
    const decision = document.querySelector('.dpp-coach-decision');
    const why = document.querySelector('.dpp-coach-why');
    const heroText = document.querySelector('.fi13-hero p');
    if (decision) decision.textContent = alternative.primary;
    if (why) why.textContent = alternative.why || '';
    if (heroText) heroText.textContent = alternative.primary;
    const actions = document.querySelector('.dpp-coach-actions-v019');
    if (actions) actions.dataset.used = JSON.stringify(lastAlternativeUsed);
    closeUnavailablePicker();
  }

  async function fetchCoachUsed() {
    if (lastAlternativeUsed.length) return lastAlternativeUsed;
    const result = await api(`/api/smart-coach/day?date=${encodeURIComponent(currentDay())}`);
    return result.coach?.pantry?.used || [];
  }

  function closeUnavailablePicker() {
    document.querySelector('#coachUnavailablePicker')?.remove();
  }
  window.coachCloseUnavailable = closeUnavailablePicker;

  window.coachUnavailablePicker = async function () {
    try {
      closeUnavailablePicker();
      const used = await fetchCoachUsed();
      if (!used.length) {
        go('pantry');
        return toast('Actualiza la despensa para generar opciones concretas');
      }
      const root = document.querySelector('.dpp-coach-main');
      if (!root) return;
      root.insertAdjacentHTML('beforeend', `
        <div id="coachUnavailablePicker" class="coach-unavailable-picker">
          <div><b>¿Qué alimento no tienes?</b><button onclick="coachCloseUnavailable()">×</button></div>
          <p>Se marcará como “No hay” en la despensa y el Coach buscará otra combinación.</p>
          <div class="coach-unavailable-options">${used.map((name) => `<label><input type="checkbox" value="${esc(name)}"><span>${esc(name)}</span></label>`).join('')}</div>
          <button class="btn" onclick="coachConfirmUnavailable()">Marcar y buscar alternativa</button>
        </div>`);
    } catch (error) {
      toast(`Coach: ${error.message}`);
    }
  };

  window.coachConfirmUnavailable = async function () {
    const names = [...document.querySelectorAll('#coachUnavailablePicker input:checked')].map((input) => input.value);
    if (!names.length) return toast('Selecciona al menos un alimento');
    try {
      const result = await api('/api/smart-coach/unavailable', {
        method: 'POST', body: JSON.stringify({date: currentDay(), names, offset: 0})
      });
      lastAlternativeUsed = [];
      applyAlternative(result);
      toast(result.message || 'Despensa actualizada');
    } catch (error) {
      toast(`Coach: ${error.message}`);
    }
  };

  function injectCoachActions() {
    const visual = document.querySelector('.dpp-coach-visual');
    if (!visual || visual.querySelector('.dpp-coach-actions-v019')) return;
    const actions = document.createElement('div');
    actions.className = 'dpp-coach-actions-v019';
    actions.innerHTML = `
      <button class="btn small secondary" onclick="coachUnavailablePicker()">No tengo esto</button>
      <button class="btn small secondary" onclick="coachAnotherMeal()">Otra comida</button>
      <button class="btn small secondary" onclick="go('pantry')">Mi despensa</button>`;
    visual.appendChild(actions);
  }

  // Smart Coach announces each render; no DOM polling needed.
  document.addEventListener('dpp:coach-rendered', injectCoachActions);
})();
