/* Entrenos: last 7 days in one line and a plain table by week; the forms open on demand. */
(function () {
  'use strict';

  const num = (n) => (Number(n) > 0 ? fmt(n) : '—');
  const estimated = (w) => /estimación local/.test(w.notes || '');
  const at = (iso) => new Date(iso + 'T12:00:00');
  function addDays(iso, n) { const d = at(iso); d.setDate(d.getDate() + n); return localIso(d); }
  function mondayOf(iso) { return addDays(iso, -((at(iso).getDay() + 6) % 7)); }
  function weekLabel(monday) {
    if (monday === mondayOf(today())) return 'Esta semana';
    const a = at(monday), b = at(addDays(monday, 6)), now = at(today()).getFullYear();
    const month = (d) => ' ' + d.toLocaleDateString('es-ES', {month: 'short'});
    const year = (d) => (d.getFullYear() === now ? '' : ' ' + d.getFullYear());
    return `${a.getDate()}${month(a) === month(b) ? '' : month(a)}${a.getFullYear() === b.getFullYear() ? '' : year(a)} – ${b.getDate()}${month(b)}${year(b)}`;
  }
  window.DPPWeek = {addDays, mondayOf, weekLabel};

  function row(w) {
    const when = at(w.date).toLocaleDateString('es-ES', {weekday: 'short', day: 'numeric'});
    const kcal = Number(w.kcal) > 0 ? (estimated(w) ? '≈ ' : '') + fmt(w.kcal) : '—';
    const note = cleanWorkoutNote(w.notes);
    return `<details class="t-row"><summary aria-label="${esc(`${when}, ${w.name || 'Entreno'}, ${fmt(w.minutes)} minutos, ${fmt(w.kcal)}\u00a0kcal`)}"><span>${esc(when)}</span><b>${esc(w.name || 'Entreno')}</b><span class="n">${num(w.minutes)}</span><span class="n">${num(w.distance_km)}</span><span class="n">${kcal}</span></summary>
      <div class="t-more"><p>${esc(w.time || 'Sin hora')}${note ? ' · ' + esc(note) : ''}${w.source === 'strava' && /^\d+$/.test(w.external_id || '') ? ` · <a href="https://www.strava.com/activities/${w.external_id}" target="_blank" rel="noopener noreferrer">View on Strava</a>` : ''}</p>${w.source === 'strava' ? '' : `<button class="btn small secondary" type="button" onclick="repeatWorkout(${Number(w.id)})">Repetir hoy</button><button class="btn small secondary" type="button" onclick="editWorkout(${Number(w.id)})">Corregir</button>`}<button class="btn small danger" type="button" onclick="deleteWorkout(${Number(w.id)})">Borrar</button></div></details>`;
  }

  /* Whole week, also when "Ver más" still hides part of it. */
  function weekTotals(all, monday) {
    const l = all.filter((w) => mondayOf(w.date) === monday), sum = (k) => l.reduce((a, w) => a + Number(w[k] || 0), 0);
    return {minutes: sum('minutes'), km: sum('distance_km'), kcal: sum('kcal'), about: l.some((w) => Number(w.kcal) > 0 && estimated(w))};
  }
  window.DPPWeek.weekTotals = weekTotals;
  function weekHead(m, t) {
    const kcal = t.kcal ? (t.about ? '≈ ' : '') + fmt(t.kcal) : '—', name = weekLabel(m);
    return `<h3 class="t-week" aria-label="${esc(`${name}: ${fmt(t.minutes)} minutos, ${num(t.km)} km, ${kcal}\u00a0kcal`)}"><span>${esc(name)}</span><span class="n">${num(t.minutes)}</span><span class="n">${num(t.km)}</span><span class="n">${kcal}</span></h3>`;
  }

  /* "Diciembre: 5 sesiones · 306 min · 2.320 kcal" and how many there were the month before. */
  function monthLine(all, iso) {
    const name = (ym) => at(ym + '-15').toLocaleDateString('es-ES', {month: 'long'}), of = (ym) => all.filter((w) => w.date.startsWith(ym) && w.date <= iso);
    const now = iso.slice(0, 7), before = addDays(now + '-01', -1).slice(0, 7), l = of(now), old = of(before);
    if (!l.length && !old.length) return '';
    const sum = (k) => l.reduce((a, w) => a + Number(w[k] || 0), 0);
    const facts = [`${l.length} ${l.length === 1 ? 'sesión' : 'sesiones'}`, sum('minutes') ? `${fmt(sum('minutes'))}\u00a0min` : '', sum('distance_km') ? `${fmt(sum('distance_km'))}\u00a0km` : ''].filter(Boolean).join('\u00a0· ');
    return `En ${name(now)}, ${facts}${old.length ? ` (en todo ${name(before)}, ${old.length})` : ''}`;
  }
  window.DPPWeek.monthLine = monthLine;

  /* One exercise at a time: "18 sesiones · 864 min · 162 km. La más larga, 12,4 km el 3 de mayo". */
  let only = '';
  function kindLine(l) {
    const sum = (k) => l.reduce((a, w) => a + Number(w[k] || 0), 0), key = sum('distance_km') ? 'distance_km' : 'minutes', unit = key === 'minutes' ? 'min' : 'km';
    const top = l.reduce((a, w) => (Number(w[key]) > Number(a[key]) ? w : a), l[0]);
    const facts = [`${l.length} ${l.length === 1 ? 'sesión' : 'sesiones'}`, sum('minutes') ? `${fmt(sum('minutes'))}\u00a0min` : '', sum('distance_km') ? `${fmt(sum('distance_km'))}\u00a0km` : ''].filter(Boolean).join('\u00a0· ');
    const y = top.date.slice(0, 4) === today().slice(0, 4) ? {} : {year: 'numeric'};
    return facts + (l.length > 1 && Number(top[key]) > 0 ? `. La más larga, ${fmt(top[key])}\u00a0${unit} el ${at(top.date).toLocaleDateString('es-ES', {day: 'numeric', month: 'long', ...y})}` : '');
  }
  window.DPPWeek.kindLine = kindLine;
  window.sportOnly = (name) => { only = name; renderSport(); document.querySelector('#sportKind')?.focus({preventScroll: true}); };

  window.renderSport = function () {
    const all = [...state.workouts].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    const last7 = all.filter((w) => w.date > addDays(today(), -7) && w.date <= today());
    const sum = (k) => last7.reduce((a, w) => a + Number(w[k] || 0), 0);
    const facts = [`${last7.length} ${last7.length === 1 ? 'sesión' : 'sesiones'}`, `${fmt(sum('minutes'))}\u00a0min`, sum('distance_km') ? `${fmt(sum('distance_km'))}\u00a0km` : '', `${fmt(sum('kcal'))}\u00a0kcal`].filter(Boolean).join('\u00a0· ');
    const count = new Map(); all.forEach((w) => { if (w.name) count.set(w.name, (count.get(w.name) || 0) + 1); });
    if (!count.has(only)) only = '';
    const kinds = [...count].sort((a, b) => b[1] - a[1]), seen = only ? all.filter((w) => w.name === only) : all;
    const pick = kinds.length > 1 && all.length > 7 ? `<div class="list-bar"><label>Ver<select id="sportKind" onchange="sportOnly(this.value)"><option value="">Todos los entrenos</option>${kinds.map(([n, c]) => `<option value="${esc(n)}"${n === only ? ' selected' : ''}>${esc(n)} (${c})</option>`).join('')}</select></label></div>` : '';
    let week = '';
    const rows = seen.slice(0, listLimit('sport')).map((w) => {
      const m = mondayOf(w.date), head = m === week ? '' : weekHead(m, weekTotals(seen, m));
      week = m;
      return head + row(w);
    }).join('');
    $('#view').innerHTML = `<div class="page-bar"><p><b>Últimos 7 días</b><br>${last7.length ? facts : 'Sin entrenos'}</p><button class="btn" type="button" onclick="openWorkoutForm()">+ Entreno</button></div>
      ${pick}${all.length ? `<p class="page-sum">${esc(only ? kindLine(seen) : monthLine(all, today()))}</p>` : ''}
      ${rows ? `<div class="t-table t-sport"><div class="t-head" aria-hidden="true"><span>Día</span><span>Entreno</span><span class="n">min</span><span class="n">km</span><span class="n">kcal</span></div>${rows}</div>` : '<div class="empty">Aún no hay entrenos. Conecta Strava y entran solos, o añade uno a mano.</div>'}${moreButton('sport', seen.length)}`;
  };

  window.editWorkout = (id) => openWorkoutForm(state.workouts.find((w) => Number(w.id) === Number(id)));
  /* A new one like it, for today. The kcal and the notes (heart rate, how it felt) belong to that other day. */
  window.repeatWorkout = (id) => {
    const w = state.workouts.find((x) => Number(x.id) === Number(id));
    openWorkoutForm({name: w.name, date: today(), minutes: w.minutes, distance_km: w.distance_km});
  };
  /* The same sheet adds a workout (empty or with what was planned) and, given a saved one, corrects it. */
  window.openWorkoutForm = function (w) {
    const val = (k) => (Number(w?.[k]) > 0 ? ` value="${Number(w[k])}"` : '');
    const names = state.exercises.map((e) => e.name); if (w && !names.includes(w.name)) names.unshift(w.name);
    dppSheet(w?.id ? 'Corregir entreno' : 'Añadir entreno', `<div class="row">
      <div class="field span-6"><label>Fecha</label><input id="sDate" type="date" value="${esc(w?.date || day())}"></div>
      <div class="field span-6"><label>Hora</label><input id="sTime" type="time" value="${esc(w?.time || nowHM())}"></div>
      <div class="field span-12"><label>Ejercicio</label><select id="sName">${names.map((n) => `<option${n === w?.name ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
      <div class="field span-4"><label>Minutos</label><input id="sMin" type="number" min="0" inputmode="decimal"${val('minutes')}></div>
      <div class="field span-4"><label>Distancia (km)</label><input id="sKm" type="number" min="0" step="0.01" inputmode="decimal"${val('distance_km')}></div>
      <div class="field span-4"><label>Kcal del reloj</label><input id="sKcal" type="number" min="0" inputmode="decimal" placeholder="se estiman"${val('kcal')}></div>
      <div class="field span-12"><label>Notas</label><input id="sNotes" value="${esc(w?.notes || '')}"></div></div>
      <button class="btn block" type="button" onclick="saveWorkout(this, ${Number(w?.id) || 0})">${w?.id ? 'Guardar cambios' : 'Guardar entreno'}</button>
      <details class="sheet-more"><summary>¿No está tu ejercicio? Añádelo</summary><div class="row">
        <div class="field span-8"><label>Nombre</label><input id="eName" placeholder="Ej. Caminata suave"></div>
        <div class="field span-4"><label>Esfuerzo (MET, 1-25)</label><input id="eMet" type="number" min="1" max="25" value="5" inputmode="decimal"></div></div>
        <button class="btn secondary" type="button" onclick="saveExercise(this)">Añadir tipo</button></details>`);
  };

  window.saveWorkout = (btn, id) => busy(btn, async () => {
    const body = {date: $('#sDate').value, time: $('#sTime').value, name: $('#sName').value, minutes: $('#sMin').value, distance_km: $('#sKm').value, kcal: $('#sKcal').value, notes: $('#sNotes').value};
    if (![body.minutes, body.distance_km, body.kcal].some((x) => Number(x) > 0)) { $('#sMin').focus(); throw new Error('Pon los minutos'); }
    const r = id ? await api('/api/workouts/' + id, {method: 'PUT', body: JSON.stringify(body)}) : await apiQueued('/api/workouts', body);
    dppCloseSheet();
    toast(r.id ? `Entreno guardado · ${fmt(r.kcal)}\u00a0kcal` : r.queued ? 'Guardado en el móvil' : 'Ese entreno ya existía');
    await load();
  });

  window.saveExercise = (btn) => busy(btn, async () => {
    const name = $('#eName').value.trim();
    await api('/api/exercises', {method: 'POST', body: JSON.stringify({name, met: $('#eMet').value})});
    state.exercises = (await api('/api/state')).exercises;
    $('#sName').innerHTML = state.exercises.map((e) => `<option${e.name === name ? ' selected' : ''}>${esc(e.name)}</option>`).join('');
    $('#eName').value = '';
    toast('Tipo de ejercicio añadido');
  });
})();
