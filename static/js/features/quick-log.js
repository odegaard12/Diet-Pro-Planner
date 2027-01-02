/*
 * Diet Pro Planner · "¿Qué has comido?" on Hoy (classic script, loaded after register.js).
 * One line, typed or dictated, is a meal saved with one tap, without leaving the page. "82,4 kg" is a weight.
 */
(function () {
  'use strict';
  let text = ''; // survives the page being drawn again while it is written

  const weightIn = (t) => {
    const m = String(t).trim().match(/^((?:me\s+)?(?:he\s+pesado|peso|pes[eé]))?\s*:?\s*(\d{2,3}(?:[.,]\d{1,2})?)\s*(kg|kilos)?$/i), kg = m ? Number(m[2].replace(',', '.')) : 0;
    return kg >= 30 && kg <= 300 && (m[1] || m[3] || /[.,]/.test(m[2])) ? kg : 0;
  };
  function reading() {
    const {text: said, type} = spokenMeal(text), list = said.trim().length < 3 || weightIn(text) ? [] : typedList(text) || readPart(said.trim());
    return {type: type || mealTypeNow(), kg: weightIn(text), found: list.filter((x) => x.food), lost: list.filter((x) => !x.food)};
  }
  function answer() {
    const {type, kg, found, lost} = reading();
    if (kg) return `<button class="btn primary" type="submit">Guardar peso: ${kgText(kg)}\u00a0kg</button>`;
    const missing = lost.length ? `<p class="muted">${lost.map((x) => `«${esc(x.part)}»`).join(', ')} no está en tu catálogo.</p>` : '';
    if (!found.length) return missing && `${missing}<button class="btn" type="button" onclick="DPPQuick.adjust()">Apuntar solo sus calorías</button>`;
    const kcal = found.reduce((a, x) => a + calcFood(x.food, x.grams).kcal, 0);
    return `<button class="btn primary" type="submit">Guardar ${esc(type.toLowerCase())}${lost.length ? ' sin eso' : ''} · ${fmt(Math.round(kcal))}\u00a0kcal</button>${missing}
      ${found.map((x) => `<div class="typed">${foodRow(x.food, x.grams)}</div>`).join('')}
      <button class="btn" type="button" onclick="DPPQuick.adjust()">${lost.length ? 'Poner las calorías que faltan' : 'Cambiar algo'}</button>`;
  }
  function html() {
    const had = document.activeElement?.id === 'qkText' && document.activeElement.selectionStart;
    if (had !== false) queueMicrotask(() => { const i = $('#qkText'); i?.focus({preventScroll: true}); i?.setSelectionRange(had, had); });
    return `<form class="quick" onsubmit="DPPQuick.save(event)"><label for="qkText">¿Qué has comido?</label>
      <input id="qkText" value="${esc(text)}" maxlength="400" placeholder="2 huevos, un café y 60 de avena" autocomplete="off" enterkeyhint="done" oninput="DPPQuick.read(this.value)">
      <div id="qkAnswer" aria-live="polite">${answer()}</div></form>`;
  }
  function save(ev) {
    ev.preventDefault();
    const {type, kg, found, lost} = reading();
    if (!kg && !found.length) { $('#qkText').focus(); return; }
    $('#qkText').blur(); // the keyboard of the phone would hide the result
    busy(ev.submitter, async () => {
      if (kg) {
        text = ''; await storeWeight({date: today(), time: nowHM(), kg, official: nowHM() < '12:00', context: '', waist: ''});
        return;
      }
      await apiQueued('/api/meals', {date: today(), time: nowHM(), name: type, notes: '', items: found.map((x) => ({food_id: x.food.id, food_name: x.food.name, grams: x.grams}))});
      text = ''; toast(lost.length ? `Guardado sin ${lost.map((x) => x.part).join(', ')}` : `${type}: guardado`); await load();
    });
  }
  /* To "Registrar" with everything already in the meal; what the catalogue lacks can go by its calories. */
  function adjust() {
    const {type, found, lost} = reading();
    if (!mealItems.length && !mealDraft.mName && type !== mealTypeNow()) mealDraft.mName = type;
    found.forEach((x) => putFood(x.food, x.grams));
    text = ''; go('register'); if (lost.length) openGuess(lost[0].part);
  }
  window.DPPQuick = {html, save, adjust, weightIn, read(value) { text = value; $('#qkAnswer').innerHTML = answer(); }};
})();
