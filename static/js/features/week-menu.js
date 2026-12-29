/* Menú: the week by dates, the shopping list and the written menu (plan-editor.js), as three views of one page. Saved through POST /api/week-menu. */
(function () {
  'use strict';

  const {SLOTS, PORTIONS, slotNow, catOf, dish, propose, repeats, shopping, pantryCategory} = window.DPPMenu;
  const {addDays} = window.DPPWeek;
  const renderWritten = window.renderPlan;
  const VIEWS = [['week', 'Semana'], ['shop', 'Compra'], ['text', 'Menú escrito']];
  let view = 'week', picking = null;
  const offered = {}; // dishes already offered for a slot with "Proponer otro"

  const week = () => Array.from({length: 7}, (_, i) => addDays(today(), i));
  const menu = () => (state.week_menu ||= {days: {}, done: {}, extra: []});
  const goal = () => { const c = window.DPP_PROFILE?.computed || {}; return {kcal: Number(c.kcal_base_target) || 0, protein: Number(c.protein?.target_g) || 0}; };
  const longDay = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric', month: 'long'}).replace(',', '');
  const slotOf = (id) => SLOTS.find((s) => s.id === id);
  const times = (x) => (x === 1 ? '1 ración' : `${x.toLocaleString('es-ES')} raciones`);

  /* Same rules as merge() in dpp_week_menu.py: the screen changes at once and the server gets only the change. */
  function apply(c) {
    const m = menu();
    Object.entries(c.days || {}).forEach(([d, slots]) => Object.entries(slots).forEach(([s, v]) => { m.days[d] ||= {}; if (v) m.days[d][s] = v; else delete m.days[d][s]; }));
    Object.entries(c.done || {}).forEach(([n, on]) => { if (on) m.done[n] = today(); else delete m.done[n]; });
    Object.entries(c.extra || {}).forEach(([n, on]) => { m.extra = m.extra.filter((x) => x !== n); if (on) m.extra.push(n); else delete m.done[n]; });
  }
  async function change(c, redraw = true) {
    apply(c);
    if (redraw && page === 'plan') renderPlan();
    try { await apiQueued('/api/week-menu', c); } catch (e) { await load().catch(() => {}); throw e; }
  }
  /* Changes still waiting on this device are shown on top of the saved copy. */
  window.dppMenuPending = () => readQueue().filter((j) => j.path === '/api/week-menu').forEach((j) => apply(JSON.parse(j.body)));

  /* ---------- week ---------- */
  function dayHtml(date) {
    const dishes = SLOTS.map((s) => dish(menu(), date, s.id)), on = dishes.filter(Boolean);
    const sum = (k) => fmt(Math.round(on.reduce((a, d) => a + d[k], 0)));
    return `<section class="menu-day"><header><h3 class="cap">${esc(longDay(date).replace(/ de .*/, ''))}${date === today() ? ' <small>hoy</small>' : ''}</h3>${on.length ? `<span class="muted">${sum('kcal')}\u00a0kcal · ${sum('protein')}\u00a0g prot.</span>` : ''}</header>
      ${SLOTS.map((s, i) => { const d = dishes[i]; return d
        ? `<button type="button" class="menu-dish" onclick="menuDish('${date}', '${s.id}')"><span class="muted">${s.label}</span><span><b>${esc(d.t.name)}</b><small>${esc([d.eaten ? 'ya apuntado' : '', times(d.x), d.info.mins ? `${d.info.mins}\u00a0min` : '', d.info.missing.length ? window.dppMissingText(d.info.missing) : 'todo en casa'].filter(Boolean).join('\u00a0· '))}</small></span><span class="n">${fmt(Math.round(d.kcal))}<small>kcal</small></span></button>`
        : `<button type="button" class="menu-dish" onclick="menuPick('${date}', '${s.id}')"><span class="muted">${s.label}</span><span class="muted">Elegir plato</span><span></span></button>`; }).join('')}</section>`;
  }
  function weekHtml() {
    const g = goal(), days = week(), m = menu(), now = slotNow();
    const gaps = days.some((d, n) => SLOTS.some((s, k) => (n || k >= now) && !dish(m, d, s.id)));
    if (!days.some((d) => SLOTS.some((s) => dish(m, d, s.id)))) {
      return `<div class="empty"><p>Aún no hay menú para estos días. La app puede proponerlo con las recetas: se ajusta a tu objetivo${g.kcal ? ` (${fmt(g.kcal)}\u00a0kcal y ${fmt(g.protein)}\u00a0g de proteína al día)` : ''}, no repite platos y aprovecha lo que tienes en casa. Después cambias lo que quieras.</p><button type="button" class="btn" onclick="menuFill(this)">Proponer la semana</button></div>`;
    }
    return `<div class="page-bar"><p>${g.kcal ? `Tu objetivo: <b>${fmt(g.kcal)}\u00a0kcal</b> y <b>${fmt(g.protein)}\u00a0g</b> de proteína al día. ` : ''}Toca un plato para verlo o cambiarlo.</p>${gaps ? '<button type="button" class="btn" onclick="menuFill(this)">Rellenar huecos</button>' : ''}</div>
      ${days.map(dayHtml).join('')}
      <div class="btn-row menu-foot"><button type="button" class="btn secondary" onclick="menuRedo(this)">Proponer otra semana</button><button type="button" class="btn secondary" onclick="menuClear(this)">Vaciar la semana</button></div>`;
  }
  const pending = (keep) => Object.fromEntries(week().map((d) => [d, Object.fromEntries(SLOTS.filter((s) => { const x = dish(menu(), d, s.id); return x && !x.eaten; }).map((s) => [s.id, keep]))]));
  const fill = (from, skip) => propose(week(), from, goal(), {first: slotNow(), skip});
  window.menuFill = (btn) => busy(btn, () => change({days: fill(menu())}));
  /* Many dishes at once: no question before, a way back after. */
  function changeMany(days, msg) {
    const now = menu().days, was = Object.fromEntries(Object.entries(days).map(([d, slots]) => [d, Object.fromEntries(Object.keys(slots).map((s) => [s, now[d]?.[s] || null]))]));
    return change({days}).then(() => toast(msg, true, ['Deshacer', () => busy(null, () => change({days: was}))]));
  }
  window.menuClear = (btn) => busy(btn, () => changeMany(pending(null), 'Semana vacía'));
  window.menuRedo = (btn) => busy(btn, () => {
    const old = pending(null), rest = structuredClone(menu()), skip = new Set();
    Object.entries(old).forEach(([d, slots]) => Object.keys(slots).forEach((s) => { skip.add(Number(rest.days[d][s].t)); delete rest.days[d][s]; }));
    const fresh = fill(rest, skip);
    return changeMany(Object.fromEntries(Object.keys(old).map((d) => [d, {...old[d], ...fresh[d]}])), 'Otra semana propuesta');
  });

  /* ---------- one dish ---------- */
  window.menuDish = function (date, slot) {
    const d = dish(menu(), date, slot), at = `'${date}', '${slot}'`;
    if (!d) return;
    const again = repeats(week(), date, slot).map((r) => { const had = dish(menu(), r.date, r.slot); return `<option value="${r.date}|${r.slot}">${r.date === today() ? 'hoy' : esc(longDay(r.date).replace(/ de .*/, ''))}, ${slotOf(r.slot).label.toLowerCase()}${had ? ` (en vez de ${esc(had.t.name)})` : ''}</option>`; }).join('');
    const sizes = [...new Set([...PORTIONS, d.x])].sort((a, b) => a - b);
    dppSheet(d.t.name, `<p class="muted">${slotOf(slot).label} del ${esc(longDay(date))} · ${esc(window.dppRecipeLine(d.info))}</p>
      <div class="menu-size"><label for="mdSize">Cantidad</label><select id="mdSize" onchange="menuSize(${at}, this.value)">${sizes.map((x) => `<option value="${x}"${x === d.x ? ' selected' : ''}>${times(x)}</option>`).join('')}</select><b>${fmt(Math.round(d.kcal))}\u00a0kcal · ${fmt(Math.round(d.protein))}\u00a0g prot.</b></div>
      <ul class="menu-items">${d.items.map((i) => `<li><span>${esc(i.food_name)}${window.dppAtHome(i.food_name) ? '' : ' <small class="muted">falta en casa</small>'}</span><span class="n">${fmt(i.grams)}\u00a0g</span></li>`).join('')}</ul>
      <div class="btn-row">${date === today() ? (d.eaten ? '<span class="muted">Ya está apuntado hoy.</span>' : `<button type="button" class="btn" onclick="menuEat(${at}, this)">Apuntar ahora</button>`) : ''}<button type="button" class="btn secondary" onclick="menuOther(${at}, this)">Proponer otro</button><button type="button" class="btn secondary" onclick="menuPick(${at})">Elegir otro</button><button type="button" class="btn secondary" onclick="menuDrop(${at}, this)">Quitar</button></div>
      ${again ? `<details class="sheet-more"><summary>Cocinar de más y repetirlo</summary><div class="menu-size"><label for="mdAgain">Repetir el</label><select id="mdAgain">${again}</select><button type="button" class="btn secondary" onclick="menuAgain(${at}, this)">Repetir</button></div></details>` : ''}
      <details class="sheet-more"><summary>Cómo se hace</summary>${d.x === 1 ? '' : '<p class="muted">Los pasos están escritos para 1 ración.</p>'}${templateGuide(d.t)}</details>`);
  };
  const put = (date, slot, v) => change({days: {[date]: {[slot]: v}}});
  window.menuSize = (date, slot, x) => busy(null, async () => { const saving = put(date, slot, {t: Number(menu().days[date][slot].t), x: Number(x)}); menuDish(date, slot); await saving; });
  window.menuAgain = (date, slot, btn) => busy(btn, async () => {
    const [d, s] = $('#mdAgain').value.split('|'), saving = changeMany({[d]: {[s]: {...menu().days[date][slot]}}}, `Repetido: ${d === today() ? 'hoy' : longDay(d).replace(/ de .*/, '')}, ${slotOf(s).label.toLowerCase()}`);
    dppCloseSheet(); await saving;
  });
  window.menuDrop = (date, slot, btn) => busy(btn, async () => { await put(date, slot, null); dppCloseSheet(); });
  window.menuOther = (date, slot, btn) => busy(btn, async () => {
    const seen = (offered[date + slot] ||= new Set()); seen.add(Number(menu().days[date][slot].t));
    const next = propose([date], menu(), goal(), {only: slot, skip: seen})[date]?.[slot];
    if (!next) throw new Error('No hay más recetas de este tipo');
    const saving = put(date, slot, next); menuDish(date, slot); await saving;
  });
  window.menuEat = (date, slot, btn) => busy(btn, async () => {
    const d = dish(menu(), date, slot);
    await apiQueued('/api/meals', {date: today(), time: nowHM(), name: d.t.name, notes: d.t.notes, items: d.items.map((i) => ({food_id: i.food_id, food_name: i.food_name, grams: i.grams}))});
    toast('Comida apuntada'); dppCloseSheet(); await load();
  });
  /* The next dish of today still to eat, for "Hoy". */
  window.dppMenuNext = () => SLOTS.slice(slotNow()).map((s) => ({id: s.id, label: s.label, d: dish(menu(), today(), s.id)})).find((x) => x.d && !x.d.eaten) || null;

  /* ---------- choose from the recipes ---------- */
  window.menuPick = function (date, slot) {
    picking = {date, slot};
    dppSheet(`${slotOf(slot).label} del ${longDay(date)}`, '<input id="mpQ" type="search" placeholder="Plato o ingredientes" aria-label="Buscar plato" oninput="menuPickList()"><div id="mpList" class="menu-pick"></div>');
    menuPickList();
  };
  window.menuPickList = function () {
    const q = $('#mpQ').value.trim(), cat = slotOf(picking.slot).cat;
    const list = state.templates.filter((t) => (q ? recipeMatches(q, t) : catOf(t) === cat)).map((t) => ({t, i: window.dppRecipeInfo(t, catOf(t))}))
      .sort((a, b) => b.i.ok - a.i.ok || a.i.missing.length - b.i.missing.length || a.t.name.localeCompare(b.t.name, 'es'));
    $('#mpList').innerHTML = list.slice(0, 60).map(({t, i}) => `<button type="button" class="menu-dish" onclick="menuSet(${Number(t.id)}, this)"><span><b>${esc(t.name)}</b><small>${esc(window.dppRecipeLine(i))}</small></span><span class="n">${fmt(Math.round(i.kcal))}<small>kcal</small></span></button>`).join('') || '<p class="muted">Ningún plato con ese nombre.</p>';
  };
  window.menuSet = (id, btn) => busy(btn, async () => { await put(picking.date, picking.slot, {t: id, x: 1}); dppCloseSheet(); });

  /* ---------- shopping ---------- */
  const groups = () => shopping(week(), menu());
  const allRows = () => groups().flatMap((g) => g.rows);
  function countText() {
    const rows = allRows(), left = rows.filter((r) => !r.done).length;
    return left ? `Te ${left === 1 ? 'falta' : 'faltan'} <b>${left}</b> de ${rows.length} para los próximos 7 días.` : `Ya lo tienes todo marcado (${rows.length}).`;
  }
  function runningOut() {
    const l = window.dppRunningOut(allRows().map((r) => r.name));
    return l.length ? `<section class="shop"><h3>Se acaba en tu Despensa</h3><div class="chips">${l.map((s) => `<button type="button" class="chip" data-name="${esc(s.name)}" onclick="shopFromPantry(this)">+ ${esc(s.name)}${s.out ? '' : ' (queda poco)'}</button>`).join('')}</div></section>` : '';
  }
  function shopHtml() {
    const list = groups(), planned = week().some((d) => SLOTS.some((s) => dish(menu(), d, s.id)));
    const add = '<form class="shop-add" onsubmit="shopAdd(event)"><input id="shopNew" maxlength="60" placeholder="Añadir otra cosa" aria-label="Añadir otra cosa a la lista" autocomplete="off"><button class="btn secondary">Añadir</button></form>';
    if (!list.length) return `<div class="empty"><p>${planned ? 'Tienes en casa todo lo que piden los platos de estos días.' : 'La lista sale sola de los platos de la semana. Prepara antes el menú, o apunta aquí lo que quieras comprar.'}</p>${planned ? '' : '<button type="button" class="btn" onclick="menuView(\'week\')">Ir al menú</button>'}</div>${runningOut()}${add}`;
    return `<div class="page-bar"><p id="shopCount">${countText()}</p><button type="button" class="btn secondary" onclick="shopShare()">Compartir</button></div>
      ${list.map((g) => `<section class="shop"><h3>${esc(g.aisle)}</h3>${g.rows.map((r) => `<div class="shop-row"><label><input type="checkbox" value="${esc(r.name)}"${r.done ? ' checked' : ''} onchange="shopTick(this)"><span><b>${esc(r.name)}</b>${r.dishes.length ? `<small>${esc(r.dishes.slice(0, 2).join(', '))}${r.dishes.length > 2 ? ` y ${r.dishes.length - 2} más` : ''}</small>` : ''}</span><span class="n">${esc(r.qty)}</span></label>${r.extra ? `<button type="button" class="icon-btn" aria-label="Quitar ${esc(r.name)}" data-name="${esc(r.name)}" onclick="shopRemove(this)">×</button>` : ''}</div>`).join('')}</section>`).join('')}
      ${runningOut()}${add}<button type="button" class="btn" id="shopStore" onclick="shopStore(this)"${allRows().some((r) => r.done) ? '' : ' hidden'}>Guardar lo marcado en la Despensa</button>
      <p class="muted page-hint">No sale lo que ya tienes en la Despensa ni los alimentos marcados como comprados. Lo que marques en la Despensa como «Poco» o «No» se ofrece aquí para añadirlo.</p>`;
  }
  window.shopTick = (box) => busy(null, async () => {
    const saving = change({done: {[box.value]: box.checked}}, false);
    $('#shopCount').innerHTML = countText(); $('#shopStore').hidden = !allRows().some((r) => r.done);
    await saving;
  });
  window.shopAdd = (ev) => { ev.preventDefault(); const name = $('#shopNew').value.trim(); if (name) busy(null, async () => { const saving = change({extra: {[name]: true}}); $('#shopNew')?.focus(); await saving; }); };
  window.shopFromPantry = (btn) => busy(btn, () => change({extra: {[btn.dataset.name]: true}}));
  window.shopRemove = (btn) => busy(btn, () => change({extra: {[btn.dataset.name]: false}}));
  window.shopShare = () => {
    if (!allRows().some((r) => !r.done)) { toast('Ya lo tienes todo: no queda nada que compartir'); return; }
    const text = 'Lista de la compra\n' + groups().map((g) => ({...g, rows: g.rows.filter((r) => !r.done)})).filter((g) => g.rows.length).map((g) => `\n${g.aisle}\n${g.rows.map((r) => `- ${r.name}${r.qty ? ` (${r.qty})` : ''}`).join('\n')}`).join('\n');
    if (navigator.share) { navigator.share({text}).catch(() => { /* closed without sharing */ }); return; }
    (navigator.clipboard?.writeText(text) || Promise.reject(new Error('sin portapapeles'))).then(() => toast('Lista copiada')).catch(() => toast('No se pudo copiar la lista'));
  };
  /* What was bought becomes "Disponible" in the pantry, so it leaves the list for good. */
  window.shopStore = (btn) => busy(btn, async () => {
    const done = allRows().filter((r) => r.done), items = done.length ? (await api('/api/pantry/v2')).pantry.items : [];
    const bought = done.filter((r) => !r.extra || items.some((i) => normText(i.name) === normText(r.name))); // what was added by hand stays out unless the pantry has it
    if (bought.length) {
      bought.forEach(({name}) => { const old = items.find((i) => normText(i.name) === normText(name)); if (old) Object.assign(old, {available: true, stock: 'ok'}); else items.push({name, available: true, stock: 'ok', category: pantryCategory(name)}); });
      await api('/api/pantry/v2', {method: 'POST', body: JSON.stringify({items})});
      await window.dppLoadPantryNames(true);
    }
    await change({done: Object.fromEntries(done.map((r) => [r.name, false])), extra: Object.fromEntries(done.filter((r) => r.extra).map((r) => [r.name, false]))});
    toast(bought.length ? 'Guardado en la Despensa' : 'Lista al día');
  });

  /* ---------- page ---------- */
  let ready = false;
  window.menuView = (v) => { view = v; renderPlan(); };
  window.renderPlan = function () {
    const tabs = `<div class="chips food-kinds" role="group" aria-label="Vista del menú">${VIEWS.map(([k, l]) => `<button type="button" class="chip${view === k ? ' active' : ''}" aria-pressed="${view === k}" onclick="menuView('${k}')">${l}</button>`).join('')}</div>`;
    if (view === 'text') { renderWritten(); $('#view').insertAdjacentHTML('afterbegin', tabs); return; }
    if (!ready) { // the proposal needs the target and the pantry
      $('#view').innerHTML = `${tabs}<div class="skel skel-l"></div>`;
      Promise.all([window.DPP_PROFILE ? null : window.DPP?.loadProfile?.(), window.dppLoadPantryNames()]).catch(() => {}).then(() => { ready = true; if (page === 'plan') renderPlan(); });
      return;
    }
    $('#view').innerHTML = tabs + (view === 'shop' ? shopHtml() : weekHtml());
  };
})();
