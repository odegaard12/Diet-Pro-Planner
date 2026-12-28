/* Recetas (v0.7.0): search + filters + compact rows; tapping a row opens the usual card to change grams. */
(function () {
  'use strict';

  const CATS = [['all', 'Todas'], ['mine', 'Mis recetas'], ['desayuno', 'Desayuno'], ['comida', 'Comida'], ['cena', 'Cena'], ['merienda', 'Merienda'], ['postre', 'Postre'], ['deporte', 'Deporte']];
  const LABEL = Object.fromEntries(CATS);
  let cat = 'all';
  let open = null;
  const maxBytes = 8 * 1024 * 1024;

  /* Sin foto propia, la receta enseña la de su ingrediente principal (el de más proteína). Los alimentos
     genéricos no tienen foto: se usa la de un producto que sea lo mismo («Lentejas cocidas» → «Lentejas cocidas · Carrefour»). */
  const SKIP = new Set('de del la el los las con sin en al a y o por para crudo cruda natural fresco fresca entero entera lata escurrido escurrida escurridas ya aprox'.split(' '));
  const OTHER = /empanad|kebab|churrer|desecad|crispy|rebozad|frit[oa]|croqueta|pizza|relleno|salsa|sabor|galleta|helad|crema|bebida|barrita|chocolat|vegetal|crujiente|en tomate|escabeche|lonchas|ahumad|molde/; // otro producto, aunque empiece igual
  const words = (name) => normText(name).split(/ · |\(/)[0].replace(/[^a-z0-9ñ ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !SKIP.has(w)).map((w) => w.replace(/(?<=[aeiou])s$/, '').replace(/(?<=[lnrdj])es$/, ''));
  let pool = null, poolOf = null;
  function similarPhoto(f) {
    if (poolOf !== state.foods) { poolOf = state.foods; pool = state.foods.filter((x) => Number(x.photo_v)).map((x) => ({f: x, w: words(x.name), n: normText(x.name)})); }
    const w = words(f.name), n = normText(f.name);
    if (!w.length) return null;
    return pool.filter((c) => c.w[0] === w[0] && w.every((x) => c.w.includes(x)) && !(OTHER.test(c.n) && !OTHER.test(n)))
      .sort((a, b) => a.w.length - b.w.length || a.n.length - b.n.length)[0]?.f || null;
  }
  window.dppFoodPhoto = (t) => {
    const items = templateItems(t).filter((i) => !/^\s*(aceite|aove|miel|sal|agua|especias)\b/i.test(i.food_name)).sort((a, b) => b.protein - a.protein);
    const f = items.length ? foodById(items[0].food_id) : null; // only the main one: a hake recipe must not show a bag of crisps
    return !f ? null : Number(f.photo_v) ? f : similarPhoto(f);
  };

  function thumb(t) {
    const own = Number(t.photo_v), ff = own ? null : window.dppFoodPhoto(t);
    if (!own && !ff) return `<span class="thumb thumb-tpl thumb-none" aria-hidden="true">${esc(t.name.charAt(0))}</span>`;
    return `<img class="thumb thumb-tpl" src="${own ? photoUrl('templates', t) : photoUrl('foods', ff)}" alt="${own ? `Foto de ${esc(t.name)}` : ''}" width="56" height="56" loading="lazy">`;
  }

  function photoBlock(t) {
    const id = Number(t.id); const has = Number(t.photo_v) > 0;
    return `<div class="tpl-photo">${has ? `<img class="tpl-photo-img" src="${photoUrl('templates', t)}" alt="Foto de ${esc(t.name)}">` : ''}
      <div class="tpl-photo-actions"><button type="button" class="btn secondary" onclick="document.getElementById('tplPhotoIn').click()">${has ? 'Cambiar foto' : 'Añadir foto'}</button>${has ? `<button type="button" class="btn secondary" onclick="dppTplPhotoDelete(${id}, this)">Quitar foto</button>` : ''}</div>
      <input id="tplPhotoIn" type="file" accept="image/*" hidden onchange="dppTplPhotoUpload(${id}, this)"></div>`;
  }

  window.dppTplPhotoUpload = async (id, input) => {
    const file = input.files && input.files[0]; input.value = '';
    if (!file) return;
    if (file.size > maxBytes) { toast('La foto supera 8 MB'); return; }
    const form = new FormData(); form.append('photo', file);
    try { await apiForm(`/api/templates/${Number(id)}/photo`, form); toast('Foto guardada'); await load(); } catch (e) { toast(e.message || 'No se pudo subir la foto'); }
  };
  window.dppTplPhotoDelete = (id, btn) => busy(btn, async () => { await api(`/api/templates/${Number(id)}/photo`, {method: 'DELETE'}); toast('Foto quitada'); await load(); });

  /* Your own recipes can be changed; those of the catalogue cannot. */
  const ownActions = (t) => `<div class="own-tpl"><button type="button" class="text-btn" onclick="dppTplGrams(${Number(t.id)}, this)">Guardar estos gramos en la receta</button><button type="button" class="text-btn" onclick="dppTplName(${Number(t.id)})">Cambiar nombre</button><button type="button" class="text-btn danger" onclick="dppTplDelete(${Number(t.id)})">Borrar receta</button></div>`;
  const change = (id, body) => api(`/api/templates/${Number(id)}`, {method: 'PUT', body: JSON.stringify(body)});
  window.dppTplGrams = (id, btn) => busy(btn, async () => { await change(id, {items: cardItems(id)}); toast('Receta actualizada'); await load(); });
  window.dppTplName = (id) => {
    const t = state.templates.find((x) => Number(x.id) === Number(id));
    dppSheet('Cambiar nombre', `<div class="field"><label for="tplNewName">Nombre</label><input id="tplNewName" maxlength="80" value="${esc(t.name)}"></div><button class="btn block" type="button" onclick="dppTplRename(${Number(id)}, this)">Guardar</button>`);
    $('#tplNewName').focus();
  };
  window.dppTplRename = (id, btn) => busy(btn, async () => {
    const name = $('#tplNewName').value.trim(); if (!name) throw new Error('Escribe un nombre');
    await change(id, {name}); dppCloseSheet(); toast('Nombre cambiado'); await load();
  });
  window.dppTplDelete = (id) => { open = null; return remove(`/api/templates/${Number(id)}`, 'Receta borrada; las comidas apuntadas no cambian'); };

  const meta = (t) => { try { const p = JSON.parse(t.payload || '{}'); return {recipe: !!p.recipe, category: p.recipe ? (p.category || 'comida') : 'mine'}; } catch (e) { return {recipe: false, category: 'mine'}; } };

  function totals(t) {
    const items = templateItems(t);
    const sum = calcList(items);
    return {n: items.length, kcal: sum.kcal, protein: sum.protein};
  }

  function row(t, info) {
    const m = meta(t); const s = totals(t); const isOpen = open === Number(t.id);
    const line = window.dppRecipeLine(info);
    return `<div class="food-row tpl-row has-thumb" role="button" tabindex="0" aria-expanded="${isOpen}" onclick="dppToggleTpl(${Number(t.id)})" onkeydown="if(event.target===this&&(event.key==='Enter'||event.key===' ')){event.preventDefault();dppToggleTpl(${Number(t.id)})}">
        ${thumb(t)}<div><b>${esc(t.name)}</b><small>${esc(LABEL[m.category] || m.category)} · ${line ? esc(line) : `${s.n} ingrediente${s.n === 1 ? '' : 's'}`}${info.ok && m.recipe ? ' · Sana' : ''}</small></div>
        <span class="food-kcal">${Math.round(s.kcal)}<small>kcal</small></span><span class="food-prot">${Math.round(s.protein)}\u00a0g<small>prot</small></span></div>
      ${isOpen ? `<div class="tpl-open">${photoBlock(t)}${window.dppRecipePanel(info)}${templateCard(t)}${m.recipe ? '' : ownActions(t)}</div>` : ''}`;
  }

  const val = (id) => document.querySelector(id)?.value || '';
  /* The filters survive any redraw (reload, new photo, "Ver más", coming back to the tab). */
  const FILTERS = ['tplFilter', 'tplTime', 'tplDiff', 'tplHome', 'tplSort', 'tplSana', 'tplFits'];
  const kept = {}, wide = window.matchMedia('(min-width: 761px) and (min-height: 600px)');
  const filtersOn = () => Boolean(Number(kept.tplTime) || kept.tplDiff || kept.tplHome || kept.tplSana || kept.tplFits || (kept.tplSort && kept.tplSort !== 'rec'));
  const keep = () => FILTERS.forEach((id) => { const el = document.getElementById(id); if (el) kept[id] = el.type === 'checkbox' ? el.checked : el.value; });
  const restore = () => FILTERS.forEach((id) => { const el = document.getElementById(id); if (el && id in kept) { if (el.type === 'checkbox') el.checked = kept[id]; else el.value = kept[id]; } });
  const SORTS = {
    rec: (a, b) => (b.i.ok - a.i.ok) || (a.i.missing.length - b.i.missing.length) || (Boolean(b.t.photo_v) - Boolean(a.t.photo_v)) || (b.i.per100 - a.i.per100),
    fast: (a, b) => (a.i.mins || 999) - (b.i.mins || 999),
    prot: (a, b) => b.i.per100 - a.i.per100,
    kcal: (a, b) => a.i.kcal - b.i.kcal,
    often: (a, b) => (b.n - a.n) || SORTS.rec(a, b),
  };
  /* A meal logged from a recipe keeps its name: that tells how many times each one was made. */
  const timesMade = window.dppTimesMade = () => state.meals.reduce((made, m) => made.set(m.name, (made.get(m.name) || 0) + 1), new Map());
  /* What is left of today, to see only the recipes that fit in it. Without a target there is nothing to compare with. */
  const leftToday = window.dppLeftToday = () => { const d = window.dppDay(today()); return d.target ? Math.max(0, Math.round(d.target - d.kcal)) : null; };

  function renderList() {
    const box = document.querySelector('#tplList');
    if (!box) return;
    const q = val('#tplFilter').trim(); const maxMin = Number(val('#tplTime')); const diff = val('#tplDiff'); const home = val('#tplHome');
    const sana = !!document.querySelector('#tplSana')?.checked, fits = document.querySelector('#tplFits')?.checked ? leftToday() : null, made = timesMade();
    const list = state.templates.filter((t) => {
      if (cat !== 'all' && meta(t).category !== cat) return false;
      return !q || recipeMatches(q, t);
    }).map((t) => ({t, i: window.dppRecipeInfo(t, meta(t).category), n: made.get(t.name) || 0})).filter(({i}) => {
      if (maxMin && !(i.mins && i.mins <= maxMin)) return false;
      if (diff && i.diff !== diff) return false;
      if (home === 'all' && (i.missing.length || !i.total)) return false;
      if (home === 'near' && (i.missing.length > 2 || !i.total)) return false;
      if (fits !== null && Math.round(i.kcal) > fits) return false;
      return !sana || i.ok;
    }).sort(SORTS[val('#tplSort')] || SORTS.rec);
    const hint = document.querySelector('#tplCount'); if (hint) hint.textContent = list.length === state.templates.length ? `${list.length} recetas` : `${list.length} de ${state.templates.length}`;
    box.innerHTML = (list.slice(0, listLimit('tpls')).map(({t, i}) => row(t, i)).join('') || '<div class="empty"><p>Ninguna receta cumple todo eso.</p><button type="button" class="btn secondary" onclick="dppTplReset()">Quitar la búsqueda y los filtros</button><p>Tus comidas habituales se guardan desde Apuntar con «Guardar como receta».</p></div>') + moreButton('tpls', list.length);
  }

  window.dppToggleTpl = (id) => { open = open === Number(id) ? null : Number(id); renderList(); };
  window.dppTplCat = (c) => { cat = c; open = null; renderTemplates(); };
  window.dppTplFilter = () => { keep(); open = null; renderList(); };

  window.dppTplReset = () => { FILTERS.forEach((id) => { delete kept[id]; }); cat = 'all'; open = null; renderTemplates(); $('#tplFilter').focus(); };

  window.renderTemplates = function () {
    const left = leftToday();
    $('#view').innerHTML = `<div class="food-search"><input id="tplFilter" type="search" placeholder="Plato o ingredientes: arroz pollo…" aria-label="Buscar receta" oninput="dppTplFilter()"></div>
      <div class="chips food-kinds" role="group" aria-label="Tipo">${CATS.map(([k, l]) => `<button type="button" class="chip${cat === k ? ' active' : ''}" aria-pressed="${cat === k}" onclick="dppTplCat('${k}')">${l}</button>`).join('')}</div>
      <details class="tpl-more"${wide.matches || filtersOn() ? ' open' : ''}><summary><span id="tplCount"></span><i>Filtrar y ordenar</i></summary>
      <div class="tpl-filters" role="group" aria-label="Filtros">
        <label>Tiempo<select id="tplTime" onchange="dppTplFilter()"><option value="0">Cualquiera</option><option value="15">Hasta 15 min</option><option value="30">Hasta 30 min</option><option value="45">Hasta 45 min</option></select></label>
        <label>Dificultad<select id="tplDiff" onchange="dppTplFilter()"><option value="">Todas</option><option value="fácil">Fácil</option><option value="media">Media</option></select></label>
        <label>En casa<select id="tplHome" onchange="dppTplFilter()"><option value="">Da igual</option><option value="all">Tengo todo</option><option value="near">Me faltan 1 o 2</option></select></label>
        <label>Ordenar<select id="tplSort" onchange="dppTplFilter()"><option value="rec">Recomendadas</option><option value="often">Las que más haces</option><option value="fast">Más rápidas</option><option value="prot">Más proteína por kcal</option><option value="kcal">Menos kcal</option></select></label>
        <label class="tpl-check"><input type="checkbox" id="tplSana" onchange="dppTplFilter()"> Solo sanas</label>
        ${left === null ? '' : `<label class="tpl-check"><input type="checkbox" id="tplFits" onchange="dppTplFilter()"> Caben en lo que te queda hoy (${fmt(left)}\u00a0kcal)</label>`}
      </div>
      <p class="muted page-hint">«En casa» usa tu Despensa y los alimentos marcados como comprados; la sal, el agua y las especias cuentan siempre. Toca una receta para ver por qué es o no es sana.</p></details>
      <div id="tplList" class="food-rows"></div>`;
    restore();
    renderList();
    window.dppLoadPantryNames().then(() => { if (document.querySelector('#tplList')) renderList(); });
  };
})();
