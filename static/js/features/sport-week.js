/* Semana: what was planned against what was really done, one row per day. Replaces activity-plan-v020.js (same API). */
(function () {
  'use strict';

  const {addDays, mondayOf, weekLabel} = window.DPPWeek;
  const SPORTS = {'Pádel': 90, 'Carrera': 45, 'Fuerza': 60, 'Funcional': 50, 'Movilidad + Core': 35, 'Bici': 90, 'Caminata': 45, 'Otro': 45};
  const EFFORT = {easy: 'Suave', moderate: 'Moderada', hard: 'Alta', recovery: 'Recuperación'};
  const STATUS = {missed: 'Sin hacer', pending: 'Pendiente', upcoming: '—', skipped: 'Omitido', cancelled: 'Cancelado'};
  let monday = mondayOf(today());
  let data = null;

  const facts = (x, kcal) => [window.DPPWorkout.dur(x.minutes), Number(x.distance_km) > 0 ? `${fmt(x.distance_km)}\u00a0km` : '', Number(kcal) > 0 ? `${fmt(Math.round(kcal))}\u00a0kcal` : ''].filter(Boolean).join('\u00a0· ');
  const doneCell = (w) => `<span><b>${esc(window.DPPWorkout.kind(w.name))}</b><small>${facts(w, w.kcal)}</small></span>`;

  function planRow(p, label) {
    const id = Number(p.id), off = p.manual_status === 'skipped' || p.manual_status === 'cancelled';
    const done = p.matched_workout ? doneCell(p.matched_workout) : `<span class="${p.status === 'missed' ? 'warn' : 'muted'}">${esc(STATUS[p.status] ?? '')}</span>`;
    return `<details class="t-row"><summary><span class="t-day">${label}</span><span><b>${esc(p.title)}</b><small>${p.time ? esc(p.time) + ' · ' : ''}${facts(p, p.target_kcal)}</small></span>${done}</summary>
      <div class="t-more"><p>Intensidad ${esc((EFFORT[p.intensity] || 'Moderada').toLowerCase())}${p.notes ? ' · ' + esc(p.notes) : ''}</p>
        ${off || p.matched_workout || p.date > today() ? '' : `<button class="btn small" type="button" onclick="activityPlanDone(${id})">Ya lo hice</button>`}
        <button class="btn small secondary" type="button" onclick="activityPlanForm({id: ${id}})">Editar</button>
        ${off ? `<button class="btn small secondary" type="button" onclick="activityPlanSetStatus(${id}, 'planned', this)">Recuperar</button>` : p.matched_workout ? '' : `<button class="btn small secondary" type="button" onclick="activityPlanSetStatus(${id}, 'skipped', this)">Omitir</button>`}
        <button class="btn small danger" type="button" onclick="activityPlanDelete(${id})">Borrar</button></div></details>`;
  }

  function dayRows(iso) {
    const name = new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', {weekday: 'short', day: 'numeric'});
    let label = `<b>${esc(name)}</b>${iso === today() ? '<small>hoy</small>' : ''}`;
    const once = () => { const l = label; label = ''; return l; }; // the day is written only on its first row
    const plans = (data.plans || []).filter((p) => p.date === iso).map((p) => planRow(p, once()));
    const extras = (data.extra_workouts || []).filter((w) => w.date === iso).map((w) => `<div class="t-row"><div class="t-line"><span class="t-day">${once()}</span><span class="muted">—</span>${doneCell(w)}</div></div>`);
    const none = plans.length + extras.length ? '' : `<button class="t-row t-line" type="button" aria-label="Planificar el ${esc(name)}" onclick="activityPlanForm({date: '${iso}'})"><span class="t-day">${once()}</span><span class="muted">—</span><span class="muted">—</span></button>`;
    return `<section class="${iso === today() ? 'is-today' : ''}">${plans.join('')}${extras.join('')}${none}</section>`;
  }

  /* The same activities seven days later, without the cancelled ones or the days already gone. */
  const nextWeek = (plans) => plans.filter((p) => p.manual_status !== 'cancelled' && addDays(p.date, 7) >= today()).map(({date, time, title, sport_type, minutes, distance_km, target_kcal, intensity, notes}) => ({date: addDays(date, 7), time, title, sport_type, minutes, distance_km, target_kcal, intensity, notes}));
  window.dppNextWeek = nextWeek;

  /* An empty week that is not over offers to repeat the one before it, when that one had something. */
  async function offerRepeat() {
    const from = monday, box = document.querySelector('#weekRepeat');
    if (!box) return;
    box.innerHTML = '';
    if ((data.plans || []).length || from < mondayOf(today())) return;
    const r = await api(`/api/activity-plan?from=${addDays(from, -7)}&to=${addDays(from, -1)}`).catch(() => null);
    const plans = nextWeek(r?.plans || []);
    if (from !== monday || !plans.length || !box.isConnected) return;
    box.innerHTML = `<button class="btn secondary" type="button">Repetir la semana anterior (${plans.length} ${plans.length === 1 ? 'actividad' : 'actividades'})</button>`;
    box.firstChild.onclick = (e) => busy(e.currentTarget, async () => {
      try { for (const p of plans) await api('/api/activity-plan', {method: 'POST', body: JSON.stringify(p)}); toast('Semana planificada'); } finally { await loadWeek(); }
    });
  }

  function draw() {
    const box = document.querySelector('#weekTable');
    if (!box || !data) return;
    const s = data.summary || {};
    const line = [s.planned ? `${(s.completed || 0) + (s.changed || 0)} de ${s.planned} hechos` : 'Nada planificado', s.missed ? `${s.missed} sin hacer` : '', s.real_minutes ? window.DPPWorkout.dur(s.real_minutes) : '', s.real_kcal ? `${fmt(Math.round(s.real_kcal))}\u00a0kcal` : ''].filter(Boolean).join('\u00a0· ');
    document.querySelector('#weekSummary').textContent = line;
    box.innerHTML = `<div class="t-head" aria-hidden="true"><span>Día</span><span>Previsto</span><span>Hecho</span></div>${Array.from({length: 7}, (_, i) => dayRows(addDays(monday, i))).join('')}`;
  }

  async function loadWeek() {
    const from = monday;
    try {
      const r = await api(`/api/activity-plan?from=${from}&to=${addDays(from, 6)}`);
      if (from !== monday) return; // a faster tap already asked for another week
      data = r; draw(); offerRepeat();
    } catch (e) {
      if (from !== monday) return;
      const box = document.querySelector('#weekTable');
      if (box) box.innerHTML = `<div class="empty">No se pudo cargar la semana: ${esc(e.message)}</div>`;
    }
  }

  function renderWeekPage() {
    const now = monday === mondayOf(today());
    $('#view').innerHTML = `<div class="page-bar"><div class="week-nav"><button class="btn secondary" type="button" aria-label="Semana anterior" onclick="activityPlanMoveWeek(-1)">‹</button><b>${esc(weekLabel(monday))}</b><button class="btn secondary" type="button" aria-label="Semana siguiente" onclick="activityPlanMoveWeek(1)">›</button>${now ? '' : '<button class="btn secondary" type="button" onclick="activityPlanMoveWeek(0)">Hoy</button>'}</div>
      <button class="btn" type="button" onclick="activityPlanForm()">+ Añadir</button></div>
      <p id="weekSummary" class="page-sum">&nbsp;</p><div id="weekTable" class="t-table t-weekplan"><div class="empty">Cargando…</div></div>
      <p id="weekRepeat" class="page-hint"></p>
      <p class="muted page-hint">Lo hecho sale de Strava o de los entrenos que apuntas a mano. Toca un día vacío para planificarlo.</p>`;
    loadWeek();
  }

  window.activityPlanMoveWeek = (n) => { monday = n ? addDays(monday, n * 7) : mondayOf(today()); renderWeekPage(); };

  window.activityPlanSport = (sel) => {
    const title = $('#apTitle'), min = $('#apMinutes');
    if (!title.value.trim() || SPORTS[title.value.trim()]) title.value = sel.value === 'Otro' ? '' : sel.value;
    if (!min.dataset.touched) min.value = SPORTS[sel.value];
  };

  window.activityPlanForm = function ({id, date} = {}) {
    const p = id ? (data?.plans || []).find((x) => Number(x.id) === Number(id)) : null;
    const inWeek = today() >= monday && today() <= addDays(monday, 6);
    const v = p || {date: date || (inWeek ? today() : monday), time: '19:00', sport_type: 'Pádel', title: 'Pádel', minutes: 90, intensity: 'moderate'};
    const sport = SPORTS[v.sport_type] ? v.sport_type : 'Otro';
    dppSheet(p ? 'Editar actividad' : 'Planificar actividad', `<div class="row">
      <div class="field span-6"><label>Fecha</label><input id="apDate" type="date" value="${esc(v.date)}"></div>
      <div class="field span-6"><label>Hora</label><input id="apTime" type="time" value="${esc(v.time || '')}"></div>
      <div class="field span-6"><label>Actividad</label><select id="apSport" onchange="activityPlanSport(this)">${Object.keys(SPORTS).map((s) => `<option${s === sport ? ' selected' : ''}>${s}</option>`).join('')}</select></div>
      <div class="field span-6"><label>Intensidad</label><select id="apIntensity">${Object.entries(EFFORT).map(([k, l]) => `<option value="${k}"${k === (v.intensity || 'moderate') ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field span-12"><label>Título</label><input id="apTitle" value="${esc(v.title || '')}"></div>
      <div class="field span-4"><label>Minutos</label><input id="apMinutes" type="number" min="0" inputmode="numeric" value="${esc(v.minutes || '')}" oninput="this.dataset.touched=1"></div>
      <div class="field span-4"><label>Distancia (km)</label><input id="apDistance" type="number" min="0" step="0.1" inputmode="decimal" value="${esc(v.distance_km || '')}"></div>
      <div class="field span-4"><label>Kcal previstas</label><input id="apKcal" type="number" min="0" inputmode="numeric" value="${esc(v.target_kcal || '')}"></div>
      <div class="field span-12"><label>Notas</label><textarea id="apNotes" rows="2">${esc(v.notes || '')}</textarea></div></div>
      <button class="btn block" type="button" onclick="activityPlanSave(${p ? Number(p.id) : 0}, this)">Guardar</button>`);
  };

  window.activityPlanSave = (id, btn) => busy(btn, async () => {
    const sport = $('#apSport').value, title = $('#apTitle').value;
    const body = JSON.stringify({date: $('#apDate').value, time: $('#apTime').value, sport_type: sport === 'Otro' ? title : sport, title, minutes: $('#apMinutes').value, distance_km: $('#apDistance').value, target_kcal: $('#apKcal').value, intensity: $('#apIntensity').value, notes: $('#apNotes').value});
    const date = $('#apDate').value;
    await api(id ? `/api/activity-plan/${id}` : '/api/activity-plan', {method: id ? 'PUT' : 'POST', body});
    dppCloseSheet(); toast('Actividad guardada');
    monday = mondayOf(date); renderWeekPage();
  });
  window.activityPlanSetStatus = (id, status, btn) => busy(btn, async () => { await api(`/api/activity-plan/${id}/status`, {method: 'POST', body: JSON.stringify({status})}); await loadWeek(); });
  /* Opens the workout form with what was planned; once saved, the server pairs both. */
  window.activityPlanDone = (id) => {
    const p = data.plans.find((x) => Number(x.id) === id), names = state.exercises.map((e) => e.name), like = (t) => names.find((n) => t && normText(n).includes(normText(t)));
    const known = like(p.title) || like(p.sport_type); // without a known exercise nothing can be estimated: the planned kcal are the best figure
    openWorkoutForm({date: p.date, time: p.time, name: known || p.sport_type || p.title, minutes: p.minutes, distance_km: p.distance_km, kcal: known ? 0 : p.target_kcal});
  };
  window.activityPlanDelete = (id) => remove(`/api/activity-plan/${id}`, 'Actividad borrada', loadWeek);

  window.DPP.registerPage({id: 'activity-plan', render: renderWeekPage});
})();
