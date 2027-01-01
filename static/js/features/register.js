/*
 * Diet Pro Planner · Apuntar (classic script, loaded after app.js and before register-scan.js).
 * A meal fills with taps: your usual meals for this time of day, the foods you use most, or "pollo 150" and Enter.
 * The same screen corrects a meal already logged.
 */
const MEAL_TYPES = ['Desayuno', 'Pre-comida', 'Comida', 'Merienda', 'Cena', 'Post-entreno'];
/* The meal being written survives a reload of the data or a visit to another tab: only saving or "Vaciar" empties it. */
let mealDraft = {};
let mealEdit = null; // the logged meal being corrected: {id, was, from, kept: the draft that waits meanwhile}
let mealHeadOpen = false;

function mealTypeNow(h = new Date().getHours()) { return h < 5 ? 'Cena' : h < 12 ? 'Desayuno' : h < 16 ? 'Comida' : h < 20 ? 'Merienda' : 'Cena'; }
function keepDraft(el) { mealDraft[el.id] = el.value; mealHead(); mealTotals(); if (el.id === 'mName') renderSuggestions(); }
function mealHead() {
  const box = $('#mWhen'); if (!box) return;
  const d = $('#mDate').value || day(); // what is saved is what the fields hold: say exactly that
  box.innerHTML = `<b>${esc($('#mName').value)}</b> ${d === today() ? 'hoy' : esc(shortDate(d))} a las ${esc($('#mTime').value)}`;
  $('#mAyer').hidden = !!mealEdit || d !== today() || new Date().getHours() >= 5;
}
/* Dinner written after midnight belongs to the day that has just ended. */
function mealYesterday() {
  $('#mDate').value = mealDraft.mDate = window.DPPWeek.addDays(today(), -1); $('#mTime').value = mealDraft.mTime = '23:59';
  mealHead(); mealTotals();
}
/* Nothing written yet: the screen can be drawn again with the day and the hour of now. */
const mealBlank = () => !mealItems.length && !mealEdit && !Object.keys(mealDraft).length && !$('#foodSearch')?.value;

function renderRegister() {
  const type = mealDraft.mName || mealTypeNow();
  const types = MEAL_TYPES.includes(type) ? MEAL_TYPES : [type, ...MEAL_TYPES]; // a meal logged from a recipe keeps the recipe's name
  $('#view').innerHTML = `<div class="register-grid">
    <section class="card register-main">
      ${mealEdit ? '<p class="meal-editing">Estás corrigiendo una comida ya apuntada.</p>' : ''}
      <details class="meal-head"${mealHeadOpen ? ' open' : ''} ontoggle="mealHeadOpen=this.open"><summary><span id="mWhen"></span><i>Cambiar</i></summary>
        <div class="row">
          <div class="field"><label>Tipo</label><select id="mName" onchange="keepDraft(this)">${types.map((x) => `<option${x === type ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
          <div class="field"><label>Fecha</label><input id="mDate" type="date" value="${esc(mealDraft.mDate || day())}" oninput="keepDraft(this)"></div>
          <div class="field"><label>Hora</label><input id="mTime" type="time" value="${esc(mealDraft.mTime || nowHM())}" oninput="keepDraft(this)"></div>
          <div class="field"><label>Notas</label><input id="mNotes" value="${esc(mealDraft.mNotes || '')}" oninput="keepDraft(this)" placeholder="opcional"></div>
        </div></details>
      <button id="mAyer" class="text-btn" type="button" onclick="mealYesterday()" hidden>Es la cena de ayer</button>
      <div id="mealBuilder" class="meal-items"></div>
    </section>
    <section class="card add-food-panel" aria-label="Añadir alimento">
      <div class="field"><label>Añadir alimento</label><input id="foodSearch" placeholder="2 huevos, 60 avena, plátano" autocomplete="off" enterkeyhint="done" oninput="renderSuggestions()" onkeydown="if(event.key==='Enter'){event.preventDefault();$('#suggestions button')?.click()}"></div>
      <div id="suggestions" class="suggestions"></div>
      <button class="btn secondary" type="button" onclick="go('templates')">Elegir una receta</button>
      <button class="btn secondary" type="button" onclick="openGuess()">Solo sé las calorías</button>
    </section>
    <div id="mealSave" class="meal-save"></div>
  </div>`;
  mealHead(); renderMealBuilder(); renderSuggestions();
}

/* What you usually have at this time of day: the most repeated first, with the grams of the last time. */
function usualMeals() {
  const now = mealDraft.mName || mealTypeNow(), found = new Map();
  state.meals.forEach((m) => {
    if (!m.items?.length || (MEAL_TYPES.includes(m.name) ? m.name : mealTypeNow(Number(String(m.time).slice(0, 2)))) !== now) return;
    const key = m.items.map((i) => i.food_name).sort().join('|'), had = found.get(key);
    if (!had) found.set(key, {m, n: 1}); else { had.n += 1; if (m.date + m.time > had.m.date + had.m.time) had.m = m; }
  });
  const all = [...found.values()].sort((a, b) => b.n - a.n || b.m.date.localeCompare(a.m.date)), often = all.filter((x) => x.n > 1);
  return (often.length ? often : all).slice(0, 3); // what was eaten once is not a habit: only when there is nothing else
}
function usualRow({m, n}) {
  const own = !MEAL_TYPES.includes(m.name), list = window.DPPDashboardMealCard.itemSummary(m.items);
  return `<button type="button" onclick="repeatIntoMeal(${Number(m.id)})"><span><b>${own ? esc(m.name) : list}</b><small>${own ? list + ' · ' : ''}${n > 1 ? `${n} veces` : esc(window.friendlyDate(m.date).toLowerCase())}</small></span><span class="n">${fmt(Math.round(m.totals?.kcal || 0))}<small>kcal</small></span></button>`;
}

/* "pollo 150" and "150 pollo" = 150 g of pollo; "2 huevos" = two portions. A food with that number in its name still comes first. */
function typedFood(text = $('#foodSearch')?.value) {
  const raw = normText(text).trim(), words = (t) => t.split(/\s+/).filter(Boolean);
  const after = raw.match(/^(.*\S)\s+(\d{1,4})\s*(?:g|gr|gramos)?$/);
  if (after && Number(after[2])) return {terms: words(after[1]), grams: Number(after[2]), units: 0, number: after[2]};
  const before = raw.match(/^(\d{1,4}|un|una|medio|media)(\s*(?:g|gr|gramos))?\s+(?:de\s+)?(\S.*)$/);
  if (!before || before[1] === '0') return {terms: words(raw), grams: 0, units: 0, number: ''};
  const n = {un: 1, una: 1, medio: 0.5, media: 0.5}[before[1]] || Number(before[1]), isGrams = Boolean(before[2]) || n > 12;
  return {terms: words(before[3]), grams: isGrams ? n : 0, units: isGrams ? 0 : n, number: String(n)};
}
/* "huevos" also finds "Huevo entero". */
const hasWord = (hay, word) => hay.includes(word) || (word.length > 3 && /s$/.test(word) && (hay.includes(word.slice(0, -1)) || (/es$/.test(word) && hay.includes(word.slice(0, -2)))));
function rankFoods({terms, number}) {
  const uses = foodUses();
  return state.foods.map((f) => {
    const hay = normText(`${f.name} ${f.brand || ''}`);
    if (terms.length && !terms.every((t) => hasWord(hay, t))) return null;
    const starts = terms.length && normText(f.name).startsWith(terms[0].replace(/s$/, '')) ? 2 : 0;
    return {f, score: starts + (number && hay.includes(number) ? 9 : 0) + (terms.length ? (uses.has(f.name) ? 4 : 0) + (/^generico/.test(normText(f.brand)) ? 3 : 0) + (Number(f.purchased) ? 1 : 0) : 0)}; // what you already eat, then the plain food, then brands
  }).filter(Boolean).sort((a, b) => b.score - a.score || (uses.get(b.f.name) || 0) - (uses.get(a.f.name) || 0) || a.f.name.localeCompare(b.f.name, 'es')).map(({f}) => f);
}
const portionOf = (f, {grams, units}) => grams || Math.round((Number(f.typical_g) || 100) * (units || 1));
/* "2 huevos, 60 avena y un plátano": each part with its best match. null when it is one food, "arroz con pollo y verduras" included. */
function typedList(text = $('#foodSearch')?.value) {
  const parts = String(text || '').split(/,(?!\d)|;|\s\+\s|\sy\s/i).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2 || rankFoods(typedFood(text)).length) return null;
  return parts.slice(0, 15).map((part) => { const read = typedFood(part), food = rankFoods(read)[0]; return {part, food, grams: food && portionOf(food, read)}; });
}
function addTypedList() {
  const list = (typedList() || []).filter((x) => x.food), lost = (typedList() || []).filter((x) => !x.food);
  if (!list.length) return;
  growMeal(() => list.forEach((x) => putFood(x.food, x.grams)));
  toast(lost.length ? `Falta ${lost.map((x) => x.part).join(', ')}: no está en tu catálogo` : `Añadidos ${list.length} alimentos`);
}
function renderSuggestions() {
  const box = $('#suggestions'); if (!box || !state) return;
  const row = (f, g) => `<span><b>${esc(f.name)}</b><small>${fmt(g)}\u00a0g · ${fmt(f.protein * g / 100)}\u00a0g prot.${f.brand && f.brand !== 'Genérico (aprox.)' ? ' · ' + esc(f.brand) : ''}${Number(f.purchased) ? ' · en casa' : ''}</small></span><span class="n">${fmt(Math.round(f.kcal * g / 100))}<small>kcal</small></span>`;
  const list = typedList(), found = list?.filter((x) => x.food).length;
  if (found) {
    box.innerHTML = list.map((x) => `<div class="typed">${x.food ? row(x.food, x.grams) : `<span><b>${esc(x.part)}</b><small>No está en tu catálogo</small></span>`}</div>`).join('') + `<button type="button" class="btn typed-add" onclick="addTypedList()">Añadir ${found === 1 ? 'uno' : `los ${found}`}</button>`;
    return;
  }
  const read = typedFood(), {terms} = read, foods = rankFoods(read).slice(0, terms.length ? 12 : 6);
  const usual = terms.length || mealItems.length ? [] : usualMeals();
  box.innerHTML = (usual.length ? `<h3>${usual[0].n > 1 ? 'Lo de siempre' : 'Lo último a esta hora'}</h3>${usual.map(usualRow).join('')}` : '') + (terms.length ? '' : '<h3>Los que más usas</h3>')
    + (foods.length ? foods.map((f) => { const g = portionOf(f, read); return `<button type="button" onclick="addFood(${Number(f.id)}, ${g})">${row(f, g)}</button>`; }).join('')
      : '<div class="empty">No está en tu catálogo. <a href="#" onclick="go(\'foods\');openFoodForm();return false">Crear el alimento</a> o <a href="#" onclick="openGuess($(\'#foodSearch\').value);return false">apuntar solo sus calorías</a></div>');
}

/* What is added goes above the list: keep the list where the finger is. */
function growMeal(change) {
  $('#toast')?.classList.remove('show', 'has-action'); // "Deshacer" of an emptied meal would drop what is added now
  const panel = $('.add-food-panel'), y = panel?.getBoundingClientRect().top;
  change();
  if ($('#foodSearch')) $('#foodSearch').value = '';
  renderMealBuilder(); renderSuggestions();
  if (panel) window.scrollBy({top: panel.getBoundingClientRect().top - y, behavior: 'instant'});
}
function putFood(f, g) {
  const had = mealItems.findIndex((i) => Number(i.food_id) === Number(f.id));
  if (had < 0) mealItems.push(calcFood(f, g)); else mealItems[had] = calcFood(f, mealItems[had].grams + g); // twice the same food is one line with both portions
}
function addFood(id, grams) {
  const f = foodById(id); if (!f) { toast('Ese alimento no está disponible; recarga la página'); return; }
  growMeal(() => putFood(f, Number(grams) || Number(f.typical_g) || 100));
  if (matchMedia('(pointer: fine)').matches) $('#foodSearch')?.focus(); // on a phone it would open the keyboard
}
/* Eating out: nobody knows the grams. The name and the calories are enough, with a few figures to go by. */
const GUESSES = [['Menú del día', 900, 40], ['Hamburguesa con patatas', 1000, 40], ['Pizza entera', 1000, 40], ['Kebab', 750, 35], ['Tapas', 700, 30], ['Postre', 350, 5]];
function openGuess(name = '') {
  dppSheet('Solo las calorías', `<p class="muted">Para cuando comes fuera y no sabes los gramos.</p>
    <div class="chips">${GUESSES.map(([n], i) => `<button type="button" class="chip" onclick="fillGuess(${i})">${esc(n)}</button>`).join('')}</div>
    <div class="field"><label>Qué comiste</label><input id="gsName" maxlength="70" value="${esc(name)}" placeholder="Ej. Cena en casa de Ana"></div>
    <div class="row"><div class="field span-6"><label>Calorías (kcal)</label><input id="gsKcal" type="number" inputmode="numeric" min="1" max="5000"></div>
    <div class="field span-6"><label>Proteína (g)</label><input id="gsProt" type="number" inputmode="numeric" min="0" max="300" placeholder="si la sabes"></div></div>
    <p class="muted">Las de los botones son cifras aproximadas: cámbialas si sabes más.</p>
    <button class="btn block" type="button" onclick="addGuess()">Añadir a la comida</button>`);
}
function fillGuess(i) { const [n, kcal, prot] = GUESSES[i]; $('#gsName').value = n; $('#gsKcal').value = kcal; $('#gsProt').value = prot; }
function guessItem(name, kcal, protein) {
  return {food_id: null, food_name: `${String(name || '').trim() || 'Comida'} (a ojo)`, grams: 100, kcal, protein: Math.min(Math.max(0, protein || 0), kcal / 4), carbs: 0, fat: 0, sugar: 0, salt: 0};
}
function addGuess() {
  const kcal = Number($('#gsKcal').value);
  if (!(kcal >= 1 && kcal <= 5000)) { toast('Pon las calorías, entre 1 y 5000'); $('#gsKcal').focus(); return; }
  const item = guessItem($('#gsName').value, kcal, Number($('#gsProt').value));
  dppCloseSheet(); growMeal(() => mealItems.push(item));
}
const asItem = (i) => ({food_id: i.food_id, food_name: i.food_name, grams: Number(i.grams), kcal: i.kcal, protein: i.protein, carbs: i.carbs, fat: i.fat, sugar: i.sugar, salt: i.salt});
function repeatIntoMeal(id) {
  const m = state.meals.find((x) => Number(x.id) === Number(id)); if (!m) return;
  mealItems = m.items.map((i) => { const f = foodByName(i.food_name); return f ? calcFood(f, i.grams) : isGuess(i) ? asItem(i) : null; }).filter(Boolean);
  if (!MEAL_TYPES.includes(m.name)) mealDraft.mName = m.name;
  renderRegister(); window.scrollTo({top: 0});
  toast(mealItems.length < m.items.length ? 'Algún alimento ya no está en tu catálogo: revísalo' : 'Cambia lo que haga falta y guarda');
}
/* From a recipe: with the grams on its card, added to what is already in the meal. */
function loadTemplateToMeal(id) {
  const t = state.templates.find((x) => String(x.id) === String(id)); if (!t) { toast('Receta no encontrada'); return; }
  const found = cardItems(id).map((i) => { const f = foodByName(i.food_name); return f ? calcFood(f, i.grams) : null; }).filter(Boolean);
  if (!mealItems.length && !mealDraft.mName) mealDraft.mName = t.name;
  mealItems = mealItems.concat(found); mealDraft.mNotes = mealDraft.mNotes || t.notes || '';
  go('register'); toast('Cambia lo que haga falta y guarda');
}

/* What the day adds up to with this meal; one being corrected counts once. */
function mealDayText(t) {
  const d = mealDraft.mDate || day(), sum = window.dppDay(d), old = mealEdit && state.meals.find((m) => Number(m.id) === mealEdit.id && m.date === d)?.totals;
  const n = (v) => fmt(Math.round(v)), of = (v) => (v ? ` de ${n(v)}` : ''), oilMax = Number(window.DPP_PROFILE?.profile?.oil_max_g || 10);
  return `Con esto, ${d === today() ? 'hoy llevas' : `el ${shortDate(d)} suma`} ${n(sum.kcal - (old?.kcal || 0) + t.kcal)}${of(sum.target)}\u00a0kcal y ${n(sum.protein - (old?.protein || 0) + t.protein)}${of(sum.proteinTarget)}\u00a0g de proteína.${t.oil > oilMax ? ` Lleva ${n(t.oil)}\u00a0g de aceite.` : ''}`;
}
const itemFigures = (it) => `${fmt(Math.round(it.kcal))}\u00a0kcal · ${fmt(Math.round(it.protein))}\u00a0g prot.`;
/* Only the figures: redrawing the buttons while the grams lose the focus would swallow the tap on "Guardar". */
function mealTotals() {
  const p = $('#mealSave p'); if (!p) return;
  const t = calcList(mealItems);
  p.innerHTML = `<b>${fmt(Math.round(t.kcal))}\u00a0kcal</b><small>${fmt(Math.round(t.protein))}\u00a0g de proteína</small>`;
  $('#mealBuilder .meal-advice').textContent = mealDayText(t);
}
function renderMealBuilder() {
  const box = $('#mealBuilder'), save = $('#mealSave'); if (!box) return;
  const n = mealItems.length;
  box.innerHTML = n ? `${mealItems.map((it, idx) => `<div class="item-row"><div><b>${esc(it.food_name)}</b><small>${itemFigures(it)}</small></div>${isGuess(it) ? `<label class="grams"><input type="number" inputmode="numeric" min="1" max="5000" value="${Math.round(it.kcal)}" aria-label="Calorías de ${esc(it.food_name)}" onfocus="this.select()" oninput="changeGuess(${idx},this)" onchange="this.value=Math.round(mealItems[${idx}].kcal)"> kcal</label>` : `<label class="grams"><input type="number" inputmode="decimal" min="0" value="${Number(it.grams)}" aria-label="Gramos de ${esc(it.food_name)}" onfocus="this.select()" oninput="changeMealGram(${idx},this)" onchange="this.value=mealItems[${idx}].grams"> g</label>`}<button class="icon-btn" type="button" aria-label="Quitar ${esc(it.food_name)}" onclick="removeMealItem(${idx})">×</button></div>`).join('')}<p class="meal-advice"></p>`
    : '<p class="muted">Toca un alimento de la lista para añadirlo.</p>';
  save.innerHTML = n ? `<p></p><button class="btn" type="button" onclick="saveMeal(this)">${mealEdit ? 'Guardar cambios' : 'Guardar comida'}</button>
    <span>${mealEdit ? '<button class="text-btn" type="button" onclick="leaveMealEdit()">No cambiar nada</button>' : '<button class="text-btn" type="button" onclick="clearMeal()">Vaciar</button>'}<button class="text-btn" type="button" onclick="saveMealAsTemplate()">Guardar como receta</button></span>`
    : mealEdit ? '<span><button class="text-btn" type="button" onclick="leaveMealEdit()">No cambiar nada</button></span>' : '';
  mealTotals();
}
function changeMealGram(idx, input) {
  const it = mealItems[idx], f = foodById(it.food_id), g = Math.max(0, Number(input.value) || 0), k = it.grams > 0 ? g / it.grams : 1;
  if (f) mealItems[idx] = calcFood(f, g);
  else if (g) ['grams', 'kcal', 'protein', 'carbs', 'fat', 'sugar', 'salt'].forEach((x) => { it[x] = Number(it[x]) * k; }); // no longer in the catalogue
  input.closest('.item-row').querySelector('small').textContent = itemFigures(mealItems[idx]); mealTotals();
}
function changeGuess(idx, input) {
  const kcal = Number(input.value); if (!(kcal >= 1 && kcal <= 5000)) return;
  Object.assign(mealItems[idx], {kcal, protein: Math.min(mealItems[idx].protein, kcal / 4)});
  input.closest('.item-row').querySelector('small').textContent = itemFigures(mealItems[idx]); mealTotals();
}
function removeMealItem(idx) { mealItems.splice(idx, 1); renderMealBuilder(); renderSuggestions(); }
function clearMeal() {
  const was = {items: mealItems, draft: mealDraft};
  mealItems = []; mealDraft = {}; renderRegister();
  toast('Comida vacía', false, ['Deshacer', () => { mealItems = was.items; mealDraft = was.draft; if (page === 'register') renderRegister(); }]);
}

/* ---------- correct a meal already logged ---------- */
function editMeal(id) {
  const m = state.meals.find((x) => Number(x.id) === Number(id)); if (!m) return;
  const kept = mealEdit ? mealEdit.kept : {items: mealItems, draft: mealDraft};
  mealItems = (m.items || []).map(asItem);
  mealDraft = {mDate: m.date, mTime: m.time, mName: m.name, mNotes: m.notes || ''};
  mealEdit = {id: Number(id), was: JSON.stringify(mealItems), from: page === 'register' ? 'home' : page, kept};
  mealHeadOpen = false; go('register');
}
function leaveMealEdit() { const {from, kept} = mealEdit; mealEdit = null; mealItems = kept.items; mealDraft = kept.draft; go(from); }

async function saveMeal(btn) {
  if (!mealItems.length) { toast('Añade alimentos'); return; }
  const body = {date: $('#mDate').value, time: $('#mTime').value, name: $('#mName').value, notes: $('#mNotes').value};
  const items = mealItems.map((i) => ({food_id: i.food_id, food_name: i.food_name, grams: i.grams, ...(isGuess(i) ? {estimate: true, kcal: i.kcal, protein: i.protein} : {})}));
  await busy(btn, async () => {
    if (mealEdit) {
      // Only the hour or the name changed: the figures stay as they were logged.
      await api(`/api/meals/${mealEdit.id}`, {method: 'PUT', body: JSON.stringify(JSON.stringify(mealItems) === mealEdit.was ? body : {...body, items})});
      toast('Comida corregida'); const to = mealEdit.from; leaveMealEdit(); if (to === 'home') setSelectedDate(body.date); await load();
      return;
    }
    await apiQueued('/api/meals', {...body, items});
    toast('Comida guardada'); setSelectedDate(body.date); mealItems = []; mealDraft = {}; mealHeadOpen = false; await load(); if (page === 'register') go('home');
  });
}
function saveMealAsTemplate() {
  if (mealItems.some(isGuess)) { toast('Una receta necesita alimentos con sus gramos: quita lo apuntado a ojo'); return; }
  dppSheet('Guardar como receta', `<div class="field"><label>Nombre</label><input id="tplName" maxlength="80" placeholder="Ej. Desayuno de diario" value="${esc(MEAL_TYPES.includes(mealDraft.mName || mealTypeNow()) ? '' : mealDraft.mName)}"></div><button class="btn block" type="button" onclick="storeMealTemplate(this)">Guardar receta</button>`);
}
const storeMealTemplate = (btn) => busy(btn, async () => {
  const name = $('#tplName').value.trim(); if (!name) { toast('Escribe un nombre'); return; }
  await api('/api/templates', {method: 'POST', body: JSON.stringify({name, notes: mealDraft.mNotes || '', kind: 'meal', payload: {items: mealItems.map((i) => ({food: i.food_name, grams: i.grams}))}})});
  dppCloseSheet(); toast('Receta guardada'); await load();
});
