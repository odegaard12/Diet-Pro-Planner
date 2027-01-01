/* Historial (v0.5.0): one timeline grouped by day, with friendly dates and daily totals. */
(function () {
  'use strict';

  const DAYS_PER_PAGE = 7;
  let shown = DAYS_PER_PAGE, query = '', kind = '', month = '';

  /** "Hoy", "Ayer" or "lun 19 oct" (with the year when it is not the current one). */
  window.friendlyDate = function (iso) {
    if (!iso) return '';
    const d = new Date(iso + 'T12:00:00');
    const t = new Date(today() + 'T12:00:00');
    const diff = Math.round((t - d) / 86400000);
    if (diff === 0) return 'Hoy';
    if (diff === 1) return 'Ayer';
    const opts = {weekday: 'short', day: 'numeric', month: 'short'};
    if (d.getFullYear() !== t.getFullYear()) opts.year = 'numeric';
    return d.toLocaleDateString('es-ES', opts).replace(/[.,]/g, '');
  };

  function mealRow(m) {
    const items = (m.items || []).map(foodAmount).join('\u00a0· ');
    return `<div class="hist-row"><time>${esc(m.time || '')}</time><div class="hist-main"><button class="open-meal" type="button" title="Corregir esta comida" onclick="editMeal(${Number(m.id)})"><b>${esc(m.name || 'Comida')}</b></button><span class="hist-kcal">${fmt(Math.round(m.totals?.kcal || 0))}\u00a0kcal · ${fmt(m.totals?.protein || 0)}\u00a0g prot</span>
      ${items ? `<p class="hist-items">${items}</p>` : ''}${m.notes ? `<p class="muted">${esc(m.notes)}</p>` : ''}</div>
      <div class="hist-actions"><button class="text-btn" type="button" aria-label="Repetir hoy" title="Repetir hoy" onclick="repeatMeal(${Number(m.id)}, this)">Repetir</button><button class="icon-btn" type="button" aria-label="Borrar comida" onclick="deleteMeal(${Number(m.id)})">×</button></div></div>`;
  }

  function workoutRow(w) {
    const {kind, strava, about, dur} = window.DPPWorkout, name = esc(kind(w.name));
    const bits = [dur(w.minutes), Number(w.distance_km) > 0 ? `${fmt(w.distance_km)}\u00a0km` : '', `${fmt(Math.round(w.kcal))}\u00a0kcal`].filter(Boolean).join('\u00a0· ');
    const note = about(w);
    return `<div class="hist-row sport"><time>${esc(w.time || '')}</time><div class="hist-main">${strava(w) ? `<b>${name}</b>` : `<button class="open-meal" type="button" title="Corregir este entreno" onclick="editWorkout(${Number(w.id)})"><b>${name}</b></button>`}<span class="hist-kcal">${bits}</span>${note ? `<p class="muted">${esc(note)}</p>` : ''}</div>
      <div class="hist-actions"><button class="icon-btn" type="button" aria-label="Borrar entreno" onclick="deleteWorkout(${Number(w.id)})">×</button></div></div>`;
  }

  const has = (...texts) => matches(query, ...texts);
  const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

  function dayCard(date, meals, workouts) {
    const kcal = meals.reduce((a, m) => a + (m.totals?.kcal || 0), 0);
    const prot = meals.reduce((a, m) => a + (m.totals?.protein || 0), 0);
    const burn = workouts.reduce((a, w) => a + Number(w.kcal || 0), 0);
    const sums = [meals.length ? `<b>${fmt(Math.round(kcal))}</b> kcal · <b>${fmt(Math.round(prot))}</b> g prot` : '', burn ? `${fmt(Math.round(burn))}\u00a0kcal de entreno` : ''].filter(Boolean).join(' · ');
    const rows = [...meals.map((m) => [m.time || '', mealRow(m)]), ...workouts.map((w) => [w.time || '', workoutRow(w)])]
      .sort((a, b) => a[0].localeCompare(b[0])).map((r) => r[1]).join('');
    return `<section class="card hist-day"><header><h3>${esc(window.friendlyDate(date))}</h3>
      <span class="hist-total"${query.trim() || kind ? ' hidden' : ''}>${sums}</span></header>${rows}</section>`;
  }

  /* What a normal day of these was like. Days with something missing, and today, would lower it. */
  function average(days) {
    const full = [...days].filter(([d, x]) => x.meals.length && d < today() && !(state.incomplete_days || []).includes(d));
    if (full.length < 3) return '';
    const mean = (key) => fmt(Math.round(full.reduce((a, [, x]) => a + x.meals.reduce((s, m) => s + (m.totals?.[key] || 0), 0), 0) / full.length));
    return ` De media, ${mean('kcal')}\u00a0kcal y ${mean('protein')}\u00a0g de proteína al día.`;
  }

  function drawList() {
    const inMonth = (x) => !month || String(x.date).startsWith(month);
    const meals = state.meals.filter((m) => kind !== 'sport' && inMonth(m) && has(m.name, m.notes, ...(m.items || []).map((i) => i.food_name)));
    const workouts = state.workouts.filter((w) => kind !== 'food' && inMonth(w) && has(w.name, window.DPPWorkout.kind(w.name), window.DPPWorkout.about(w)));
    const days = new Map();
    const slot = (d) => { if (!days.has(d)) days.set(d, {meals: [], workouts: []}); return days.get(d); };
    meals.forEach((m) => slot(m.date).meals.push(m));
    workouts.forEach((w) => slot(w.date).workouts.push(w));
    const dates = [...days.keys()].sort().reverse();
    const more = dates.length > shown
      ? `<button class="btn secondary more-btn" type="button" onclick="window.dppHistoryMore()">Ver días anteriores (${dates.length - shown})</button>` : '';
    const all = !query.trim() && !kind && !month;
    const count = [meals.length || all ? (meals.length >= 300 ? 'últimas ' : '') + plural(meals.length, 'comida') : '', workouts.length || all ? plural(workouts.length, 'entreno') : ''].filter(Boolean).join(' y ');
    $('#histLead').textContent = !dates.length ? 'No hay nada con esa búsqueda.' : query.trim() ? `${count} · la última vez, ${window.friendlyDate(dates[0]).toLowerCase()}` : `${count}.${(month && kind !== 'sport' && average(days)) || ' Toca una comida para corregirla.'}`;
    $('#histList').innerHTML = dates.slice(0, shown).map((d) => dayCard(d, days.get(d).meals, days.get(d).workouts)).join('') + more;
  }

  const option = (value, text, chosen) => `<option value="${esc(value)}"${value === chosen ? ' selected' : ''}>${esc(text)}</option>`;
  const months = () => [...new Set([...state.meals, ...state.workouts].map((x) => String(x.date).slice(0, 7)))].sort().reverse();
  const monthName = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString('es-ES', {month: 'long', year: 'numeric'}).replace(' de ', ' ');

  window.renderHistory = function () {
    if (!state.meals.length && !state.workouts.length) { $('#view').innerHTML = '<div class="empty">Todavía no hay nada apuntado. Empieza por Comidas › Apuntar.</div>'; return; }
    $('#view').innerHTML = `<div class="food-search"><input id="histSearch" type="search" placeholder="¿Cuándo comí…? Plato, alimento o entreno" aria-label="Buscar en el historial" value="${esc(query)}" oninput="dppHistorySearch(this.value)"></div>
      <div class="list-bar"><label>Ver<select onchange="dppHistoryFilter('kind', this.value)">${option('', 'Todo', kind)}${option('food', 'Comidas', kind)}${option('sport', 'Entrenos', kind)}</select></label>
        <label>Mes<select onchange="dppHistoryFilter('month', this.value)">${option('', 'Todos', month)}${months().map((m) => option(m, monthName(m), month)).join('')}</select></label></div>
      <p class="muted hist-lead" id="histLead" role="status"></p><div id="histList"></div>`;
    drawList();
    needHistory();
  };
  window.dppHistorySearch = (text) => { query = text; shown = DAYS_PER_PAGE; drawList(); };
  window.dppHistoryFilter = (what, value) => { if (what === 'kind') kind = value; else month = value; shown = DAYS_PER_PAGE; drawList(); };
  window.dppHistoryMore = () => { shown += DAYS_PER_PAGE; drawList(); };
})();
