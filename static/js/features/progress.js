/*
 * Diet Pro Planner · "Progreso": trend weight, real rate, adaptive TDEE,
 * adherence and patterns from GET /api/analytics/overview.
 */
(function () {
  'use strict';

  let range = 60;
  let data = null;
  try { range = Number(localStorage.getItem('dppProgressRange')) || 60; } catch (e) { /* private mode */ }

  const C = () => window.DPPCharts.COLORS;
  const nf = (v, d = 1) => (v === null || v === undefined) ? '—' : Number(v).toLocaleString('es-ES', {maximumFractionDigits: d, useGrouping: 'always'}).replace('-', '−');
  const time = (min) => (min ? window.DPPWorkout.dur(min) : '—');
  const signed = (v, d = 2) => (v === null || v === undefined) ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${nf(Math.abs(v), d)}`;
  const longDate = (iso) => iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', {day: 'numeric', month: 'short', year: 'numeric'}) : '—';

  function tile(label, value, sub, tone) {
    return `<article class="pg-tile ${tone || ''}"><span>${esc(label)}</span><b>${esc(value)}</b><small>${esc(sub || '')}</small></article>`;
  }

  function tiles(d) {
    const s = d.summary, t = d.adaptive_tdee || {};
    const rate = s.rate_kg_week;
    const rateTone = rate === null ? '' : rate < -1 ? 'warn' : rate <= -0.2 ? 'good' : rate > 0.15 ? 'bad' : '';
    return `<section class="pg-tiles">
      ${tile('Tu peso', s.trend_weight ? `${kgText(s.trend_weight)}\u00a0kg` : '—', `meta ${kgText(s.goal_weight)}\u00a0kg`)}
      ${tile('Ritmo', rate === null ? '—' : `${signed(rate)}\u00a0kg/sem`, 'últimas 4 semanas', rateTone)}
      ${tile('Llegas a tu meta', s.eta ? longDate(s.eta) : '—', s.eta ? 'si sigues así' : 'sin ritmo de bajada suficiente')}
      ${tile('Gastas al día', t.tdee ? `${nf(t.tdee, 0)}\u00a0kcal` : t.logged_days >= 14 && t.weigh_ins >= 6 ? '—' : 'calculando', t.tdee ? 'medido con tus datos' : t.logged_days >= 14 && t.weigh_ins >= 6 ? 'los datos no cuadran' : `${t.logged_days || 0}/14 días · ${t.weigh_ins || 0}/6 pesajes`)}
      ${tile('Días seguidos', `${s.streak_days} ${s.streak_days === 1 ? 'día' : 'días'}`, s.logging_pct === null ? '' : `${s.logging_pct} % de días completos`, s.streak_days >= 7 ? 'good' : '')}
    </section>`;
  }

  function insights(d) {
    // The figures above already say how fast the weight goes and the streak, and the chart below the protein: only what adds something is told again.
    const list = d.insights.filter((i) => !/^(Racha|Proteína en objetivo)/.test(i.title) && !(i.title === 'Ritmo de pérdida' && i.tone !== 'warn'));
    if (!list.length) return '';
    return `<section class="pg-insights">${list.map((i) => `<article class="pg-insight ${esc(i.tone)}"><b>${esc(i.title)}</b><p>${esc(i.text)}</p></article>`).join('')}</section>`;
  }

  /* The last finished week against the one before it, in one sentence. Averages of two or three days would mislead. */
  window.dppWeekLine = (weekly, monday) => {
    const [prev, last] = weekly.filter((w) => w.week < monday).slice(-2);
    if (!last || prev.logged_days < 4 || last.logged_days < 4) return '';
    const vs = (a, b, unit) => { const n = Math.round(a) - Math.round(b); return n ? `${nf(Math.abs(n), 0)}\u00a0${unit} ${n > 0 ? 'más' : 'menos'}` : 'igual'; };
    const kg = last.trend_end !== null && prev.trend_end !== null ? ` El peso, ${signed(last.trend_end - prev.trend_end)}\u00a0kg de tendencia.` : '';
    return `La semana pasada comiste ${nf(last.avg_kcal, 0)}\u00a0kcal al día (${vs(last.avg_kcal, prev.avg_kcal, 'kcal')} que la anterior), con ${nf(last.avg_protein, 0)}\u00a0g de proteína (${vs(last.avg_protein, prev.avg_protein, 'g')}) y ${nf(last.workout_min, 0)}\u00a0min de deporte (${vs(last.workout_min, prev.workout_min, 'min')}).${kg}`;
  };

  function weeklyTable(d) {
    const rows = d.weekly.slice().reverse().map((w) => `<tr><td>${esc(window.DPPCharts.shortDate(w.week))}</td><td>${w.logged_days}/7</td><td>${nf(w.avg_kcal, 0)}</td><td>${nf(w.avg_protein, 0)}</td><td>${time(w.workout_min)}</td><td>${kgText(w.trend_end)}</td></tr>`).join('');
    return `<div class="pg-table-wrap"><table class="pg-table"><thead><tr><th>Semana</th><th>Días</th><th>kcal/día</th><th>Prot.</th><th>Deporte</th><th>Peso</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  /* The last finished year in one sentence, from its months. */
  window.dppYearLine = (monthly, year) => {
    const of = monthly.filter((m) => m.month < year), last = of.length ? of[of.length - 1].month.slice(0, 4) : '';
    const list = of.filter((m) => m.month.startsWith(last)), sum = (k) => list.reduce((t, m) => t + m[k], 0);
    const many = (n, one, more) => `${nf(n, 0)}\u00a0${n === 1 ? one : more}`;
    const hours = Math.round(sum('workout_min') / 60), weighed = list.filter((m) => m.first_weight !== null);
    const from = weighed.length ? kgText(weighed[0].first_weight) : '', to = weighed.length ? kgText(weighed[weighed.length - 1].last_weight) : '';
    const facts = [
      sum('meals') ? `apuntaste ${many(sum('meals'), 'comida', 'comidas')} en ${many(sum('logged_days'), 'día', 'días')}` : '',
      sum('workouts') ? `hiciste ${many(sum('workouts'), 'entreno', 'entrenos')}${hours ? ` (${many(hours, 'hora', 'horas')})` : ''}` : '',
      from !== to ? `pasaste de ${from} a ${to}\u00a0kg` : '',
    ].filter(Boolean);
    const end = facts.pop();
    return end ? `En ${last} ${facts.length ? `${facts.join(', ')} ${end.startsWith('hi') ? 'e' : 'y'} ` : ''}${end}.` : '';
  };

  function monthlyTable(d) {
    if (d.monthly.length < 2) return '';
    const name = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString('es-ES', {month: 'short', year: 'numeric'}).replace(' de ', ' ');
    const rows = d.monthly.slice(-12).reverse().map((m) => `<tr><td>${esc(name(m.month))}</td><td>${m.complete_days}</td><td>${nf(m.avg_kcal, 0)}</td><td>${nf(m.avg_protein, 0)}</td><td>${time(m.workout_min)}</td><td>${kgText(m.avg_weight)}</td></tr>`).join('');
    const year = window.dppYearLine(d.monthly, today().slice(0, 4));
    return `<article class="card pg-card pg-wide"><header><h3>Mes a mes</h3><p class="muted">${esc(year ? `${year} ` : '')}El peso es la media de cada mes.</p></header><div class="pg-table-wrap"><table class="pg-table"><thead><tr><th>Mes</th><th>Días</th><th>kcal/día</th><th>Prot.</th><th>Deporte</th><th>Peso</th></tr></thead><tbody>${rows}</tbody></table></div></article>`;
  }

  function foodsTable(items, key, unit) {
    if (!items.length) return '<div class="empty">Sin datos.</div>';
    const max = Math.max(...items.map((i) => Number(i[key]) || 0)) || 1;
    return `<ul class="pg-rank">${items.map((i) => `<li><div><b>${esc(i.name)}</b><small>${i.times} ${i.times === 1 ? 'vez' : 'veces'}${isGuess({food_name: i.name}) ? '' : ` · ${nf(i.grams, 0)}\u00a0g`}</small></div><i><em style="width:${(Number(i[key]) || 0) / max * 100}%"></em></i><strong>${nf(i[key], 0)} ${unit}</strong></li>`).join('')}</ul>`;
  }

  /* Sport has its own rhythm: hours per week and where they go, also for who logs nothing else. */
  function sportKinds(from) {
    const by = new Map();
    state.workouts.forEach((w) => { if (w.date < from) return; const name = window.DPPWorkout.kind(w.name), x = by.get(name) || {name, times: 0, minutes: 0}; x.times += 1; x.minutes += Number(w.minutes) || 0; by.set(name, x); });
    const list = [...by.values()].sort((a, b) => b.minutes - a.minutes).slice(0, 6), max = list[0]?.minutes || 1;
    return `<ul class="pg-rank">${list.map((x) => `<li><div><b>${esc(x.name)}</b><small>${x.times} ${x.times === 1 ? 'sesión' : 'sesiones'}</small></div><i><em style="width:${x.minutes / max * 100}%"></em></i><strong>${window.DPPWorkout.dur(x.minutes)}</strong></li>`).join('')}</ul>`;
  }
  const sportWeeks = (d) => window.DPPWeek.weeks(state.workouts, d.weekly.length);
  function sportCard(d) {
    const s = d.summary, mean = window.DPPWeek.meanLine(sportWeeks(d));
    return `<article class="card pg-card pg-wide"><header><h3>Deporte</h3><p class="muted">${nf(s.workout_sessions, 0)} ${s.workout_sessions === 1 ? 'sesión' : 'sesiones'} y ${nf(s.workout_kcal, 0)}\u00a0kcal. ${mean}</p></header><div class="pg-sport"><div><h4>Horas por semana</h4><div id="pgSport"></div></div><div><h4>En qué se van</h4>${sportKinds(d.range.from)}</div></div></article>`;
  }

  function dailyTable(d) {
    const rows = d.series.slice().reverse().map((x) => `<tr><td>${esc(window.friendlyDate(x.date))}</td><td>${x.meals ? nf(x.kcal, 0) : '—'}</td><td>${nf(x.kcal_target, 0)}</td><td>${x.meals ? nf(x.protein, 0) : '—'}</td><td>${nf(x.workout_kcal, 0)}</td><td>${kgText(x.weight)}</td><td>${kgText(x.trend)}</td></tr>`).join('');
    return `<details class="pg-details"><summary>Ver datos diarios</summary><div class="pg-table-wrap"><table class="pg-table"><thead><tr><th>Fecha</th><th>kcal</th><th>Objetivo</th><th>Prot.</th><th>Deporte</th><th>Peso</th><th>Tendencia</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
  }

  function drawCharts(d) {
    const charts = window.DPPCharts; const s = d.series;
    const dates = s.map((x) => x.date);
    const goal = d.summary.goal_weight;
    const weights = s.map((x) => x.weight).filter((v) => v !== null);
    if (document.querySelector('#pgSport')) window.DPPWeek.drawWeeks('#pgSport', sportWeeks(d));
    const nearGoal = weights.length && goal >= Math.min(...weights) - 3;
    if (document.querySelector('#pgWeight')) charts.timeChart('#pgWeight', {
      dates, ariaLabel: 'Peso diario y tendencia', unit: ' kg',
      series: [
        {label: 'Pesaje', type: 'dots', color: C().muted, values: s.map((x) => x.weight), unit: ' kg', digits: 2},
        {label: 'Tendencia', type: 'line', color: C().s1, values: s.map((x) => x.trend), unit: ' kg', digits: 1, endLabel: true, width: 2.5},
      ],
      ref: nearGoal ? {value: goal, label: `Objetivo ${kgText(goal)}\u00a0kg`} : null,
    });
    if (!document.querySelector('#pgEnergy')) return;
    charts.timeChart('#pgEnergy', {
      dates, zeroBased: true, ariaLabel: 'Calorías diarias frente al objetivo', tickDigits: 0,
      series: [
        {label: 'Lo que comes', type: 'bar', color: C().s1, values: s.map((x) => (x.meals ? x.kcal : null)), unit: ' kcal', digits: 0},
        {label: 'Objetivo del día', type: 'step', color: C().ref, values: s.map((x) => x.kcal_target), unit: ' kcal', digits: 0, width: 1.5, dash: true},
      ],
      extraTooltip: [{label: 'Deporte', color: C().s2, values: s.map((x) => x.workout_kcal), unit: ' kcal', digits: 0}],
    });
    const p = d.targets.protein;
    charts.timeChart('#pgProtein', {
      dates, zeroBased: true, ariaLabel: 'Proteína diaria', tickDigits: 0,
      series: [{label: 'Proteína', type: 'bar', color: C().s1, values: s.map((x) => (x.meals ? x.protein : null)), unit: ' g', digits: 0}],
      ref: {value: p.target_g, label: `Objetivo ${p.target_g}\u00a0g`},
    });
    if (d.macro_split) {
      const m = d.macro_split;
      charts.stackBar('#pgMacros', [
        {label: 'Proteína', value: m.protein_pct, color: C().s1, display: `${nf(m.protein_g, 0)}\u00a0g · ${m.protein_pct} %`},
        {label: 'Hidratos', value: m.carbs_pct, color: C().s2, display: `${nf(m.carbs_g, 0)}\u00a0g · ${m.carbs_pct} %`},
        {label: 'Grasa', value: m.fat_pct, color: C().s3, display: `${nf(m.fat_g, 0)}\u00a0g · ${m.fat_pct} %`},
      ]);
    }
  }

  /* Nothing in the range: say since when and offer what brings it back, instead of a page of dashes. */
  function nothing(d) {
    const last = window.dppLastLog(), days = last ? Math.round((new Date(today()) - new Date(last)) / 86400000) : 0;
    const reach = [30, 60, 90, 180].find((n) => n > days);
    return `<section class="card"><h3>${last ? `Sin datos desde el ${esc(longDate(last))}` : 'Aún no hay nada que comparar'}</h3><p class="muted">Con 6 pesajes y 14 días de comidas en cuatro semanas verás tu ritmo, tu gasto real y la fecha de tu objetivo.</p>
      <div class="empty-cta"><button class="btn" type="button" onclick="openWeightForm()">Apuntar peso</button><button class="btn secondary" type="button" onclick="go('register')">Apuntar comida</button>${last && reach ? `<button class="btn secondary" type="button" onclick="dppProgressRange(${reach})">Ver lo de antes</button>` : last ? '<button class="btn secondary" type="button" onclick="go(\'history\')">Ver el historial</button>' : ''}</div></section>`;
  }

  function view(d) {
    const s = d.summary;
    const empty = !d.series.some((x) => x.meals || x.weight !== null);
    const ranges = [30, 60, 90, 180].map((n) => `<button type="button" class="${n === range ? 'is-active' : ''}" aria-pressed="${n === range}" onclick="dppProgressRange(${n})">${n} días</button>`).join('');
    const hasWeights = d.series.some((x) => x.weight !== null);
    const hasDays = s.complete_days > 0;
    const week = empty ? '' : window.dppWeekLine(d.weekly, window.DPPWeek.mondayOf(today()));
    const nutrition = hasDays ? `
        <article class="card pg-card"><header><h3>Calorías cada día</h3><p class="muted">Comes ${nf(s.avg_kcal, 0)}\u00a0kcal de media${s.weekday_avg_kcal && s.weekend_avg_kcal ? ` (${nf(s.weekday_avg_kcal, 0)} entre semana y ${nf(s.weekend_avg_kcal, 0)} el fin de semana)` : ''}. En objetivo, ${s.kcal_in_range_days} de ${s.complete_days} días completos.</p></header><div id="pgEnergy"></div></article>
        <article class="card pg-card"><header><h3>Proteína cada día</h3><p class="muted">Tomas ${nf(s.avg_protein, 0)}\u00a0g de media. En objetivo (desde ${d.targets.protein.goal_min_g}\u00a0g), ${s.protein_hit_days} de ${s.complete_days} días completos.</p></header><div id="pgProtein"></div></article>
        <article class="card pg-card"><header><h3>De dónde salen tus calorías</h3><p class="muted">Proteína, hidratos y grasa, de media</p></header><div id="pgMacros"></div></article>
        <article class="card pg-card"><header><h3>Lo que más calorías aporta</h3></header>${foodsTable(d.top_foods_kcal, 'kcal', 'kcal')}</article>
        <article class="card pg-card"><header><h3>Tus fuentes de proteína</h3></header>${foodsTable(d.top_foods_protein, 'protein', 'g')}</article>`
      : `<article class="card pg-card pg-wide"><header><h3>Comida y proteína</h3></header><div class="empty">Aún no hay días completos en este rango. Apunta todas las comidas de un día para ver tus calorías y tu proteína.<div class="empty-cta"><button class="btn small" onclick="go('register')">Apuntar comida</button></div></div></article>`;
    return `<section class="pg-head"><p class="muted">${esc(window.DPPCharts.shortDate(d.range.from))} – ${esc(window.DPPCharts.shortDate(d.range.to))}</p><div class="pg-range" role="group" aria-label="Rango">${ranges}</div></section>
      ${empty ? nothing(d) : tiles(d) + insights(d)}
      <section class="pg-grid">
        ${empty ? '' : `<article class="card pg-card pg-wide"><header><h3>Tu peso</h3><p class="muted">Cada punto es un pesaje de la mañana; la línea, cómo va de verdad.</p></header>${hasWeights ? '<div id="pgWeight"></div>' : '<div class="empty">No hay pesos en este rango.<div class="empty-cta"><button class="btn small" onclick="go(\'weights\')">Apuntar peso</button></div></div>'}</article>
        ${nutrition}`}
        ${s.workout_sessions ? sportCard(d) : ''}
        ${empty ? '' : `<article class="card pg-card pg-wide"><header><h3>Resumen semanal</h3>${week ? `<p class="muted">${esc(week)}</p>` : ''}</header>${weeklyTable(d)}</article>`}
        ${monthlyTable(d)}
      </section>
      ${empty ? '' : dailyTable(d)}
      <div class="footer-space"></div>`;
  }

  async function renderProgress() {
    $('#view').innerHTML = '<section class="card"><h3>Calculando progreso…</h3><p class="muted">Tu peso, lo que comes y lo que gastas.</p></section>';
    const asked = range, gone = () => page !== 'progress' || asked !== range; // another page or another range came first
    try {
      const got = await api(`/api/analytics/overview?days=${asked}`);
      if (gone()) return;
      data = got;
      $('#view').innerHTML = view(data);
      drawCharts(data);
    } catch (e) {
      if (gone()) return;
      $('#view').innerHTML = `<section class="card note-box"><h3>No pude calcular el progreso</h3><p>${esc(e.message)}</p><button class="btn" onclick="render()">Reintentar</button></section>`;
    }
  }

  window.dppProgressRange = (n) => { range = n; try { localStorage.setItem('dppProgressRange', String(n)); } catch (e) { /* ignore */ } renderProgress(); };
  window.DPP.registerPage({id: 'progress', icon: '📈', label: 'Progreso', sub: 'Tendencias', title: 'Progreso', after: 'home', render: renderProgress});
})();
