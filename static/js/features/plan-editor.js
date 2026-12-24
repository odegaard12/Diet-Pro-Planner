/* Menú: the weekly meal plan. Reading first (today on top); each day is edited on its own sheet. Stored through POST /api/plans. */
(function () {
  'use strict';

  const MEALS = [['breakfast', 'Desayuno'], ['lunch', 'Comida'], ['snack', 'Merienda'], ['dinner', 'Cena']];
  const WEEK = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const BASE = {breakfast: 'Tostada, café y yogur proteico.', lunch: 'Proteína, verdura e hidrato pesado en seco. 5 g de aceite.', snack: 'Fruta o yogur proteico.', dinner: 'Proteína y verdura. Aceite medido.', target: '', status: 'borrador'};

  function normalize(p) {
    const text = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
    const days = Array.isArray(p?.days) ? p.days.filter((d) => d && typeof d === 'object') : [];
    return {...p, name: text(p?.name) || 'Menú semanal', notes: text(p?.notes),
      days: days.map((d) => ({...d, day: text(d.day), target: text(d.target), status: text(d.status) || 'borrador', ...Object.fromEntries(MEALS.map(([k]) => [k, text(d[k])]))}))};
  }
  function current() {
    try { return normalize(JSON.parse(state.plans[0].payload)); } catch (e) { return normalize({}); }
  }
  const weekday = (n) => WEEK[(n + 7) % 7];
  const isDay = (d, n) => normText(d.day).startsWith(normText(weekday(n)));

  /* Today first, then the following days; days that are not named after a weekday keep their order at the end. */
  function ordered(days) {
    const now = (new Date().getDay() + 6) % 7;
    const rank = (d) => { const i = WEEK.findIndex((_, k) => isDay(d, now + k)); return i < 0 ? 7 : i; };
    return days.map((d, i) => ({d, i, r: rank(d)})).sort((a, b) => a.r - b.r || a.i - b.i);
  }

  const save = (p, msg, action) => api('/api/plans', {method: 'POST', body: JSON.stringify({payload: p})}).then(async () => { dppCloseSheet(); toast(msg, false, action); await load(); });

  window.renderPlan = function () {
    const p = current();
    const days = ordered(p.days).map(({d, i, r}) => `<section class="menu-day"><header><h3>${esc(d.day || `Día ${i + 1}`)}${r === 0 ? ' <small>hoy</small>' : ''}</h3><button class="btn small secondary" type="button" aria-label="Editar ${esc(d.day || 'día')}" onclick="planEditDay(${i})">Editar</button></header>
      <dl>${MEALS.map(([k, l]) => `<dt>${l}</dt><dd>${d[k].trim() ? esc(d[k]) : '<span class="muted">—</span>'}</dd>`).join('')}${d.target.trim() ? `<dt>Objetivo</dt><dd>${esc(d.target)}</dd>` : ''}</dl></section>`).join('');
    $('#view').innerHTML = `<div class="page-bar"><p><b>${esc(p.name)}</b>${p.notes ? `<br>${esc(p.notes)}` : ''}</p><button class="btn" type="button" onclick="planEditDay(-1)">+ Día</button></div>
      ${days || '<div class="empty">Aún no hay menú. Añade un día o rellena la semana con un menú base.</div>'}
      <details class="card plan-more"><summary>Más opciones</summary>
        <div class="row"><div class="field span-5"><label>Nombre del menú</label><input id="planName" value="${esc(p.name)}"></div><div class="field span-7"><label>Notas</label><input id="planNotes" value="${esc(p.notes)}"></div></div>
        <div class="btn-row"><button class="btn secondary" type="button" onclick="planSaveInfo(this)">Guardar nombre y notas</button>${p.days.length < 7 ? '<button class="btn secondary" type="button" onclick="planFillWeek(this)">Rellenar los días que faltan</button>' : ''}<button class="btn secondary" type="button" onclick="planCopy()">Copiar menú (JSON)</button></div>
        <div class="field"><label>Importar un menú (JSON)</label><textarea id="planRaw" rows="3" placeholder='{"name":"Semana...","days":[...]}'></textarea></div>
        <button class="btn secondary" type="button" onclick="planImport(this)">Importar</button></details>`;
  };

  window.planEditDay = function (i) {
    const p = current(), used = (n) => p.days.some((d) => isDay(d, n));
    const free = WEEK.findIndex((_, n) => !used(n));
    const d = p.days[i] || {day: free < 0 ? '' : WEEK[free], breakfast: '', lunch: '', snack: '', dinner: '', target: ''};
    dppSheet(i < 0 ? 'Añadir día' : 'Editar día', `<div class="field"><label>Día</label><input id="pdDay" value="${esc(d.day)}"></div>
      ${MEALS.map(([k, l]) => `<div class="field"><label>${l}</label><textarea id="pd_${k}" rows="2">${esc(d[k])}</textarea></div>`).join('')}
      <div class="field"><label>Objetivo del día</label><input id="pdTarget" value="${esc(d.target)}"></div>
      <div class="btn-row"><button class="btn" type="button" onclick="planSaveDay(${i}, this)">Guardar día</button>${i < 0 ? '' : `<button class="btn danger" type="button" onclick="planDeleteDay(${i}, this)">Borrar día</button>`}</div>`);
  };
  window.planSaveDay = (i, btn) => busy(btn, async () => {
    const p = current(), name = $('#pdDay').value.trim();
    if (!name) throw new Error('Pon el nombre del día');
    const d = {...(p.days[i] || {status: 'planificado'}), day: name, target: $('#pdTarget').value, ...Object.fromEntries(MEALS.map(([k]) => [k, $(`#pd_${k}`).value]))};
    if (i < 0) p.days.push(d); else p.days[i] = d;
    await save(p, 'Día guardado');
  });
  window.planDeleteDay = (i, btn) => busy(btn, () => {
    const p = current(), [gone] = p.days.splice(i, 1);
    return save(p, 'Día borrado', ['Deshacer', () => busy(null, () => { const now = current(); now.days.splice(i, 0, gone); return save(now, 'Recuperado'); })]);
  });
  window.planSaveInfo = (btn) => busy(btn, () => save({...current(), name: $('#planName').value.trim() || 'Menú semanal', notes: $('#planNotes').value}, 'Menú guardado'));
  window.planFillWeek = (btn) => busy(btn, async () => {
    const p = current();
    WEEK.forEach((day, n) => { if (p.days.length < 7 && !p.days.some((d) => isDay(d, n))) p.days.push({...BASE, day}); });
    await save(p, 'Días añadidos: edítalos a tu gusto');
  });
  window.planCopy = () => {
    const raw = JSON.stringify(current(), null, 2);
    $('#planRaw').value = raw;
    const copied = navigator.clipboard?.writeText(raw) || Promise.reject(new Error('sin portapapeles'));
    copied.then(() => toast('Menú copiado')).catch(() => toast('Cópialo del cuadro de abajo'));
  };
  window.planImport = (btn) => busy(btn, async () => {
    const raw = $('#planRaw').value.trim();
    if (!raw) throw new Error('Pega antes el menú');
    if (current().days.length && !confirm('¿Sustituir el menú actual por el importado?')) return;
    await api('/api/plans', {method: 'POST', body: JSON.stringify({raw})}); toast('Menú importado'); await load();
  });
})();
