/*
 * Diet Pro Planner · core UI (classic script; other modules rely on its globals).
 *
 * v0.1.0 cleanup: this file used to stack several generations of overrides
 * (4x renderHome, 3x renderIntegrations/renderPlan, a fetch() monkeypatch and
 * DOM polling every 1-3 s). Only the live code remains, with user data escaped.
 * New features live in static/js/features/*.js, not here.
 */

let state = null; let page = 'home'; let mealItems = []; let selectedFoodPhoto = ''; let selectedFoodImage = '';
let selectedDate = ''; // empty = today; never stored, so the app always opens on today
let __stravaPreview = []; // shared with strava-v018.js


const $ = (s) => document.querySelector(s);
const fmt = (n) => Number(n || 0).toLocaleString('es-ES', {maximumFractionDigits: 1, useGrouping: 'always'}).replace('-', '−'); // 1.470, not 1470
const kgText = (n) => n === null || n === undefined ? '—' : Number(n).toLocaleString('es-ES', {minimumFractionDigits: 1, maximumFractionDigits: 1}).replace('-', '−'); // 88,0 next to 87,2
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const localIso = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
// Device clock, not the time of the last page load (a tab left open overnight logged onto yesterday).
const today = () => localIso();
const shortDate = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', {day: 'numeric', month: 'short'});
const nowHM = () => new Date().toTimeString().slice(0, 5);
const day = () => selectedDate || today();
function setSelectedDate(value) { selectedDate = value === today() ? '' : value; }

let toastLockUntil = 0; // keeps "guardado en el móvil" visible over the caller's own "guardado" toast
/* action = ['Deshacer', fn]: a button inside the message, which then stays longer. */
function toast(msg, lock, action) { if (!lock && Date.now() < toastLockUntil) return; if (lock) toastLockUntil = Date.now() + 2500; const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.toggle('has-action', !!action);
  if (action) { const b = document.createElement('button'); b.type = 'button'; b.textContent = action[0]; b.onclick = () => { t.classList.remove('show', 'has-action'); action[1](); }; t.append(b); toastLockUntil = 0; }
  t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show', 'has-action'), action ? 8000 : 2600); }
/* Offline queue: new meals, weights, workouts and menu or shopping changes saved without connection wait on this device
   (localStorage) and are sent in order as soon as the Raspberry is reachable again. */
const QUEUE_KEY = 'dppQueue', FAILED_KEY = 'dppQueueFailed', QUEUEABLE = ['/api/meals', '/api/weights', '/api/workouts', '/api/week-menu', '/api/incomplete-days'];
function readQueue() { try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch (e) { return []; } }
function writeQueue(q) { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch (e) { /* private mode */ } }
function enqueue(path, body) { const q = readQueue(); q.push({path, body, at: Date.now()}); writeQueue(q); }
function newClientId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}
/* fetch() for our API. Redirects are never followed: only an access proxy in front of the app answers with one, when its own
   session has expired, so it counts as "sign in again" instead of looking like a lost connection. */
const NO_NET = 'Sin conexión con la Raspberry: prueba en un momento';
async function send(path, opts = {}, secs = 0) {
  const limit = secs && typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? {signal: AbortSignal.timeout(secs * 1000)} : {};
  // The browser says it in English ("Failed to fetch"); still a TypeError, which is how apiQueued() knows it can wait offline.
  const r = await fetch(path, {credentials: 'same-origin', redirect: 'manual', ...limit, ...opts}).catch(() => { throw new TypeError(NO_NET); });
  return r.type === 'opaqueredirect' ? new Response('{"error":"Sesión caducada"}', {status: 401, headers: {'Content-Type': 'application/json'}}) : r;
}
const GATEWAY = (s) => s === 502 || s === 504 || (s >= 520 && s <= 530); // the tunnel answers but the Raspberry does not
/* Records the server refused: kept on the device until you have seen them. */
function openFailed() {
  let l = []; try { l = JSON.parse(localStorage.getItem(FAILED_KEY) || '[]'); } catch (e) { /* unreadable */ }
  const row = (j) => { let b = {}; try { b = JSON.parse(j.body); } catch (e) { /* unreadable */ } return `<li><b>${esc(b.name || (b.kg ? b.kg + ' kg' : 'Registro'))}</b> · ${esc(b.date || '')} ${esc(b.time || '')}<br><small>${esc(j.why)}</small></li>`; };
  dppSheet('No se pudieron guardar', `<p class="muted">El servidor los rechazó al recuperar la conexión. Vuelve a apuntarlos corregidos y después quítalos de aquí.</p><ul class="failed-list">${l.map(row).join('')}</ul><button type="button" class="btn secondary" onclick="localStorage.removeItem(FAILED_KEY);dppCloseSheet();render()">Quitarlos</button>`);
}
let flushing = false;
async function flushQueue() {
  if (flushing || !readQueue().length || !navigator.onLine) return;
  flushing = true;
  let sent = 0;
  const failed = [];
  try {
    for (let job; (job = readQueue()[0]);) {
      let r;
      try { r = await send(job.path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: job.body}, 15); } catch (e) { break; }
      if (r.status === 401 || r.status === 429 || r.status >= 500) break; // keep it: sign in again / server busy
      // Read again: something else may have been queued while this one was on its way.
      const q = readQueue(), at = q.findIndex((x) => x.body === job.body);
      if (at >= 0) { q.splice(at, 1); writeQueue(q); }
      if (r.ok) sent += 1;
      else { // 4xx would never succeed: park it instead of losing it silently
        let why = `Error ${r.status}`; try { why = (await r.json()).error || why; } catch (x) { /* not JSON */ }
        failed.push({...job, status: r.status, why});
      }
    }
  } finally { flushing = false; }
  if (failed.length) {
    try { localStorage.setItem(FAILED_KEY, JSON.stringify([...JSON.parse(localStorage.getItem(FAILED_KEY) || '[]'), ...failed])); } catch (e) { /* private mode */ }
    toast(`${failed.length} registro${failed.length > 1 ? 's' : ''} sin conexión rechazado${failed.length > 1 ? 's' : ''} por el servidor: ${failed[0].why}`, true);
  }
  if (sent) { toast(`${sent} registro${sent > 1 ? 's' : ''} guardado${sent > 1 ? 's' : ''} sin conexión ya enviado${sent > 1 ? 's' : ''}`); load().catch(() => {}); }
}
async function api(path, opts = {}) {
  const r = await send(path, {headers: {'Content-Type': 'application/json'}, ...opts});
  if (r.headers?.get?.('X-DPP-Saved')) toast('Sin conexión con la Raspberry: ves los últimos datos guardados'); // answered by sw.js
  return handle(r);
}
/* Only the paths in QUEUEABLE may wait offline; everything else (settings, secrets) goes through api() and is never stored. */
async function apiQueued(path, payload) {
  if (!QUEUEABLE.includes(path)) throw new Error('Ruta no admitida sin conexión');
  // client_id lets the server ignore a retry whose first response was lost
  const body = JSON.stringify({...payload, client_id: newClientId()});
  try {
    const r = await send(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body}, 15);
    if ((r.status === 503 && !navigator.onLine) || GATEWAY(r.status)) throw new TypeError(NO_NET);
    if (r.status === 401) enqueue(path, body); // handle() reloads to sign in; it is sent right after
    return await handle(r);
  } catch (e) {
    if (!(e instanceof TypeError) && e?.name !== 'TimeoutError') throw e; // a real API error, not a network failure
    enqueue(path, body);
    toast('Sin conexión: guardado en el móvil, se enviará al volver', true);
    return {ok: true, queued: true};
  }
}
async function handle(r) {
  if (r.status === 401) {
    // Drop cached pages/data of the expired session (never the pending send queue in localStorage).
    try { if (window.caches) { const ks = await caches.keys(); await Promise.all(ks.filter((k) => k.startsWith('dpp-')).map((k) => caches.delete(k))); } } catch (e) { /* no Cache Storage */ }
    location.reload(); throw new Error('Sesión caducada');
  }
  if (GATEWAY(r.status)) throw new Error(NO_NET);
  if (!r.ok) { let e = `Error ${r.status}`; try { e = (await r.json()).error || e; } catch (x) { /* not JSON */ } throw new Error(e); }
  return r.json();
}
/* Private photo of a recipe or food (?v= is the file's mtime, so a new photo is a new URL). */
function photoUrl(kind, item) { return `/api/${kind}/${Number(item.id)}/photo?v=${Number(item.photo_v) || 0}`; }
async function apiForm(path, form) {
  return handle(await send(path, {method: 'POST', body: form}));
}
/* Disable the clicked button while an async action runs (prevents double saves). */
async function busy(btn, fn) {
  if (btn?.disabled) return;
  if (btn) btn.disabled = true;
  try { return await fn(); } catch (e) { toast(e.message || 'Error'); } finally { if (btn) btn.disabled = false; }
}

/* The page starts with the last 300 meals; the rest is asked for the first time something older is looked at. */
let wholeHistory = false;
async function needHistory(from) {
  if (wholeHistory || !state?.partial || (from && from > [state.meals, state.weights].filter((l) => l.length >= 300).reduce((o, l) => { const d = l[l.length - 1].date; return d > o ? d : o; }, ''))) return;
  wholeHistory = true;
  try { await load(); } catch (e) { wholeHistory = false; toast('No se ha podido traer lo más antiguo: ' + e.message); }
}
async function load() { const again = !!state; state = await api('/api/state' + (wholeHistory ? '?all=1' : '')); window.dppMenuPending?.(); window.dppMarksPending?.(); if (again) $('#view')?.classList.add('no-rise'); renderNav(); render(); } // a refresh must not replay the entrance
/* Five sections (same on desktop sidebar and phone bottom bar); related pages are tabs inside one section. */
const SECTIONS = [
  {id: 'hoy', label: 'Hoy', icon: '<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>', tabs: [['home', 'Hoy']]},
  {id: 'comidas', label: 'Comidas', icon: '<path d="M4 11h16a8 8 0 0 1-16 0zM8 7c0-2 2-2 2-4M13 7c0-2 2-2 2-4"/>', tabs: [['register', 'Apuntar'], ['templates', 'Recetas'], ['foods', 'Alimentos'], ['pantry', 'Despensa'], ['plan', 'Menú']]},
  {id: 'deporte', label: 'Deporte', icon: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', tabs: [['sport', 'Entrenos'], ['activity-plan', 'Semana'], ['integrations', 'Strava']]},
  {id: 'progreso', label: 'Progreso', icon: '<path d="M3 3v18h18M7 15l4-4 3 3 5-6"/>', tabs: [['progress', 'Tendencias'], ['weights', 'Peso'], ['history', 'Historial']]},
  {id: 'ajustes', label: 'Ajustes', icon: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', tabs: [['goals', 'Objetivos']]},
];
const sectionOf = (p) => SECTIONS.find((s) => s.tabs.some(([id]) => id === p)) || SECTIONS[0];
const navIcon = (d) => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
/* «Hoy» in the menu is today, also after looking at another day. */
const openSection = (s) => { if (s.id === 'hoy') setSelectedDate(today()); go(s.tabs[0][0]); };
window.DPP_NAV = {sections: SECTIONS, sectionOf, navIcon, openSection};
function renderNav() {
  const cur = sectionOf(page);
  const nav = $('#nav');
  if (nav) {
    nav.innerHTML = SECTIONS.map((s) => `<button class="${s === cur ? 'active' : ''}" data-page="${s.tabs[0][0]}"${s === cur ? ' aria-current="page"' : ''}><span class="nav-ico">${navIcon(s.icon)}</span><span class="nav-copy"><b>${esc(s.label)}</b></span></button>`).join('');
    nav.querySelectorAll('[data-page]').forEach((b) => { b.onclick = () => openSection(sectionOf(b.dataset.page)); });
  }
  const tabs = $('#sectionTabs');
  if (tabs) {
    const actions = cur.id === 'ajustes' ? '<span class="tab-actions"><button type="button" onclick="openHelpModal()">Ayuda</button><button type="button" onclick="openPrivacy()">Privacidad</button><a href="/api/backup/download">Exportar</a><button type="button" onclick="document.getElementById(\'btnLogout\')?.click()">Salir</button></span>' : '';
    tabs.innerHTML = cur.tabs.length > 1 || actions ? `<div class="tabs" role="tablist">${cur.tabs.length > 1 ? cur.tabs.map(([id, label]) => `<button type="button" role="tab" aria-selected="${id === page}" class="${id === page ? 'is-active' : ''}" onclick="go('${id}')">${esc(label)}</button>`).join('') : ''}${actions}</div>` : '';
    const row = tabs.querySelector('.tabs'), on = tabs.querySelector('.is-active');
    if (row && on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2; // keep the open tab in view on phones
  }
}
function setTitle() {
  const s = sectionOf(page), el = $('#pageTitle'); if (el) el.textContent = s.label;
  document.title = `${s.tabs.length > 1 ? s.tabs.find(([id]) => id === page)?.[1] || s.label : s.label} · Diet Pro Planner`;
}
function go(p) { page = p; $('#view')?.classList.remove('no-rise'); document.body.classList.toggle('fi13-home', p === 'home'); renderNav(); if (state) render(); document.dispatchEvent(new CustomEvent('dpp:page', {detail: p})); try { window.scrollTo({top: 0}); } catch (e) { /* old browsers */ } }
function render() {
  setTitle();
  const name = {home: 'renderHome', register: 'renderRegister', templates: 'renderTemplates', foods: 'renderFoods', sport: 'renderSport', plan: 'renderPlan', weights: 'renderWeights', integrations: 'renderIntegrations', history: 'renderHistory'}[page];
  if (typeof window[name] === 'function') window[name]();
  document.body.classList.toggle('fi13-home', page === 'home');
  setTimeout(ui5ApplyShell, 0);
}

function byDate(arr, d = day()) { return (arr || []).filter((x) => x.date === d); }
function latestWeight() { return [...state.weights].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))[0]; }
function foodByName(n) { return state.foods.find((f) => f.name === n); }
function foodById(id) { return state.foods.find((f) => Number(f.id) === Number(id)); }
function calcFood(f, g) { const k = Number(g || 0) / 100; return {food_id: f.id, food_name: f.name, grams: Number(g || 0), kcal: f.kcal * k, protein: f.protein * k, carbs: f.carbs * k, fat: f.fat * k, sugar: f.sugar * k, salt: f.salt * k}; }
/* A dish logged only by its calories: no catalogue food behind it, so no grams to show. The server adds the mark. */
const isGuess = (i) => /\(a ojo\)$/.test(i.food_name);
const foodAmount = (i) => `${esc(i.food_name)}${isGuess(i) ? '' : ` ${fmt(i.grams)}\u00a0g`}`;
function calcList(items) { return items.reduce((a, i) => { a.kcal += Number(i.kcal || 0); a.protein += Number(i.protein || 0); a.fat += Number(i.fat || 0); a.carbs += Number(i.carbs || 0); a.oil += /^\s*(aceite|aove)\b/i.test(i.food_name) ? Number(i.grams || 0) : 0; return a; }, {kcal: 0, protein: 0, fat: 0, carbs: 0, oil: 0}); }
function shiftDay(n) { const d = new Date(day() + 'T12:00:00'); d.setDate(d.getDate() + n); setSelectedDate(localIso(d)); render(); }
function cleanWorkoutNote(n) { return window.DPPDashboardWorkoutCard.cleanNote(n); }
function mealCardCompact(m) { return window.DPPDashboardMealCard.mealCardCompact(m); }
function workoutCardCompact(w) { return window.DPPDashboardWorkoutCard.workoutCardCompact(w); }
/* Deleting does not ask: it can be undone (the server keeps the record for 10 minutes). */
const remove = (path, done, refresh = load) => busy(null, async () => {
  const {undo} = await api(path, {method: 'DELETE'}); await refresh();
  toast(done, false, undo && ['Deshacer', () => busy(null, async () => { await api('/api/undo', {method: 'POST', body: JSON.stringify({token: undo})}); await refresh(); toast('Recuperado'); })]);
});
const deleteMeal = (id) => remove('/api/meals/' + Number(id), 'Comida borrada');
const deleteWorkout = (id) => remove('/api/workouts/' + Number(id), 'Entreno borrado');
async function repeatMeal(id, btn) {
  await busy(btn, async () => { await api(`/api/meals/${Number(id)}/duplicate`, {method: 'POST', body: JSON.stringify({date: today(), time: nowHM()})}); setSelectedDate(today()); await load(); toast('Comida repetida hoy'); });
}

/* A past day left empty that was much like the one before: copy it and correct what was different. */
async function copyDay(from, to, btn) {
  await busy(btn, async () => {
    const list = byDate(state.meals, from); let n = 0;
    try { for (const m of list) { await api(`/api/meals/${Number(m.id)}/duplicate`, {method: 'POST', body: JSON.stringify({date: to})}); n += 1; } } finally { if (n) await load(); }
    toast(n === 1 ? 'Comida copiada. Corrígela si fue distinta' : `${n} comidas copiadas. Corrige lo que fuera distinto`);
  });
}

function normText(v) { return String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
/* The browser explains a camera problem in English and in its own terms. */
const cameraProblem = (e) => ({NotAllowedError: 'Da permiso a la cámara en el navegador y vuelve a probar', NotFoundError: 'Este aparato no tiene cámara', NotReadableError: 'Otra aplicación está usando la cámara'}[e?.name] || 'No se pudo abrir la cámara');
/* A search finds every word, in any order and without accents: "yogur hacendado", "arroz pollo". */
function matches(q, ...texts) { const t = normText(texts.join(' ')); return normText(q).split(/\s+/).every((w) => t.includes(w)); }
const recipeMatches = (q, t) => matches(q, t.name, t.notes, ...templateItems(t).map((i) => i.food_name));
/* How often each food was eaten: the ones you use come first in every list. */
function foodUses() { const n = new Map(); state.meals.forEach((m) => (m.items || []).forEach((i) => n.set(i.food_name, (n.get(i.food_name) || 0) + 1))); return n; }
/* A weight far from the last ones is nearly always a slip of the finger (90 for 80): it is saved, and said. */
function weightJump(body, id) {
  const near = state.weights.filter((w) => Number(w.id) !== Number(id) && Math.abs(new Date(w.date) - new Date(body.date)) <= 21 * 86400000)
    .sort((a, b) => Math.abs(new Date(a.date) - new Date(body.date)) - Math.abs(new Date(b.date) - new Date(body.date)))[0];
  const diff = near ? Number(body.kg) - Number(near.kg) : 0;
  return Math.abs(diff) >= 5 ? `${fmt(Math.abs(diff))}\u00a0kg ${diff > 0 ? 'más' : 'menos'} que el ${shortDate(near.date)}` : '';
}
async function saveWeight(btn, id, k = id ? 'x' : 'w') {
  await busy(btn, async () => {
    const body = {date: $(`#${k}Date`).value, time: $(`#${k}Time`).value, kg: $(`#${k}Kg`).value, official: $(`#${k}Official`).value === '1', context: $(`#${k}Ctx`).value, waist: $(`#${k}Waist`).value};
    if (!(Number(body.kg) > 0)) { $(`#${k}Kg`).focus(); throw new Error('Pon el peso'); }
    const r = id ? await api('/api/weights/' + id, {method: 'PUT', body: JSON.stringify(body)}) : await apiQueued('/api/weights', body);
    const jump = weightJump(body, id); dppCloseSheet(); await load();
    if (jump && r.id) toast(`Guardado, pero son ${jump}. ¿Está bien?`, false, ['Corregir', () => editWeight(r.id)]);
    else toast(r.duplicate ? 'Ese peso ya estaba registrado' : 'Peso guardado');
  });
}

/* ---------- Recetas ---------- */
function templateItems(t) { let p = {items: []}; try { p = JSON.parse(t.payload); } catch (e) { /* keep empty */ } return (p.items || []).map((it) => { const f = foodByName(it.food); return f ? calcFood(f, it.grams) : null; }).filter(Boolean); }
/* Fuente de una receta importada de un libro: editorial, título, año, enlace y la diferencia con las kcal del libro. */
function templateSource(t) {
  let s = null; try { s = JSON.parse(t.payload || '{}').source; } catch (e) { /* sin fuente */ }
  if (!s || !s.title) return '';
  const url = /^https:\/\/[^\s"'<>]+$/.test(s.url || '') ? s.url : '';
  const book = Number(s.book_kcal), calc = Number(s.calc_kcal);
  const cmp = book && calc ? ` El libro indica ${fmt(book)}\u00a0kcal por ración; aquí se calculan ${fmt(calc)} con los alimentos del catálogo${s.status === 'discrepancia_libro' ? ' (la tabla del libro no cuadra con sus propias cantidades)' : ''}.` : '';
  return `<p class="recipe-note recipe-source">Fuente: ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>` : esc(s.title)}, ${esc(s.publisher || '')}${s.year ? ' (' + Number(s.year) + ')' : ''}${s.page ? ', pág. ' + Number(s.page) : ''}.${cmp}</p>`;
}
function templateGuide(t) {
  let g = null; try { g = JSON.parse(t.payload || '{}').guide; } catch (e) { /* sin guía */ }
  if (!g || !Array.isArray(g.pasos) || !g.pasos.length) return `<p class="muted">${esc(t.notes || '')}</p>`;
  const nota = g.pesos === 'crudo' ? 'Los gramos son en crudo.' : g.pesos === 'cocido' ? 'Los gramos son ya cocinados.' : 'Mezcla crudo y cocido: lee cada paso.';
  return `<div class="recipe-guide"><p class="recipe-meta">${Number(g.tiempo_min) || '?'}\u00a0min · ${esc(g.dificultad || 'fácil')} · ${Number(g.raciones) || 1} ración</p><ol class="recipe-steps">${g.pasos.map((x) => { const m = String(x).match(/(\d+)(?:\s*[-–]\s*(\d+))?\s*min/); const mins = m ? Number(m[2] || m[1]) : 0; return `<li>${esc(x)}${mins > 0 && mins <= 240 ? ` <button type="button" class="btn small recipe-timer" data-label="${esc(String(t.name).slice(0, 30))}" onclick="dppStartTimer(${mins}, this.dataset.label)">Temporizador ${mins}\u00a0min</button>` : ''}</li>`; }).join('')}</ol><p class="muted recipe-note">${esc(nota)}${g.consejo ? ' ' + esc(g.consejo) : ''}</p><p class="recipe-note"><a href="https://www.youtube.com/results?search_query=${encodeURIComponent(t.name + ' receta')}" target="_blank" rel="noopener noreferrer">Ver vídeo de esta receta (YouTube)</a></p></div>`;
}
function templateCard(t) {
  const items = templateItems(t); const total = calcList(items);
  return `<div class="card template-card" data-template="${Number(t.id)}">${templateGuide(t)}${templateSource(t)}${items.length ? portionBar(t.id) : ''}<div class="template-items">${items.map((it, idx) => `<div class="template-item"><div><b>${esc(it.food_name)}</b><br><small>${fmt(it.kcal)}\u00a0kcal · ${fmt(it.protein)}\u00a0g prot.</small><small class="pot"></small></div><input type="number" inputmode="decimal" value="${Number(it.grams)}" data-tgram="${idx}" data-base="${Number(it.grams)}" oninput="cardTotals(${Number(t.id)})" aria-label="Gramos de ${esc(it.food_name)}" data-food="${esc(it.food_name)}"></div>`).join('')}</div><div class="totals"><b>${fmt(total.kcal)}\u00a0kcal</b><b>${fmt(total.protein)}\u00a0g prot.</b></div><div class="card-actions"><button class="btn" type="button" onclick="saveTemplateMeal(${Number(t.id)}, this)">Apuntar</button><button class="btn secondary" type="button" onclick="loadTemplateToMeal(${Number(t.id)})">Añadir algo más</button></div></div>`;
}
/* How much you eat changes the grams that are logged; how many you cook for only tells what goes into the pot. */
const portionBar = (id) => `<div class="portions"><label>Comes<select data-eat onchange="setPortion(${Number(id)}, this.value)">${[[.5, 'media ración'], [1, '1 ración'], [1.5, 'ración y media'], [2, '2 raciones']].map(([x, l]) => `<option value="${x}"${x === 1 ? ' selected' : ''}>${l}</option>`).join('')}</select></label><label>Cocinas para<select data-pot onchange="cardTotals(${Number(id)})">${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}">${n === 1 ? 'ti' : `${n} personas`}</option>`).join('')}</select></label></div>`;
function setPortion(id, x) {
  document.querySelectorAll(`[data-template="${Number(id)}"] [data-tgram]`).forEach((i) => { i.value = Math.round(i.dataset.base * x * 10) / 10; });
  cardTotals(id);
}
function cardTotals(id) {
  const card = document.querySelector(`[data-template="${Number(id)}"]`), pot = Number(card.querySelector('[data-pot]').value);
  const items = [...card.querySelectorAll('[data-tgram]')].map((i) => {
    const it = calcFood(foodByName(i.dataset.food), Number(i.value) || 0), [line, all] = i.parentElement.querySelectorAll('small');
    line.textContent = `${fmt(it.kcal)}\u00a0kcal · ${fmt(it.protein)}\u00a0g prot.`;
    all.textContent = pot > 1 ? `En total, ${fmt(it.grams * pot)}\u00a0g` : '';
    return it;
  });
  const sum = calcList(items); card.querySelector('.totals').innerHTML = `<b>${fmt(sum.kcal)}\u00a0kcal</b><b>${fmt(sum.protein)}\u00a0g prot.</b>`;
}
const cardItems = (id) => [...document.querySelectorAll(`[data-template="${Number(id)}"] [data-tgram]`)].map((i) => ({food_name: i.dataset.food, grams: Number(i.value)}));
async function saveTemplateMeal(id, btn) {
  const t = state.templates.find((x) => Number(x.id) === Number(id)), items = cardItems(id);
  if (!items.length) { toast('La receta no tiene alimentos del catálogo'); return; }
  await busy(btn, async () => { await apiQueued('/api/meals', {date: day(), time: nowHM(), name: t.name, notes: t.notes, items}); toast('Comida apuntada'); await load(); if (page === 'templates') go('home'); });
}

/* ---------- Alimentos ---------- */
function renderFoods() {
  $('#view').innerHTML = `<div class="food-search"><input id="foodFilter" type="search" aria-label="Buscar alimento" placeholder="Nombre, marca o código" value="${esc(foodQuery)}" oninput="foodQuery=this.value;renderFoodList()">
    <button class="btn" type="button" onclick="openFoodForm()">+ Nuevo</button></div>
  <div class="chips food-kinds" role="group" aria-label="Tipo">${[['all','Todos'],['mine','Míos'],['super','Supermercado'],['generic','Genéricos']].map(([k,l]) => `<button type="button" class="chip${foodKind === k ? ' active' : ''}" aria-pressed="${foodKind === k}" onclick="foodKind='${k}';render()">${l}</button>`).join('')}</div>
  <div class="list-bar"><span class="muted" id="foodCount" role="status"></span><label>Ordenar<select id="foodSort" onchange="foodSort=this.value;renderFoodList()">${[['used', 'Los que más usas'], ['name', 'Por nombre'], ['prot', 'Más proteína por kcal'], ['kcal', 'Menos kcal'], ['sugar', 'Menos azúcar']].map(([k, l]) => `<option value="${k}"${foodSort === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
  <div id="foodList" class="food-rows"></div>
  <p class="muted page-hint">Las fotos de producto y los datos de etiqueta vienen de Open Food Facts (fotos CC BY-SA, datos ODbL). Las tuyas son privadas.</p>`;
  renderFoodList();
}
function renderFoodList() {
  const q = $('#foodFilter')?.value || '';
  const uses = foodUses();
  const foods = state.foods.filter((f) => foodKindOf(f) && matches(q, f.name, f.brand, f.barcode || '')).sort(FOOD_SORTS[foodSort] || ((a, b) => (uses.get(b.name) || 0) - (uses.get(a.name) || 0)));
  $('#foodCount').textContent = `${foods.length} alimento${foods.length === 1 ? '' : 's'}`;
  $('#foodList').innerHTML = (foods.slice(0, listLimit('foods')).map((f) => `<div class="food-row has-thumb" role="button" tabindex="0" onclick="editFood(${Number(f.id)})" onkeydown="if(event.target===this&&(event.key==='Enter'||event.key===' ')){event.preventDefault();editFood(${Number(f.id)})}">${Number(f.photo_v) ? `<img class="thumb thumb-food" src="${photoUrl('foods', f)}" alt="Foto de ${esc(f.name)}" width="44" height="44" loading="lazy">` : `<span class="thumb thumb-none" aria-hidden="true">${esc(f.name.charAt(0))}</span>`}<div><b>${esc(f.brand ? f.name.replace(/ · [^·]+$/, '') : f.name)}</b><small>${[f.brand === 'Genérico (aprox.)' ? 'Genérico' : esc(f.brand || 'Mío'), `ración ${fmt(f.typical_g)}\u00a0g`, f.brand === 'Genérico (aprox.)' ? '' : foodOrigin(f)].filter(Boolean).join('\u00a0· ')}</small></div><span class="food-kcal">${f.brand === 'Genérico (aprox.)' ? '≈ ' : ''}${fmt(f.kcal)}<small>kcal/100 g</small></span><span class="food-prot">${fmt(f.protein)}\u00a0g<small>prot</small></span></div>`).join('') || '<div class="empty">Nada con esa búsqueda. Prueba el código de barras en «+ Nuevo».</div>') + moreButton('foods', foods.length);
}
function fillFoodForm(food) {
  const set = (id, val) => { const el = $(id); if (el && val !== undefined && val !== null) el.value = String(val); };
  set('#fName', food.name); set('#fBrand', food.brand); set('#fKcal', food.kcal); set('#fProt', food.protein); set('#fCarbs', food.carbs);
  set('#fFat', food.fat); set('#fSugar', food.sugar); set('#fSalt', food.salt); set('#fTypical', food.typical_g || 100);
  set('#fSource', food.source_note); set('#fNotes', food.notes); set('#fBarcode', food.barcode || '');
  if (food.purchased !== undefined) set('#fPurchased', Number(food.purchased) ? '1' : '0');
  if (food.photo_path) selectedFoodPhoto = food.photo_path;
  selectedFoodImage = food.image_url || ''; // Open Food Facts picture: the server downloads it once when the food is saved
}
let foodKind = 'all', foodQuery = '', foodSort = 'used';
const FOOD_SORTS = {name: (a, b) => a.name.localeCompare(b.name, 'es'), prot: (a, b) => (b.kcal > 0 ? b.protein / b.kcal : 0) - (a.kcal > 0 ? a.protein / a.kcal : 0), kcal: (a, b) => a.kcal - b.kcal, sugar: (a, b) => a.sugar - b.sugar};
/* Origen de las cifras de un alimento, para que se vea qué es medido y qué es una media. */
function foodOrigin(f) {
  if (/Open Food Facts/.test(f.source_note || '')) return '<span class="origin origin-label" title="Valores de la etiqueta del producto (Open Food Facts). Compáralos con tu envase.">etiqueta</span>';
  if (f.brand === 'Genérico (aprox.)') return '<span class="origin origin-approx" title="Valor medio aproximado de tablas de composición: puede variar según pieza, cocinado y marca.">aproximado</span>';
  return '';
}
function foodKindOf(f) { const k = /Open Food Facts/.test(f.source_note || '') ? 'super' : f.brand === 'Genérico (aprox.)' ? 'generic' : 'mine'; return foodKind === 'all' || foodKind === k; }
function openFoodForm(food) {
  selectedFoodPhoto = ''; selectedFoodImage = '';
  const id = Number(food?.id) || 0;
  dppSheet(id ? 'Editar alimento' : 'Nuevo alimento', `${id ? '<details class="sheet-more"><summary>Volver a leer la etiqueta o el código</summary>' : ''}<div id="foodLookup"></div>
  <div class="photo-box"><label class="btn secondary">Foto de la etiqueta<input id="fPhoto" class="visually-hidden" type="file" accept="image/*" onchange="uploadFoodPhoto()"></label><small>Rellena las cifras a partir de la foto: revísalas antes de guardar.</small><div id="photoPreview"></div></div>${id ? '</details>' : ''}
  <input id="fId" type="hidden" value="${id || ''}">
  <div class="row">
    <div class="field span-6"><label>Nombre</label><input id="fName" placeholder="Ej. Yogur natural"></div>
    <div class="field span-6"><label>Marca</label><input id="fBrand" placeholder="Eroski, ElPozo..."></div>
    <p class="field span-12 form-part">Por cada 100 g</p>
    <div class="field span-3"><label>Kcal</label><input id="fKcal" type="number" inputmode="decimal"></div>
    <div class="field span-3"><label>Proteína</label><input id="fProt" type="number" inputmode="decimal"></div>
    <div class="field span-3"><label>Hidratos</label><input id="fCarbs" type="number" inputmode="decimal"></div>
    <div class="field span-3"><label>Grasa</label><input id="fFat" type="number" inputmode="decimal"></div>
    <div class="field span-3"><label>Azúcar</label><input id="fSugar" type="number" inputmode="decimal"></div>
    <div class="field span-3"><label>Sal</label><input id="fSalt" type="number" inputmode="decimal"></div>
    <div class="field span-3"><label>Ración (g)</label><input id="fTypical" type="number" inputmode="decimal" value="100"></div>
    <div class="field span-3"><label>Comprado</label><select id="fPurchased"><option value="1">Sí</option><option value="0">No</option></select></div>
    <input id="fBarcode" type="hidden">
    <div class="field span-12"><label>Nota etiqueta</label><textarea id="fSource" placeholder="Ej. Por unidad 120 g: 68 kcal, 10 g proteína..."></textarea></div>
    <div class="field span-12"><label>Uso</label><input id="fNotes" placeholder="Desayuno, merienda, tupper..."></div>
  </div>
  <button class="btn block" type="button" onclick="saveFood(this)">Guardar alimento</button>
  ${id ? `<button class="text-btn danger" type="button" onclick="deleteFood(${id})">Borrar del catálogo</button>` : ''}`);
  window.DPPFoodLookup?.mount('#foodLookup');
  if (food) fillFoodForm(food);
}
function editFood(id) { const f = foodById(id); if (f) openFoodForm(f); }
const deleteFood = (id) => remove('/api/foods/' + Number(id), 'Alimento borrado; las comidas apuntadas no cambian', () => { dppCloseSheet(); return load(); });
function ocr3Set(id, val) { const el = document.querySelector(id); if (!el || val === undefined || val === null || val === '') return; el.value = String(val).replace(',', '.'); }
function ocr3Badge(text, cls = 'info') { return `<span class="ocr3-badge ${cls}">${esc(text)}</span>`; }
function applyLabelResult(r) {
  selectedFoodPhoto = r.photo_path || selectedFoodPhoto;
  const n = r.nutrition || {}; const product = r.product || {}; const serving = r.serving || {}; const extra = r.extra || {}; const warnings = r.warnings || []; const conf = r.confidence || 'baja';
  if (product.name) $('#fName').value = product.name;
  if (product.brand) $('#fBrand').value = product.brand;
  ocr3Set('#fKcal', n.kcal); ocr3Set('#fProt', n.protein); ocr3Set('#fCarbs', n.carbs); ocr3Set('#fFat', n.fat); ocr3Set('#fSugar', n.sugar); ocr3Set('#fSalt', n.salt);
  ocr3Set('#fTypical', n.typical_g || product.typical_g || serving.grams);
  const parts = [`Leído de la etiqueta${r.engine === 'ai' ? ' con IA' : ''}, fiabilidad ${conf}.`];
  if (product.name) parts.push(`Producto: ${product.name}${product.brand ? ' · ' + product.brand : ''}.`);
  if (serving.grams) parts.push(`Ración etiqueta ${serving.grams}\u00a0g: ${serving.kcal ?? '-'}\u00a0kcal · ${serving.protein ?? '-'}\u00a0g prot · ${serving.fat ?? '-'}\u00a0g grasa · ${serving.salt ?? '-'}\u00a0g sal.`);
  if (extra.saturated !== undefined || extra.calcium_mg !== undefined) parts.push(`Extra por 100 g: saturadas ${extra.saturated ?? '-'}\u00a0g · calcio ${extra.calcium_mg ?? '-'} mg.`);
  if (warnings.length) parts.push(`Avisos: ${warnings.slice(0, 5).join(' | ')}`);
  if (r.ocr_text) parts.push(r.ocr_text.length > 650 ? r.ocr_text.slice(0, 650) + '…' : r.ocr_text);
  $('#fSource').value = parts.join('\n\n');
  const cls = conf === 'alta' ? 'good' : conf === 'media' ? 'info' : conf === 'baja' ? 'warn' : 'bad';
  const preview = $('#photoPreview');
  if (preview) preview.innerHTML = `${/^\/uploads\/[\w.-]+$/.test(selectedFoodPhoto) ? `<img class="food-photo preview" src="${esc(selectedFoodPhoto)}" alt="foto etiqueta">` : ''}<div class="ocr3-status">${ocr3Badge('Fiabilidad ' + conf, cls)}<small>${Object.keys(n).length ? 'Cifras rellenas abajo: compáralas con el envase.' : 'No se ha leído ninguna cifra: escríbelas a mano o prueba con otra foto.'}</small>${warnings[0] ? `<small class="ocr3-warn">${esc(warnings[0])}</small>` : ''}<span id="aiLabelSlot"></span></div>`;
  window.DPPAICoach?.offerLabel?.('#aiLabelSlot', selectedFoodPhoto, conf);
}
async function uploadFoodPhoto() {
  const file = $('#fPhoto')?.files?.[0]; if (!file) return;
  const preview = $('#photoPreview'); if (preview) preview.innerHTML = ocr3Badge('Leyendo la etiqueta…', 'info');
  const form = new FormData(); form.append('photo', file);
  try { const r = await apiForm('/api/food-photo-ocr', form); applyLabelResult(r); toast(Object.keys(r.nutrition || {}).length ? 'Etiqueta leída: revisa y guarda' : 'No se ha podido leer la etiqueta'); } catch (e) { if (preview) preview.innerHTML = ocr3Badge('No se pudo leer', 'bad'); toast(e.message || 'No se pudo leer la etiqueta'); }
}
async function saveFood(btn) {
  await busy(btn, async () => {
    await api('/api/foods', {method: 'POST', body: JSON.stringify({id: Number($('#fId').value) || undefined, name: $('#fName').value, brand: $('#fBrand').value, kcal: $('#fKcal').value, protein: $('#fProt').value, carbs: $('#fCarbs').value, fat: $('#fFat').value, sugar: $('#fSugar').value, salt: $('#fSalt').value, typical_g: $('#fTypical').value, purchased: $('#fPurchased').value === '1', source_note: $('#fSource').value, notes: $('#fNotes').value, photo_path: selectedFoodPhoto, barcode: $('#fBarcode')?.value || '', image_url: selectedFoodImage})});
    dppCloseSheet(); toast('Alimento guardado'); await load();
  });
}

/* ---------- Peso ---------- */
function ui5OfficialWeights() { return state.weights.filter((w) => w.official).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)); }
/* One rate for the whole app: the line through the official weigh-ins of the last 28 days (same as Progreso). */
window.dppWeightRate = function () {
  const at = (iso) => new Date(iso + 'T12:00:00').getTime() / 86400000, now = at(today());
  const pts = [...new Map(ui5OfficialWeights().map((w) => [w.date, Number(w.kg)]))].map(([d, kg]) => [at(d), kg]) /* last of each day, as Progreso does */.filter((p) => now - p[0] < 28);
  if (pts.length < 4 || pts.at(-1)[0] - pts[0][0] < 7) return null;
  const avg = (k) => pts.reduce((a, p) => a + p[k], 0) / pts.length, mx = avg(0), my = avg(1);
  const rate = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0) * 7;
  const [label, tone] = rate < -1 ? ['Bajada muy rápida', 'warn'] : rate <= -0.2 ? ['Bajada correcta', 'good'] : rate > 0.15 ? ['Subiendo', 'bad'] : ['Estable', 'info'];
  return {rate, label, tone};
};
function weightNote() {
  const ws = ui5OfficialWeights(); if (ws.length < 2) return '';
  const delta = Number(ws.at(-1).kg) - Number(ws[0].kg), r = window.dppWeightRate();
  return `${r ? `<b class="${r.tone}">${r.label}</b>: ${r.rate.toLocaleString('es-ES', {maximumFractionDigits: 2}).replace('-', '−')}\u00a0kg por semana en las últimas 4. ` : ''}${delta > 0 ? '+' : ''}${kgText(delta)}\u00a0kg desde el ${esc(window.friendlyDate(ws[0].date).toLowerCase())}.`;
}
/* Waist against height: half of the height is the usual reference for the fat around the organs. */
function waistRatio(waist, height) {
  if (!(waist > 0 && height > 0)) return '';
  const half = Math.round(height * 5) / 10;
  return waist < half ? ` Es menos de la mitad de tu altura (${kgText(half)}\u00a0cm), que es lo que se recomienda.` : ` Se recomienda que no llegue a la mitad de tu altura: ${kgText(half)}\u00a0cm.`;
}
/* The waist, oldest first: often it goes down in weeks when the weight does not. */
const waists = () => state.weights.filter((w) => Number(w.waist) > 0).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
function waistNote() {
  const l = waists(), end = l.at(-1); if (!end) return '';
  const from = l.find((w) => (new Date(end.date) - new Date(w.date)) / 86400000 <= 90), d = Math.round((end.waist - from.waist) * 10) / 10;
  return `${l.length > 2 ? 'Ahora' : 'Cintura'}: <b>${kgText(end.waist)}\u00a0cm</b>${from.date === end.date ? `, medida el ${shortDate(end.date)}` : d ? `, ${kgText(Math.abs(d))}\u00a0cm ${d < 0 ? 'menos' : 'más'} que el ${shortDate(from.date)}` : `, igual que el ${shortDate(from.date)}`}.${waistRatio(Number(end.waist), Number(window.DPP_PROFILE?.profile?.height_cm))}`;
}
function drawWeightChart() {
  drawSeries($('#wChart'), new Map(ui5OfficialWeights().map((w) => [w.date, Number(w.kg)])), 'Peso', 'kg', 'Peso de la mañana');
  if ($('#waistChart')) drawSeries($('#waistChart'), new Map(waists().map((w) => [w.date, Number(w.waist)])), 'Cintura', 'cm', 'Cintura');
}
function drawSeries(box, byDay, label, unit, aria) {
  if (!box) return;
  if (byDay.size < 2) { box.innerHTML = '<div class="empty">Con dos pesos de la mañana aparece la gráfica.</div>'; return; }
  const from = [...byDay.keys()].find((d) => (new Date(today()) - new Date(d)) / 86400000 < 90) || [...byDay.keys()].at(-1);
  const dates = []; for (const d = new Date(from + 'T12:00:00'), end = new Date(today() + 'T12:00:00'); d <= end; d.setDate(d.getDate() + 1)) dates.push(d.toLocaleDateString('sv-SE'));
  const values = dates.map((d) => byDay.get(d) ?? null), {s1} = window.DPPCharts.COLORS;
  window.DPPCharts.timeChart(box, {dates, ariaLabel: `${aria} en los últimos 90 días`, series: [{label, type: 'line', join: true, color: s1, values, unit: ` ${unit}`, digits: 1, endLabel: true}]});
}
/* Long lists render 30 rows; "Ver más" adds 30 more (phones choked on 20 000 px pages). */
const LIST_LIMITS = {};
function listLimit(key) { return LIST_LIMITS[key] || 30; }
function showMore(key, n) { const y = window.scrollY; LIST_LIMITS[key] = n; $('#view').classList.add('no-rise'); render(); window.scrollTo(0, y); }
function moreButton(key, total) { const shown = listLimit(key); return total > shown ? `<button class="btn secondary more-btn" type="button" onclick="showMore('${key}', ${shown + 30})">Ver más (${total - shown})</button>` : ''; }
/* Before noon it is the official weigh-in; later in the day, a reference. */
function weightFields(w, k = w ? 'x' : 'w') { // two forms may be on screen: the page and the sheet that corrects
  const last = latestWeight(), official = w ? !!w.official : nowHM() < '12:00';
  return `<div class="row compact-row"><div class="field span-6"><label>Kg</label><input id="${k}Kg" type="number" step="0.01" min="0" inputmode="decimal"${w ? ` value="${Number(w.kg)}"` : ''} placeholder="${last ? `último: ${kgText(last.kg)}` : 'kg de hoy'}"></div><div class="field span-6"><label>Cuándo</label><select id="${k}Official"><option value="1"${official ? ' selected' : ''}>Por la mañana</option><option value="0"${official ? '' : ' selected'}>A otra hora</option></select></div></div>
      <details class="more-fields"${w ? ' open' : ''}><summary>Añadir la cintura, otra fecha o una nota</summary><div class="row compact-row"><div class="field span-12"><label>Cintura (cm), a la altura del ombligo</label><input id="${k}Waist" type="number" step="0.1" min="40" max="250" inputmode="decimal" value="${Number(w?.waist) || ''}" placeholder="${waists().length ? `última: ${kgText(waists().at(-1).waist)}` : 'si te la mides'}"></div><div class="field span-6"><label>Fecha</label><input id="${k}Date" type="date" value="${esc(w?.date || today())}"></div><div class="field span-6"><label>Hora</label><input id="${k}Time" type="time" value="${esc(w?.time || nowHM())}"></div><div class="field span-12"><label>Nota</label><input id="${k}Ctx" value="${esc(w?.context || '')}" placeholder="mañana, después del baño"></div></div></details>
      <button class="btn block" type="button" onclick="saveWeight(this, ${Number(w?.id) || 0})">${w ? 'Guardar cambios' : 'Guardar peso'}</button>`;
}
function openWeightForm(w) { dppSheet(w ? 'Corregir peso' : 'Apuntar peso', weightFields(w)); $(w ? '#xKg' : '#wKg').focus(); }
const editWeight = (id) => openWeightForm(state.weights.find((w) => Number(w.id) === Number(id)));
function renderWeights() {
  const all = [...state.weights].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const morning = all.filter((w) => w.official); // newest first: the next one is the weigh-in before
  const change = (w) => { const before = morning[morning.indexOf(w) + 1]; if (!w.official || !before) return ''; const shown = (x) => parseFloat(kgText(x.kg).replace(',', '.')); const d = Math.round((shown(w) - shown(before)) * 10) / 10; // from the figures on screen, so they add up
    return d ? `${d > 0 ? '+' : ''}${kgText(d)}` : 'igual'; };
  const about = (w) => { const c = w.official && /^(por la )?mañana/i.test(w.context || '') ? '' : w.context; return [w.waist ? `cintura ${kgText(w.waist)}\u00a0cm` : '', c, w.official ? '' : 'no cuenta para la gráfica'].filter(Boolean).map((x) => ' · ' + esc(x)).join(''); };
  $('#view').innerHTML = `<div class="grid cols-2"><div class="card weight-form"><h3>Apuntar peso</h3>
      ${weightFields()}</div>
    <div class="card"><h3>Cómo va tu peso</h3><div id="wChart"></div><p class="muted small-note">${weightNote()}</p>${waists().length ? `${waists().length > 2 ? '<h3 class="waist-title">Cintura</h3><div id="waistChart"></div>' : ''}<p class="muted small-note">${waistNote()}</p>` : ''}</div></div>
    <div class="section-title"><div><h3>Historial</h3><p>${all.length} ${all.length === 1 ? 'registro' : 'registros. A la derecha, el cambio desde el anterior. Toca uno para corregirlo.'}</p></div></div><div class="list">${all.slice(0, listLimit('weights')).map((w) => `<div class="list-card row-card"><button class="open-meal" type="button" title="Corregir este peso" onclick="editWeight(${Number(w.id)})"><b>${kgText(w.kg)}\u00a0kg</b><small class="muted">${esc(window.friendlyDate(w.date))} ${esc(w.time)}${about(w)}</small></button><span class="w-change">${change(w)}</span><button class="btn small danger" aria-label="Borrar peso" onclick="deleteWeight(${Number(w.id)})">×</button></div>`).join('')}</div>${moreButton('weights', all.length)}`;
  drawWeightChart(); needHistory();
}
const deleteWeight = (id) => remove('/api/weights/' + Number(id), 'Peso borrado');

function renderIntegrations() { $('#view').innerHTML = '<div class="empty">Cargando…</div>'; }

/* ---------- Shell ---------- */
function linkFieldLabels() {
  // Templates write <div class="field"><label>Kg</label><input>…>: tie them so tapping the label focuses the input.
  document.querySelectorAll('#view .field, #dppSheet .field').forEach((f, i) => {
    const l = f.querySelector(':scope > label'), c = f.querySelector('input, select, textarea');
    if (!l || !c || l.htmlFor) return;
    if (!c.id) c.id = `f-${page}-${i}`;
    l.htmlFor = c.id;
  });
  // Controls without a visible label still get an accessible name.
  const named = {tplSelect: 'Receta', fPhoto: 'Foto de la etiqueta', planRaw: 'JSON del plan'};
  document.querySelectorAll('#view input:not([type=hidden]), #view select, #view textarea').forEach((c) => {
    if (c.labels?.length || c.getAttribute('aria-label')) return;
    const name = c.dataset.food ? `Gramos de ${c.dataset.food}` : c.dataset.planField === 'day' ? 'Nombre del día' : c.dataset.planField === 'status' ? 'Estado del día' : (named[c.id] || c.placeholder || '');
    if (name) c.setAttribute('aria-label', name);
  });
}
function ui5ApplyShell() {
  linkFieldLabels();
  document.documentElement.dataset.ui = 'ui5';
  const e = document.querySelector('.brand p'); if (e && window.DPP_VERSION) e.textContent = `En tu servidor · ${window.DPP_VERSION}`;
}
function openHelpModal() {
  dppSheet('Ayuda', `<dl class="help-list"><dt>Comidas</dt><dd>Busca alimentos o carga una receta, cambia los gramos y guarda. «Repetir» la apunta otra vez hoy.</dd><dt>Peso</dt><dd>La gráfica usa solo el de la mañana, antes de desayunar: a otra hora el peso cambia por lo que has comido y bebido.</dd><dt>Progreso</dt><dd>Tendencia real, ritmo en kg por semana y tu gasto medido con tus propios datos.</dd><dt>Alimentos</dt><dd>Código de barras (Open Food Facts), foto de la etiqueta o a mano.</dd><dt>Ajustes</dt><dd>Tu meta de peso, kcal y proteína, y los colores: oscuro o claro.</dd><dt>Versión</dt><dd>${esc(window.DPP_VERSION || '—')}</dd></dl>`);
}
function openPrivacy() {
  dppSheet('Privacidad y datos', `<dl class="help-list"><dt>Qué se guarda</dt><dd>Comidas, pesos, entrenos, objetivos, menú, lista de la compra y fotos, en la carpeta <code>data</code> de tu servidor y en sus copias. Son datos de salud: no compartas el acceso.</dd>
    <dt>En este dispositivo</dt><dd>Una copia de los últimos datos, para abrir sin cobertura, y lo que falte por enviar. Al salir se borra.</dd>
    <dt>Cookies</dt><dd>Solo una, la de tu sesión. Es imprescindible para entrar, por eso no hay aviso de cookies. Sin publicidad ni estadísticas de uso.</dd>
    <dt>Qué sale de tu servidor</dt><dd>Nada, salvo lo que uses: Open Food Facts recibe el código o el texto que buscas; Strava, las peticiones de tus entrenos si lo conectas; la IA, si pones tu clave, los alimentos y objetivos del día o la foto de la etiqueta, nunca tus notas ni lo de Strava. «Ver en YouTube» abre su web.</dd>
    <dt>Llevarte o borrar tus datos</dt><dd>En Ajustes puedes descargarlo todo (.db, CSV o JSON). Cada registro se borra con su ×; para borrarlo todo, para la app y elimina la carpeta <code>data</code>.</dd>
    <dt>Si la usa más gente</dt><dd>Quien tiene el servidor responde de esos datos ante los demás.</dd>
    <dt>Salud</dt><dd>Son cálculos orientativos. No es un producto sanitario ni consejo médico.</dd></dl>
    <button type="button" class="btn secondary" onclick="dppLogout(true)">Cerrar sesión en todos los dispositivos</button>`);
}

$('#btnRefresh').onclick = () => load().then(() => toast('Datos actualizados')).catch((e) => toast(e.message));
// Start after every module script has registered its pages/renderers.
// Offline shell (static/sw.js): network first, last copy when the Raspberry is unreachable.
/* First visit: the scripts and styles loaded before the worker took control were not saved, so offline would show a bare page.
   Once the worker is ready, ask for them again through it so they are cached without a second visit. */
if ('serviceWorker' in navigator) {
  const controlled = !!navigator.serviceWorker.controller; // already saved on an earlier visit: do not download everything twice
  navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready)
    .then(() => navigator.serviceWorker.controller || new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, {once: true}))).then(() => {
    if (controlled) return;
    document.querySelectorAll('script[src^="/static/"], link[rel="stylesheet"][href^="/static/"]').forEach((el) => fetch(el.src || el.href).catch(() => null));
    ['/api/state', '/api/profile'].forEach((u) => fetch(u).catch(() => null));
  }).catch(() => { /* http on some browsers */ });
}
/* Coming back to the app: send what was waiting (phones do not always fire "online") and show what changed meanwhile, also on the empty forms, which carry the day and the hour:
   a new day, a meal logged on another device, a synced workout. */
let seenAt = Date.now(), seenDay = today();
function freshen(stale = seenDay !== today()) {
  if (!stale || document.visibilityState !== 'visible' || !state || document.querySelector('dialog[open]')) return;
  if (page !== 'home' && !(page === 'register' && mealBlank()) && !(page === 'weights' && !$('#wKg')?.value)) return; // never under what is being written
  seenDay = today();
  load().catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') { seenAt = Date.now(); return; }
  flushQueue().catch(() => {});
  freshen(seenDay !== today() || Date.now() - seenAt > 60000);
});
setInterval(() => freshen(), 60000); // left open on a computer past midnight
window.addEventListener('offline', () => toast('Sin conexión: ves los últimos datos guardados'));
window.addEventListener('online', () => { toast('Conexión recuperada'); flushQueue().then(() => load()).catch(() => {}); });
// Home-screen shortcuts open a page directly: /?page=register|weights|progress
function openStartPage() { const p = new URLSearchParams(location.search).get('page'); if (p && /^[a-z-]{2,30}$/.test(p)) { history.replaceState(null, '', '/'); go(p); } }
function boot() { load().then(openStartPage).then(flushQueue).catch((e) => { const v = $('#view'); if (v) v.innerHTML = `<div class="card note-box"><h3>Error cargando la app</h3><p>${esc(e.message)}</p><button class="btn" onclick="location.reload()">Reintentar</button></div>`; }); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
