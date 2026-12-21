/* Plantillas y recetas (v0.7.0): search + filters + compact rows; tapping a row opens the usual card to change grams. */
(function () {
  'use strict';

  const CATS = [['all', 'Todas'], ['mine', 'Mis plantillas'], ['desayuno', 'Desayuno'], ['comida', 'Comida'], ['cena', 'Cena'], ['merienda', 'Merienda'], ['postre', 'Postre'], ['deporte', 'Deporte']];
  const LABEL = Object.fromEntries(CATS);
  let cat = 'all';
  let open = null;
  const GLYPH = {mine: 'Mía', desayuno: 'Des', comida: 'Com', cena: 'Cen', merienda: 'Mer', postre: 'Pos', deporte: 'Dep'};
  const maxBytes = 8 * 1024 * 1024;

  /* Sin foto propia, la plantilla enseña la del ingrediente principal que sí tenga (el de más proteína): mejor eso que una sigla. */
  function foodPhoto(t) {
    try {
      const items = (JSON.parse(t.payload || '{}').items || []).map((it) => {
        const f = state.foods.find((x) => x.name === it.food);
        return f && Number(f.photo_v) ? {f, p: Number(f.protein || 0) * Number(it.grams || 0) / 100} : null;
      }).filter(Boolean).sort((a, b) => b.p - a.p);
      return items.length ? items[0].f : null;
    } catch (e) { return null; }
  }

  function thumb(t, m) {
    const ff = Number(t.photo_v) ? null : foodPhoto(t);
    if (ff) return `<img class="thumb thumb-tpl" src="${photoUrl('foods', ff)}" alt="" width="56" height="56" loading="lazy">`;
    return Number(t.photo_v)
      ? `<img class="thumb thumb-tpl" src="${photoUrl('templates', t)}" alt="Foto de ${esc(t.name)}" width="56" height="56" loading="lazy">`
      : `<span class="thumb thumb-tpl thumb-cat cat-${esc(m.category)}" aria-hidden="true">${esc(GLYPH[m.category] || 'Rec')}</span>`;
  }

  function photoBlock(t) {
    const id = Number(t.id); const has = Number(t.photo_v) > 0;
    return `<div class="tpl-photo">${has ? `<img class="tpl-photo-img" src="${photoUrl('templates', t)}" alt="Foto de ${esc(t.name)}">` : ''}
      <div class="tpl-photo-actions"><button type="button" class="btn secondary" onclick="document.getElementById('tplPhotoIn').click()">${has ? 'Cambiar foto' : 'Añadir foto'}</button>${has ? `<button type="button" class="btn secondary" onclick="dppTplPhotoDelete(${id}, this)">Quitar foto</button>` : ''}</div>
      <input id="tplPhotoIn" type="file" accept="image/*" capture="environment" hidden onchange="dppTplPhotoUpload(${id}, this)"></div>`;
  }

  window.dppTplPhotoUpload = async (id, input) => {
    const file = input.files && input.files[0]; input.value = '';
    if (!file) return;
    if (file.size > maxBytes) { toast('La foto supera 8 MB'); return; }
    const form = new FormData(); form.append('photo', file);
    try { await apiForm(`/api/templates/${Number(id)}/photo`, form); toast('Foto guardada'); await load(); } catch (e) { toast(e.message || 'No se pudo subir la foto'); }
  };
  window.dppTplPhotoDelete = (id, btn) => busy(btn, async () => { await api(`/api/templates/${Number(id)}/photo`, {method: 'DELETE'}); toast('Foto quitada'); await load(); });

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
        ${thumb(t, m)}<div><b>${esc(t.name)}</b><small>${esc(LABEL[m.category] || m.category)} · ${line ? esc(line) : `${s.n} ingrediente${s.n === 1 ? '' : 's'}`}${info.ok && m.recipe ? ' · <span class="rv-chip">Sana</span>' : ''}</small></div>
        <span class="food-kcal">${Math.round(s.kcal)}<small>kcal</small></span><span class="food-prot">${Math.round(s.protein)} g<small>prot</small></span></div>
      ${isOpen ? `<div class="tpl-open">${photoBlock(t)}${window.dppRecipePanel(info)}${templateCard(t)}</div>` : ''}`;
  }

  const val = (id) => document.querySelector(id)?.value || '';
  const SORTS = {
    rec: (a, b) => (b.i.ok - a.i.ok) || (a.i.missing.length - b.i.missing.length) || (b.i.per100 - a.i.per100),
    fast: (a, b) => (a.i.mins || 999) - (b.i.mins || 999),
    prot: (a, b) => b.i.per100 - a.i.per100,
    kcal: (a, b) => a.i.kcal - b.i.kcal,
  };

  function renderList() {
    const box = document.querySelector('#tplList');
    if (!box) return;
    const q = normText(val('#tplFilter')); const maxMin = Number(val('#tplTime')); const diff = val('#tplDiff'); const home = val('#tplHome');
    const sana = !!document.querySelector('#tplSana')?.checked;
    const list = state.templates.filter((t) => {
      if (cat !== 'all' && meta(t).category !== cat) return false;
      return !q || normText(t.name).includes(q) || normText(t.notes).includes(q);
    }).map((t) => ({t, i: window.dppRecipeInfo(t, meta(t).category)})).filter(({i}) => {
      if (maxMin && !(i.mins && i.mins <= maxMin)) return false;
      if (diff && i.diff !== diff) return false;
      if (home === 'all' && (i.missing.length || !i.total)) return false;
      if (home === 'near' && (i.missing.length > 2 || !i.total)) return false;
      return !sana || i.ok;
    }).sort(SORTS[val('#tplSort')] || SORTS.rec);
    const hint = document.querySelector('#tplCount'); if (hint) hint.textContent = `${list.length} de ${state.templates.length} plantillas`;
    box.innerHTML = (list.slice(0, listLimit('tpls')).map(({t, i}) => row(t, i)).join('') || '<div class="empty">Nada con ese filtro. Prueba a quitar alguno, o guarda tus comidas habituales desde Registrar con «Guardar como plantilla».</div>') + moreButton('tpls', list.length);
  }

  window.dppToggleTpl = (id) => { open = open === Number(id) ? null : Number(id); renderList(); };
  window.dppTplCat = (c) => { cat = c; open = null; renderTemplates(); };
  window.dppTplFilter = () => { open = null; renderList(); };

  window.renderTemplates = function () {
    const recipes = state.templates.filter((t) => meta(t).recipe).length;
    $('#view').innerHTML = `<div class="food-search"><input id="tplFilter" type="search" placeholder="Buscar receta: pollo, avena, tortilla…" aria-label="Buscar plantilla o receta" oninput="dppTplFilter()"></div>
      <div class="chips food-kinds" role="group" aria-label="Tipo">${CATS.map(([k, l]) => `<button type="button" class="chip${cat === k ? ' active' : ''}" aria-pressed="${cat === k}" onclick="dppTplCat('${k}')">${l}</button>`).join('')}</div>
      <div class="tpl-filters" role="group" aria-label="Filtros">
        <label>Tiempo<select id="tplTime" onchange="dppTplFilter()"><option value="0">Cualquiera</option><option value="15">Hasta 15 min</option><option value="30">Hasta 30 min</option><option value="45">Hasta 45 min</option></select></label>
        <label>Dificultad<select id="tplDiff" onchange="dppTplFilter()"><option value="">Todas</option><option value="fácil">Fácil</option><option value="media">Media</option></select></label>
        <label>En casa<select id="tplHome" onchange="dppTplFilter()"><option value="">Da igual</option><option value="all">Tengo todo</option><option value="near">Me faltan 1 o 2</option></select></label>
        <label>Ordenar<select id="tplSort" onchange="dppTplFilter()"><option value="rec">Recomendadas</option><option value="fast">Más rápidas</option><option value="prot">Más proteína por kcal</option><option value="kcal">Menos kcal</option></select></label>
        <label class="tpl-check"><input type="checkbox" id="tplSana" onchange="dppTplFilter()"> Solo sanas</label>
      </div>
      <p class="muted page-hint"><span id="tplCount">${state.templates.length} plantillas</span> (${recipes} recetas). «En casa» usa tu Despensa y los alimentos marcados como comprados; la sal, el agua y las especias cuentan siempre. Toca una receta para ver por qué es o no es sana.</p>
      <div id="tplList" class="food-rows"></div>`;
    renderList();
    window.dppLoadPantryNames().then(() => { if (document.querySelector('#tplList')) renderList(); });
  };

  /* Registrar: the template picker groups my templates and the recipes by type. */
  window.templateOptions = function () {
    const groups = new Map(CATS.slice(1).map(([k, l]) => [k, {label: l, items: []}]));
    state.templates.forEach((t) => groups.get(meta(t).category)?.items.push(t));
    return [...groups.values()].filter((g) => g.items.length).map((g) =>
      `<optgroup label="${esc(g.label)}">${g.items.map((t) => `<option value="${Number(t.id)}">${esc(t.name)}</option>`).join('')}</optgroup>`).join('');
  };
})();
