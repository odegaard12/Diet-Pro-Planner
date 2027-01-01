/*
 * Diet Pro Planner · home ("Resumen"), v0.3.0 layout chosen by the user:
 * week strip → big daily balance → four tiles with mini charts → "Tu día" timeline
 * ending with the Coach (dashboard-coach-v17.js fills #coachSlot) → AI coach.
 */
(function () {
  'use strict';

  let renderToken = 0;
  const DAY = 86400000;

  async function json(path) {
    const r = await send(path, {cache: 'no-store'}, 8);
    if (r.status === 401) { location.reload(); throw new Error('Sesión caducada'); }
    if (!r.ok || r.headers.get('X-DPP-Saved')) return null; // unreachable: see localDay()
    return r.json();
  }

  const isoAdd = (iso, n) => localIso(new Date(new Date(iso + 'T12:00:00').getTime() + n * DAY));
  const sum = (arr, key) => arr.reduce((a, x) => a + Number(x[key] || 0), 0);
  const kcalOf = (d) => byDate(state.meals, d).reduce((a, m) => a + Number(m.totals?.kcal || 0), 0);
  const protOf = (d) => byDate(state.meals, d).reduce((a, m) => a + Number(m.totals?.protein || 0), 0);
  const sportOf = (d) => sum(byDate(state.workouts, d), 'kcal');
  function targets() {
    const c = window.DPP_PROFILE?.computed || {};
    return {kcal: Number(c.kcal_base_target || 0), protein: Number(c.protein?.target_g || 0)};
  }

  /* Without the Raspberry the day is worked out here, from the saved data and with the same rule as the server. */
  function dayTarget(d) {
    const p = window.DPP_PROFILE?.profile || {}, base = targets().kcal;
    return base ? base + Math.min(sportOf(d), Number(p.max_sport_bonus_kcal || 0)) * Number(p.sport_bonus_factor || 0) : 0;
  }
  window.dppDay = (d) => ({kcal: kcalOf(d), protein: protOf(d), target: dayTarget(d), proteinTarget: targets().protein});
  const localDay = (d) => { const s = window.dppDay(d); return {summary: {kcal: s.kcal, protein: s.protein}, analysis: s.target ? {kcal_margin: s.target - s.kcal} : {}}; };
  /* One verdict for the label of the day and its dot in the week. */
  const verdict = window.dppDayVerdict = (eaten, target) => (eaten > target * 1.1 ? 'over' : eaten < target * 0.6 ? 'few' : eaten < target * 0.85 ? 'under' : 'ok');

  /* ---------- week strip ---------- */
  function weekStrip(d) {
    const t = targets();
    const dow = (new Date(d + 'T12:00:00').getDay() + 6) % 7;
    const monday = isoAdd(d, -dow);
    const letters = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
    const days = letters.map((l, i) => {
      const iso = isoAdd(monday, i);
      const kcal = kcalOf(iso), v = verdict(kcal, dayTarget(iso));
      const dot = !kcal ? '' : incompleteDays().includes(iso) ? 'off' : v === 'ok' || !t.kcal ? 'ok' : iso === today() && v !== 'over' ? '' : 'off'; // today is still open
      const said = !kcal ? 'sin comidas' : dot === 'ok' ? 'en objetivo' : dot ? 'fuera de objetivo o incompleto' : 'en curso';
      const cls = [iso === d ? 'is-selected' : '', iso > today() ? 'is-future' : '', iso === today() ? 'is-today' : ''].join(' ');
      return `<button type="button" class="wk-day ${cls}" ${iso > today() ? 'disabled' : ''} onclick="setSelectedDate('${iso}');render()" aria-label="${esc(new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric', month: 'long'}))}${iso > today() ? '' : `, ${said}`}"${iso === d ? ' aria-current="date"' : ''}><span>${l}</span><b>${Number(iso.slice(8))}</b><i class="wk-dot ${dot}"></i></button>`;
    }).join('');
    return `<div class="wk-strip"><button type="button" class="wk-nav" aria-label="Semana anterior" onclick="shiftDay(-7)">‹</button>${days}<button type="button" class="wk-nav" aria-label="Semana siguiente" onclick="shiftDay(7)" ${isoAdd(monday, 7) > today() ? 'disabled' : ''}>›</button></div>`;
  }

  /* Days marked as "incomplete" (something was not logged): kept on the server, they do not count in averages or real expenditure. */
  function incompleteDays() { return state?.incomplete_days || []; }
  function markDays(days) {
    const set = new Set(incompleteDays());
    Object.entries(days).forEach(([d, on]) => (on ? set.add(d) : set.delete(d)));
    state.incomplete_days = [...set];
  }
  window.dppToggleIncomplete = async (d) => {
    const days = {[d]: !incompleteDays().includes(d)};
    markDays(days); render();
    try { await apiQueued('/api/incomplete-days', {days}); await window.DPP?.loadProfile?.(); } catch (e) { await load().catch(() => {}); toast(e.message, true); }
  };
  window.dppMarksPending = () => {
    let old = []; // up to v0.14 the marks lived only on this device: send them once
    try { old = JSON.parse(localStorage.getItem('dppIncompleteDays') || '[]'); } catch (e) { /* no storage */ }
    if (old.length) {
      const days = Object.fromEntries(old.map((d) => [d, true]));
      markDays(days);
      apiQueued('/api/incomplete-days', {days}).then(() => localStorage.removeItem('dppIncompleteDays')).catch(() => {});
    }
    readQueue().filter((j) => j.path === '/api/incomplete-days').forEach((j) => markDays(JSON.parse(j.body).days));
  };

  function header(d, eaten, target, loading) {
    let pill = d === today() ? '' : '<span class="pill">Sin comidas</span>'; // today says it below, with what to do next
    if (eaten && target) {
      // Honesto: un día en curso no está "en objetivo" por haber registrado una comida, y uno con muy pocas kcal suele ser un registro incompleto.
      const v = verdict(eaten, target);
      if (v === 'over') pill = '<span class="pill bad">Te pasas</span>';
      else if (d === today()) pill = '';
      else if (v === 'few') pill = '<span class="pill warn" title="Muy pocas kcal: ¿faltan comidas por apuntar?">Día incompleto</span>';
      else if (v === 'under') pill = '<span class="pill">Por debajo</span>';
      else pill = '<span class="pill good">En objetivo</span>';
    }
    const marked = incompleteDays().includes(d);
    if (marked) pill = '<span class="pill warn" title="Marcado por ti: no cuenta como día en objetivo">Día incompleto</span>';
    if (loading) pill = '';
    const pending = readQueue().length;
    if (pending) pill = `<span class="pill warn" title="Se enviarán al recuperar la conexión">${pending} sin enviar</span>` + pill;
    if ((localStorage.getItem(FAILED_KEY) || '[]').length > 2) pill = '<button type="button" class="btn secondary sm" onclick="openFailed()">Registros rechazados</button>' + pill;
    const raw = new Date(d + 'T12:00:00').toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric', month: 'long'});
    const big = raw.charAt(0).toUpperCase() + raw.slice(1);
    return `<div class="day-head"><label class="day-pick"><b class="cap">${esc(big)}</b><input id="dashDate" type="date" value="${esc(d)}" max="${today()}" aria-label="Elegir día" onchange="setSelectedDate(this.value);render()"></label>${pill}${d === today() ? '' : '<button class="btn small" type="button" onclick="setSelectedDate(today());render()">Hoy</button>'}</div>`;
  }

  /* ---------- qué comer ahora: lo que queda hoy y dos toques para apuntar ---------- */
  /* Alimentos de tu catálogo (por 100 g) que cubren la proteína que falta sin pasarte de kcal; prefiere los que ya compraste. */
  function proteinPicks(left, free) {
    if (left < 15 || free < 80) return [];
    return (state.foods || []).map((f) => {
      const g = Number(f.typical_g) || 100, p = Number(f.protein) * g / 100, k = Number(f.kcal) * g / 100;
      return {name: f.name, g, p, k, bought: Number(f.purchased) ? 1 : 0};
    }).filter((x) => x.p >= Math.min(12, left * 0.4) && x.k <= free && x.k > 0 && x.p / x.k >= 0.07)
      .sort((a, b) => b.bought - a.bought || b.p / b.k - a.p / a.k).slice(0, 3);
  }

  /* Coming back after weeks without logging: one thing to do first, instead of advice for a routine that stopped. */
  window.dppLastLog = () => [...state.meals, ...state.weights].reduce((last, x) => (x.date > last ? x.date : last), '');
  function comeBack(d) {
    const last = window.dppLastLog();
    if (!last || last >= window.DPPWeek.addDays(d, -14)) return '';
    return `<div class="next-meal"><p>No apuntas nada desde el ${new Date(last + 'T12:00:00').toLocaleDateString('es-ES', {day: 'numeric', month: 'long'})}. Pésate y sigue desde hoy: tus comidas, recetas y pesos de antes siguen aquí.</p><div><button class="btn primary" type="button" onclick="openWeightForm()">Apuntar peso</button><button class="btn" type="button" onclick="go('register')">Apuntar comida</button></div></div>`;
  }

  function nextMeal(d, eaten, target, free) {
    if (d !== today() || !target) return '';
    const back = comeBack(d);
    if (back) return back;
    const left = Math.max(0, Math.round(targets().protein - protOf(d)));
    const slot = ['el desayuno', 'la comida', 'la merienda', 'la cena'][window.DPPMenu.slotNow()], next = window.dppMenuNext();
    const msg = eaten > target
      ? 'Hoy ya te has pasado: no hace falta compensar, mañana vuelves al plan.'
      : eaten < 1 ? `Aún no has apuntado nada. Tienes ${fmt(free)}\u00a0kcal para el día.`
      : `Te quedan ${fmt(free)}\u00a0kcal${left ? ` y ${fmt(left)}\u00a0g de proteína` : ''} para ${slot} y lo que falte.`;
    const picks = proteinPicks(left, free);
    const tip = picks.length ? `<p class="prot-tip">Para la proteína:${picks.map((x) => `<span><strong>${fmt(x.g)}\u00a0g de ${esc(x.name)}</strong> · +${fmt(Math.round(x.p))}\u00a0g · ${fmt(Math.round(x.k))}\u00a0kcal</span>`).join('')}</p>` : '';
    return `<div class="next-meal"><p>${esc(msg)}</p>${next ? `<p class="menu-next">En tu menú, ${next.label.toLowerCase()}: <strong>${esc(next.d.t.name)}</strong> · ${fmt(Math.round(next.d.kcal))}\u00a0kcal · ${fmt(Math.round(next.d.protein))}\u00a0g de proteína. <button class="text-btn" type="button" onclick="go('plan')">Ver menú</button></p>` : ''}<div>${next ? `<button class="btn primary" type="button" onclick="menuEat('${d}', '${next.id}', this)">Apuntar este plato</button><button class="btn" type="button" onclick="go('register')">Otra comida</button>` : `<button class="btn primary" type="button" onclick="go('register')">Apuntar comida</button><button class="btn" type="button" onclick="go('templates')">Ver recetas</button>`}<button class="btn" type="button" onclick="openWeightForm()">Apuntar peso</button><button class="btn" type="button" onclick="go('sport');openWorkoutForm()">Apuntar entreno</button></div>${next ? '' : tip}</div>`;
  }

  /* ---------- big balance ---------- */
  function balance(d, data) {
    const summary = data.summary || {}, a = data.analysis || {};
    const eaten = Number(summary.kcal || 0);
    const target = Math.round(Number.isFinite(Number(a.kcal_margin)) && a.kcal_margin !== null ? eaten + Number(a.kcal_margin) : targets().kcal);
    const sport = sportOf(d);
    const free = Math.max(0, Math.round(target - eaten));
    const meals = byDate(state.meals, d).slice().sort((x, y) => String(x.time).localeCompare(String(y.time)));
    const scale = Math.max(target, eaten) || 1;
    const segs = meals.map((m, i) => `<i style="width:${(Number(m.totals?.kcal || 0) / scale * 100).toFixed(1)}%" class="seg ${i % 2 ? 'b' : 'a'}"></i>`).join('');
    const legend = meals.map((m) => `<span>${esc(m.name)} ${fmt(Math.round(m.totals?.kcal || 0))}</span>`).join('') + (sport ? `<span class="accent">Entreno +${fmt(sport)}</span>` : '');
    return {eaten, target, free, html: `<section class="balance">
      <div class="balance-top"><span>Calorías del día</span><span>objetivo ${fmt(target)}</span></div>
      <div class="balance-big"><b>${eaten > target ? '+' + fmt(eaten - target) : meals.length || d === today() ? fmt(free) : 0}</b><span>${eaten > target ? 'kcal de más' : d === today() ? 'kcal te quedan' : meals.length ? 'kcal quedaron' : 'kcal apuntadas'}</span></div>
      <div class="balance-bar">${segs}</div>
      <div class="balance-legend">${legend}</div>
      ${nextMeal(d, eaten, target, free)}
    </section>`};
  }

  /* ---------- tiles with mini charts ---------- */
  function bars(values, color, max, ref) {
    const W = 140, H = 30, n = values.length, bw = 14, gap = (W - n * bw) / Math.max(1, n - 1);
    const m = Math.max(max || 0, ...values, 1);
    const rects = values.map((v, i) => {
      const h = v ? Math.max(4, v / m * (H - 4)) : 4;
      return `<rect x="${(i * (bw + gap)).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="3" class="${v ? color : 'empty'}"/>`;
    }).join('');
    const line = ref ? `<line x1="0" x2="${W}" y1="${(H - ref / m * (H - 4)).toFixed(1)}" y2="${(H - ref / m * (H - 4)).toFixed(1)}" class="ref"/>` : '';
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${rects}${line}</svg>`;
  }
  function spark(values) {
    const W = 140, H = 30;
    if (values.length < 2) return '<svg class="spark" viewBox="0 0 140 30" aria-hidden="true"></svg>';
    const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
    const pts = values.map((v, i) => [i / (values.length - 1) * W, 4 + (max - v) / span * (H - 8)]);
    const last = pts[pts.length - 1];
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map((p) => p.map((x) => x.toFixed(1)).join(',')).join(' ')}" class="line"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3" class="dot"/></svg>`;
  }
  function tile(label, value, unit, chart, note, tone) {
    const dest = {'Proteína': 'progress', 'Peso': 'weights', 'Deporte 7 días': 'sport', 'Ritmo': 'progress'}[label] || 'progress';
    return `<article class="tile" role="link" tabindex="0" title="Ver más detalle" onclick="go('${dest}')" onkeydown="if(event.key==='Enter')go('${dest}')"><span>${esc(label)}</span><b>${esc(value)}<small> ${esc(unit)}</small></b>${chart}<small class="${tone || ''}">${esc(note)}</small></article>`;
  }
  function tiles(d) {
    const t = targets();
    const last7 = Array.from({length: 7}, (_, i) => isoAdd(d, i - 6));
    const prot = protOf(d);
    const protTile = tile('Proteína', fmt(prot), t.protein ? `/ ${fmt(t.protein)}\u00a0g` : 'g', bars(last7.map(protOf), 'p', t.protein, t.protein),
      !prot ? (d === today() ? 'aún sin proteína hoy' : 'nada apuntado') : prot >= t.protein ? 'objetivo cumplido' : `${d === today() ? 'faltan' : 'faltaron'} ${fmt(t.protein - prot)}\u00a0g`, prot >= t.protein && prot ? 'good' : 'warn');

    const official = state.weights.filter((w) => w.official).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const recent = official.slice(-12);
    const lw = official[official.length - 1];
    const age = lw ? Math.round((new Date(today() + 'T12:00:00') - new Date(lw.date + 'T12:00:00')) / DAY) : null;
    const delta = recent.length > 1 ? Number(recent[recent.length - 1].kg) - Number(recent[0].kg) : null;
    const weightTile = lw
      ? tile('Peso', kgText(lw.kg), 'kg', spark(recent.map((w) => Number(w.kg))), age > 7 ? `último hace ${age} días` : (delta === null ? 'sigue pesándote' : `${delta > 0 ? '+' : ''}${fmt(delta)}\u00a0kg en ${recent.length} pesajes`), age > 7 ? 'warn' : (delta !== null && delta <= 0 ? 'good' : ''))
      : tile('Peso', '—', 'kg', spark([]), 'apunta tu peso de la mañana', 'warn');

    const sportDays = last7.map(sportOf);
    const sessions = state.workouts.filter((w) => last7.includes(w.date)).length;
    const sportTile = tile('Deporte 7 días', fmt(sportDays.reduce((a, b) => a + b, 0)), 'kcal', bars(sportDays, 's'), `${sessions} ${sessions === 1 ? 'sesión' : 'sesiones'}`);

    let rateTile;
    const {rate, tone, label} = window.dppWeightRate() || {};
    if (tone) {
      const pos = Math.max(4, Math.min(136, 70 - rate * 60));
      rateTile = tile('Ritmo', `${rate > 0 ? '+' : ''}${rate.toLocaleString('es-ES', {maximumFractionDigits: 2}).replace('-', '−')}`, 'kg/sem', `<svg class="spark" viewBox="0 0 140 30" aria-hidden="true"><rect x="0" y="12" width="140" height="8" rx="4" class="track"/><rect x="82" y="12" width="48" height="8" rx="4" class="zone"/><circle cx="${pos.toFixed(1)}" cy="16" r="7" class="knob ${tone}"/></svg>`,
        label.toLowerCase(), tone);
    } else {
      rateTile = tile('Ritmo', '—', 'kg/sem', '<svg class="spark" viewBox="0 0 140 30" aria-hidden="true"><rect x="0" y="12" width="140" height="8" rx="4" class="track"/></svg>', 'faltan pesajes recientes', 'warn');
    }
    return `<section class="tiles">${protTile}${weightTile}${sportTile}${rateTile}</section>`;
  }

  /* ---------- "Tu día" timeline ---------- */
  /* The coach only knows full plates: not for a snack, a past day, little energy left, or when the menu already has a dish. */
  const coachFits = window.dppCoachFits = (d, free) => d === today() && free >= 400 && [1, 3].includes(window.DPPMenu.slotNow()) && !window.dppMenuNext();

  function timeline(d, free) {
    const {kind, about, dur, estimated, twins} = window.DPPWorkout;
    const items = [
      ...byDate(state.meals, d).map((m) => ({time: m.time, kind: 'meal', html: `<div class="tl-card"><button class="open-meal" type="button" title="Corregir esta comida" onclick="editMeal(${Number(m.id)})"><b>${esc(m.name)}</b><small>${window.DPPDashboardMealCard.itemSummary(m.items)}</small></button><strong>${fmt(Math.round(m.totals?.kcal || 0))}</strong><span class="mini-actions"><button class="mini-repeat" title="Repetir hoy" aria-label="Repetir hoy" onclick="repeatMeal(${Number(m.id)}, this)">Repetir</button><button class="mini-delete" title="Borrar" aria-label="Borrar" onclick="deleteMeal(${Number(m.id)})">×</button></span></div>`})),
      ...byDate(state.workouts, d).map((w) => ({time: w.time, kind: 'sport', html: `<div class="tl-card sport"><div><b>${esc(kind(w.name))} · ${dur(w.minutes)}</b><small>${esc(about(w) || 'Entreno')}</small></div><strong title="${estimated(w) ? 'Estimación local: Strava no dio las kcal de esta sesión' : ''}">${estimated(w) ? '≈' : ''}+${fmt(Math.round(w.kcal))}</strong><span class="mini-actions"><button class="mini-delete" title="Borrar" aria-label="Borrar" onclick="deleteWorkout(${Number(w.id)})">×</button></span></div>`})),
    ].sort((a, b) => String(a.time).localeCompare(String(b.time)));
    const rows = items.map((it) => `<div class="tl-row ${it.kind}"><time>${esc(it.time || '')}</time><i></i>${it.html}</div>`).join('');
    const bare = !items.length && d === today() && !coachFits(d, free); // the top of the page already says so and has the buttons
    const empty = items.length || d === today() ? '' : '<p class="muted">Nada apuntado este día.</p>';
    return `${bare ? '' : `<div class="sec-head"><h2 class="sec-title">Tu día</h2>${items.length || d !== today() ? '<button class="btn small" type="button" onclick="go(\'register\')">+ Comida</button>' : ''}</div>`}<section class="timeline">${rows}${empty}
      ${twins(byDate(state.workouts, d)).length ? '<p class="muted">La misma sesión está apuntada dos veces. <button class="text-btn" type="button" onclick="dppTwins()">Elegir cuál se queda</button></p>' : ''}
      ${coachFits(d, free) ? `<div class="tl-row next"><time>Ahora</time><i></i><section id="coachSlot" class="tl-card coach-card"><div class="coach-body"><span class="coach-kicker">Tu siguiente comida</span><p class="muted">Calculando…</p></div></section></div>` : ''}
    </section>
    <p class="day-foot">${items.some((i) => i.kind === 'meal') ? 'Toca una comida para corregirla. ' : d < today() && byDate(state.meals, isoAdd(d, -1)).length ? `<button class="text-btn" type="button" onclick="copyDay('${isoAdd(d, -1)}', '${d}', this)">Copiar las comidas del día anterior</button> ` : ''}<button class="text-btn" type="button" onclick="dppToggleIncomplete('${esc(d)}')">${incompleteDays().includes(d) ? 'Este día vuelve a contar como completo' : 'Me falta algo por apuntar este día'}</button></p>`;
  }

  function homeHtml(d, data) {
    const bal = balance(d, data);
    return `${header(d, bal.eaten, bal.target)}${window.DPPWelcome?.html() || ''}${weekStrip(d)}${bal.html}${tiles(d)}${timeline(d, bal.free)}<div id="aiCoachSlot"></div>`;
  }

  let shownDay = '';
  async function renderHome() {
    const token = ++renderToken;
    const d = day();
    needHistory(isoAdd(d, -7));
    // Same day already on screen: refresh in place, without a blank flash.
    const view = $('#view'), again = shownDay === d && !!view.querySelector('.day-head');
    view.classList.toggle('no-rise', again);
    if (!again) view.innerHTML = `${header(d, 0, 0, true)}${weekStrip(d)}<section class="balance" aria-busy="true"><div class="skel skel-s"></div><div class="skel skel-l"></div><div class="skel"></div></section>`;
    try {
      const [data] = await Promise.all([
        json(`/api/food-intel/day?date=${encodeURIComponent(d)}`).catch((e) => { if (/caducada/.test(e.message)) throw e; return null; }),
        window.DPP_PROFILE ? null : window.DPP?.loadProfile?.(),
      ]);
      if (token !== renderToken || page !== 'home') return;
      view.classList.add('no-rise'); // the skeleton already came in: the real figures just replace it
      view.innerHTML = homeHtml(d, data || localDay(d)); shownDay = d;
      window.DPPCoachV17?.load(d);
      window.DPPAICoach?.mountHome('#aiCoachSlot', d);
    } catch (e) {
      if (token !== renderToken) return;
      $('#view').innerHTML = `${weekStrip(d)}<section class="card note-box"><h3>No pude cargar el resumen</h3><p>${esc(e.message || 'Error')}</p><button class="btn" onclick="render()">Reintentar</button></section>`;
    }
  }

  window.renderHome = renderHome;
  document.addEventListener('dpp:profile', () => { if (state && page === 'home' && document.querySelector('.balance')) render(); });
})();
