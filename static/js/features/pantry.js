/*
 * "Despensa": what is at home, grouped, with one tap for "Hay / Poco / No". Every change saves itself;
 * without connection it stays on screen and is sent when the network is back.
 */
(function () {
  'use strict';

  const ENDPOINT = '/api/pantry/v2';
  const COMMON = ['Pollo', 'Atún', 'Huevos', 'Jamón cocido', 'Queso light', 'Yogur proteico', 'Batido proteico', 'Judías verdes', 'Brócoli', 'Arroz', 'Pasta', 'Patata', 'Plátano'];
  const COMMON_CATEGORY = {Pollo: 'protein', 'Jamón cocido': 'protein', 'Queso light': 'dairy', 'Batido proteico': 'protein_drink'};
  const CATEGORIES = {protein: 'Carne, pescado y huevos', protein_drink: 'Batidos', protein_fat: 'Proteína con grasa', vegetable: 'Verdura', fruit: 'Fruta', carb: 'Pan, arroz y pasta', dairy: 'Lácteos', sweet: 'Dulces', drink: 'Bebidas', other: 'Otros'};
  const USES = {prefer: 'Proponer antes', normal: 'Normal', secondary: 'De vez en cuando', avoid: 'No proponer'};
  const STOCK = [['ok', 'Hay'], ['low', 'Poco'], ['out', 'No']];
  const FILTERS = [['all', 'Todo'], ['ok', 'Hay'], ['low', 'Queda poco'], ['out', 'No hay']];

  let items = [], filter = 'all', dirty = false, timer = 0, sending = null;
  let loaded = false, changes = 0; // the whole list is sent: nothing can be saved before it has been read

  const stockOf = (i) => (!i.available || i.stock === 'out' ? 'out' : i.stock === 'low' ? 'low' : 'ok');
  const setStock = (i, stock) => { i.stock = stock; i.available = stock !== 'out'; };
  const typed = () => (document.querySelector('#pantryName')?.value || '').trim();
  const named = (name) => items.find((i) => normText(i.name) === normText(name));
  const byId = (id) => items.find((i) => i.id === id);

  /* One request at a time; what changes meanwhile goes in the next one. */
  async function save() {
    clearTimeout(timer);
    if (sending) return sending.then(() => dirty && save());
    dirty = false;
    sending = api(ENDPOINT, {method: 'POST', body: JSON.stringify({items})});
    try {
      await sending;
      window.dppLoadPantryNames?.(true); // recipes and the shopping list look at what is at home
    } catch (e) { dirty = true; toast(`La despensa no se ha guardado: ${e.message}`); } finally { sending = null; }
  }
  function changed() { dirty = true; changes += 1; clearTimeout(timer); timer = setTimeout(() => save().catch(() => {}), 600); draw(); }
  window.addEventListener('online', () => { if (dirty) save().catch(() => {}); else refresh(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); }); // changed on another device
  window.addEventListener('pagehide', () => { if (dirty && !sending) save().catch(() => {}); });

  function row(i) {
    const s = stockOf(i);
    const note = [i.priority && i.priority !== 'normal' ? USES[i.priority] : '', i.notes].filter(Boolean).join('\u00a0· ');
    return `<li class="pantry-row${s === 'out' ? ' out' : ''}"><button type="button" class="pantry-name" data-edit="${esc(i.id)}"><b>${esc(i.name)}</b>${note ? `<small>${esc(note)}</small>` : ''}</button>
      <span class="pantry-stock" role="group" aria-label="${esc(i.name)}">${STOCK.map(([k, label]) => `<button type="button" class="${k}" data-stock="${k}" data-id="${esc(i.id)}" aria-pressed="${k === s}">${label}</button>`).join('')}</span></li>`;
  }

  function draw() {
    const list = document.querySelector('#pantryList');
    if (!list) return;
    const q = normText(typed());
    const seen = items.filter((i) => (q ? matches(q, i.name, i.notes || '') : filter === 'all' || stockOf(i) === filter));
    const groups = Object.entries(CATEGORIES).map(([id, label]) => [label, seen.filter((i) => (CATEGORIES[i.category] ? i.category : 'other') === id).sort((a, b) => a.name.localeCompare(b.name, 'es'))]).filter(([, l]) => l.length);
    list.innerHTML = groups.map(([label, l]) => `<h3>${label}</h3><ul>${l.map(row).join('')}</ul>`).join('')
      || `<p class="muted pantry-none">${q ? `«${esc(typed())}» no está en tu despensa. Pulsa «Añadir».` : items.length ? 'Nada en esta lista.' : 'Apunta lo que tienes en casa: las recetas y el menú contarán con ello.'}</p>`;
    document.querySelector('#pantryFilters').innerHTML = FILTERS.map(([id, label]) => `<button type="button" class="chip${id === filter ? ' active' : ''}" aria-pressed="${id === filter}" data-filter="${id}">${label} ${id === 'all' ? items.length : items.filter((i) => stockOf(i) === id).length}</button>`).join('');
    const missing = COMMON.filter((name) => !named(name));
    document.querySelector('#pantryCommon').innerHTML = q || !missing.length ? '' : `<h3>Lo habitual que no tienes apuntado</h3><div class="chips">${missing.map((name) => `<button type="button" class="chip" data-add="${esc(name)}">+ ${esc(name)}</button>`).join('')}</div>`;
  }

  function add(name) {
    if (!name) return document.querySelector('#pantryName')?.focus();
    if (!loaded) return toast('La despensa aún se está cargando: prueba en un momento');
    const old = named(name);
    if (old) setStock(old, 'ok');
    else items.push({id: `new-${newClientId()}`, name, available: true, stock: 'ok', category: COMMON_CATEGORY[name] || window.DPPMenu.pantryCategory(name), priority: 'normal', notes: ''});
    const input = document.querySelector('#pantryName');
    if (input) input.value = '';
    changed();
    toast(old ? `${old.name}: hay` : `${name}, añadido`);
  }

  function edit(id) {
    const i = byId(id);
    if (!i) return;
    // Another device may have changed the list while this sheet was open: work on the item that is in it now.
    const now = () => byId(id) || named(i.name) || i;
    const options = (all, value) => Object.entries(all).map(([k, label]) => `<option value="${k}"${k === value ? ' selected' : ''}>${label}</option>`).join('');
    const d = dppSheet('Editar', `<form><div class="field"><label for="pantryEditName">Nombre</label><input id="pantryEditName" value="${esc(i.name)}" maxlength="120" required></div>
      <div class="field"><label for="pantryEditCategory">Grupo</label><select id="pantryEditCategory">${options(CATEGORIES, CATEGORIES[i.category] ? i.category : 'other')}</select></div>
      <div class="field"><label for="pantryEditUse">En las propuestas</label><select id="pantryEditUse">${options(USES, USES[i.priority] ? i.priority : 'normal')}</select></div>
      <div class="field"><label for="pantryEditNotes">Nota</label><input id="pantryEditNotes" value="${esc(i.notes || '')}" maxlength="500" placeholder="Ej. congelado, medir en seco"></div>
      <button class="btn block">Guardar</button><button type="button" class="text-btn danger">Borrar de la despensa</button></form>`);
    const val = (sel) => d.querySelector(sel).value.trim();
    d.querySelector('form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const it = now(), other = named(val('#pantryEditName'));
      if (!val('#pantryEditName') || (other && other !== it)) return toast(other ? `Ya tienes «${other.name}»` : 'Escribe un nombre');
      Object.assign(it, {name: val('#pantryEditName'), category: val('#pantryEditCategory'), priority: val('#pantryEditUse'), notes: val('#pantryEditNotes')});
      if (!items.includes(it)) items.push(it);
      dppCloseSheet(); changed();
    });
    d.querySelector('.danger').addEventListener('click', () => {
      const it = now(); items = items.filter((x) => x !== it);
      dppCloseSheet(); changed();
      toast(`${i.name}, borrado`, false, ['Deshacer', () => { items.push(it); changed(); }]);
    });
  }

  async function refresh() {
    if (page !== 'pantry') return;
    try {
      const at = changes;
      if (!dirty && !sending) { const got = (await api(ENDPOINT)).pantry.items || []; if (at === changes) items = got; loaded = true; }
      if (page === 'pantry') draw();
    } catch (e) { if (page === 'pantry' && !loaded) $('#pantryList').innerHTML = `<p class="muted">No pude leer la despensa: ${esc(e.message)}</p>`; }
  }

  async function renderPantry() {
    setTitle('Despensa');
    $('#view').innerHTML = `<form class="pantry-add"><input id="pantryName" aria-label="Buscar o añadir a la despensa" placeholder="Buscar o añadir: pollo, yogur…" autocomplete="off" maxlength="120" enterkeyhint="done"><button class="btn">Añadir</button></form>
      <div id="pantryFilters" class="chips food-kinds" role="group" aria-label="Ver"></div><div id="pantryList"><p class="muted">Cargando…</p></div><div id="pantryCommon"></div>
      <p class="muted page-hint">Se guarda solo. Toca un nombre para cambiar el grupo, la nota o borrarlo.</p>`;
    $('.pantry-add').addEventListener('submit', (ev) => { ev.preventDefault(); add(typed()); });
    $('#pantryName').addEventListener('input', () => { if (loaded) draw(); });
    if (loaded) draw();
    await refresh();
  }

  document.addEventListener('click', (ev) => {
    const b = page === 'pantry' && ev.target.closest?.('#view button');
    if (!b) return;
    if (b.dataset.stock) { const it = byId(b.dataset.id); if (!it) return draw(); setStock(it, b.dataset.stock); changed(); document.querySelector(`[data-id="${CSS.escape(b.dataset.id)}"][data-stock="${b.dataset.stock}"]`)?.focus({preventScroll: true}); }
    else if (b.dataset.edit) edit(b.dataset.edit);
    else if (b.dataset.add) add(b.dataset.add);
    else if (b.dataset.filter) { filter = b.dataset.filter; draw(); }
  });

  window.DPP.registerPage({id: 'pantry', render: renderPantry});
})();
