/*
 * Diet Pro Planner · "Objetivos": profile & targets, AI status, backups/exports.
 */
(function () {
  'use strict';

  const ACTIVITY = {sedentary: 'Sentado', light: 'De pie a ratos', moderate: 'Trabajo activo', active: 'Trabajo físico'};
  const MODES = {manual: 'Las pongo yo', auto: 'Con una fórmula', adaptive: 'Con mi gasto real'};
  const MODE_HELP = {
    manual: 'Siempre las mismas, las que escribas.',
    auto: 'Con tu sexo, edad, altura, peso y actividad (Mifflin-St Jeor), menos lo que haga falta para tu ritmo.',
    adaptive: 'Con lo que comes y cómo cambia tu peso. Hacen falta 14 días apuntados y 6 pesajes; hasta entonces se usa la fórmula.',
  };
  const THEMES = {dark: 'Oscuro', light: 'Claro', auto: 'Como el dispositivo'};
  const BONUS = [['0', 'Nada'], ['0.25', 'Una cuarta parte'], ['0.35', 'Un tercio'], ['0.5', 'La mitad'], ['0.75', 'Tres cuartas partes'], ['1', 'Todo']]; // pairs: an object would put 0 and 1 first
  const bonusOptions = (v) => (BONUS.some(([k]) => k === String(v)) ? BONUS : [...BONUS, [String(v), `El ${nf(v * 100)} %`]]); // a value saved before is kept
  const nf = (v, d = 0) => (v === null || v === undefined) ? '—' : Number(v).toLocaleString('es-ES', {maximumFractionDigits: d, useGrouping: 'always'}).replace('-', '−');

  function field(id, label, value, attrs = '', mode = '') {
    return `<div class="field span-3"${mode ? ` data-mode="${mode}"` : ''}><label for="${id}">${label}</label><input id="${id}" value="${esc(value ?? '')}" ${attrs}></div>`;
  }
  function select(id, label, options, value, span = 3) {
    return `<div class="field span-${span}"><label for="${id}">${label}</label><select id="${id}">${(Array.isArray(options) ? options : Object.entries(options)).map(([k, v]) => `<option value="${esc(k)}" ${k === value ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>`;
  }

  function computedPanel(data) {
    const c = data.computed || {}, t = data.adaptive_tdee || {};
    const usedLabel = {manual: 'las que has puesto', auto: 'con la fórmula', adaptive: 'con tu gasto real'}[c.kcal_mode_used] || c.kcal_mode_used;
    const note = c.kcal_mode !== c.kcal_mode_used
      ? `<p class="goals-warn">Aún no se puede calcular como has elegido (${c.missing_for_auto?.length ? 'falta: ' + esc(c.missing_for_auto.join(', ')) : 'faltan días apuntados o pesajes'}). De momento, ${esc(usedLabel)}.</p>` : '';
    return `<div class="goals-computed">
      <article><span>Calorías al día</span><b>${nf(c.kcal_base_target)}\u00a0kcal</b><small>${esc(usedLabel)}, más una parte del deporte</small></article>
      <article><span>Proteína al día</span><b>${nf(c.protein?.target_g)}\u00a0g</b><small>vale entre ${nf(c.protein?.goal_min_g)} y ${nf(c.protein?.max_g)}\u00a0g</small></article></div>${note}
      <details class="goals-fold"><summary><b>De dónde salen</b><small>gasto, peso e IMC</small></summary><div class="goals-computed">
      <article><span>Gasto en reposo</span><b>${c.bmr_kcal ? nf(c.bmr_kcal) + ' kcal' : '—'}</b><small>${c.tdee_without_workouts_kcal ? 'con tu día, sin deporte ≈ ' + nf(c.tdee_without_workouts_kcal) + ' kcal' : 'completa sexo y año de nacimiento'}</small></article>
      <article><span>Lo que gastas de verdad</span><b>${t.tdee ? nf(t.tdee) + ' kcal' : 'aún no'}</b><small>${t.tdee ? `con ${t.logged_days} días apuntados · fiabilidad ${esc(t.confidence)}` : esc(t.message || '')}</small></article>
      <article><span>Peso actual · IMC</span><b>${nf(c.weight_kg, 1)}\u00a0kg</b><small>IMC ${nf(c.bmi, 1)} · para tu ritmo, ${nf(c.deficit_kcal)}\u00a0kcal menos al día</small></article>
    </div></details>`;
  }

  function aiPanel(ai) {
    if (!ai) return '';
    const status = ai.enabled
      ? `<span class="pill good">Activa</span> ${esc(ai.provider === 'anthropic' ? 'Claude' : 'Compatible OpenAI')} · <code>${esc(ai.model)}</code> · ${ai.used_today}/${ai.daily_limit} usos hoy`
      : '<span class="pill warn">Desactivada</span> Los consejos de la app funcionan igual sin ella.';
    return `<article><p>${status}</p>
      <p class="muted">${esc(ai.privacy)}</p>
      ${ai.enabled ? '' : '<p class="muted">Para activarla añade <code>ANTHROPIC_API_KEY</code> a tu <code>.env</code> (o <code>DPP_AI_BASE_URL</code> + <code>DPP_AI_MODEL</code> para Ollama/compatibles) y reinicia. La clave nunca se guarda en la base de datos.</p>'}</article>`;
  }

  function dataPanel(b) {
    const list = (b?.backups || []).slice(0, 6).map((x) => `<li title="${esc(x.name)}"><span>${esc(window.friendlyDate(String(x.created_at).slice(0, 10)))}, ${esc(String(x.created_at).slice(11, 16))}</span><small class="muted">${nf(x.size_kb)} KB</small></li>`).join('');
    return `<article><p class="muted">Se hace una copia sola cada día y se guardan las últimas ${nf(b?.keep_daily)}. Descarga una de vez en cuando: si se estropea el servidor, es la que te salva.</p>
      <div class="goals-actions"><a class="btn" href="/api/backup/download">Descargar copia</a><button class="btn secondary" onclick="dppBackupNow(this)">Crear copia ahora</button></div>
      <p class="muted">Tus datos para una hoja de cálculo:</p>
      <div class="goals-actions"><a class="btn secondary" href="/api/export/meals.csv">Comidas</a><a class="btn secondary" href="/api/export/weights.csv">Pesos</a><a class="btn secondary" href="/api/export/workouts.csv">Entrenos</a><a class="btn secondary" href="/api/export" target="_blank" rel="noopener">Todo (JSON)</a></div>
      ${list ? `<ul class="goals-backups">${list}</ul>` : '<p class="muted">Aún no hay copias locales.</p>'}</article>`;
  }

  /* Closed, each part says what it holds; open, it shows its fields. */
  const fold = (title, now, body, open) => `<details class="goals-fold"${open ? ' open' : ''}><summary><b>${title}</b><small>${esc(now)}</small></summary>${body}</details>`;

  function view(data, ai, backups) {
    const p = data.profile, c = data.computed || {};
    return `<article class="card goals-card">${computedPanel(data)}</article>
      <article class="card goals-card" id="goalsForm" onchange="dppGoalModes()"><h3>Cambiar tu plan</h3>
        ${fold('Tu meta', `${nf(p.goal_weight_kg, 1)} kg, bajando ${nf(p.target_rate_kg_week, 2)} por semana`, `<div class="row">
          ${field('gStart', 'Peso al empezar (kg)', p.start_weight_kg, 'type="number" step="0.1" inputmode="decimal"')}
          ${field('gGoal', 'Peso que quieres (kg)', p.goal_weight_kg, 'type="number" step="0.1" inputmode="decimal"')}
          ${field('gRate', 'Bajar por semana (kg)', p.target_rate_kg_week, 'type="number" step="0.05" min="0" max="1.2" inputmode="decimal"')}
        </div>`)}
        ${fold('Sobre ti', [ACTIVITY[p.activity_level], p.height_cm ? `${nf(p.height_cm)} cm` : '', p.birth_year ? `año ${p.birth_year}` : 'faltan datos'].filter(Boolean).join(', '), `<div class="row">
          ${select('gSex', 'Sexo', {'': 'Sin decir', male: 'Hombre', female: 'Mujer'}, p.sex)}
          ${field('gBirth', 'Año de nacimiento', p.birth_year, 'type="number" inputmode="numeric" placeholder="1990"')}
          ${field('gHeight', 'Altura (cm)', p.height_cm, 'type="number" inputmode="decimal"')}
          ${select('gActivity', 'Tu día sin entrenar', ACTIVITY, p.activity_level)}
        </div>`, !p.birth_year || !p.sex)}
        ${fold('Calorías', `${nf(c.kcal_base_target)} kcal, ${MODES[p.kcal_mode].toLowerCase()}`, `<div class="row">
          ${select('gMode', 'Cómo se calculan', MODES, p.kcal_mode, 6)}
          ${field('gKcal', 'Kcal al día', p.kcal_base_target, 'type="number" inputmode="numeric"', 'manual')}
        </div>
        ${Object.entries(MODE_HELP).map(([k, v]) => `<p class="muted" data-mode="${k}">${v}</p>`).join('')}
        <div class="row">
          ${select('gBonus', 'Al entrenar, sumar al día', bonusOptions(p.sport_bonus_factor), String(p.sport_bonus_factor), 6)}
          ${field('gBonusMax', 'Como mucho (kcal)', p.max_sport_bonus_kcal, 'type="number" inputmode="numeric"')}
        </div>
        <p class="muted">Los relojes suelen contar de más: por eso no se suma todo lo gastado.</p>`)}
        ${fold('Proteína y aceite', `${nf(c.protein?.target_g)} g de proteína, ${nf(p.oil_normal_g)} g de aceite`, `<div class="row">
          ${select('gProteinMode', 'Proteína', {fixed: 'Gramos fijos', per_kg: 'Según tu peso'}, p.protein_mode)}
          ${field('gProtein', 'Proteína al día (g)', p.protein_target_g, 'type="number" inputmode="numeric"', 'fixed')}
          ${field('gProteinKg', 'Gramos por kg de peso', p.protein_g_per_kg, 'type="number" step="0.1" inputmode="decimal"', 'per_kg')}
          ${field('gOilN', 'Aceite al día (g)', p.oil_normal_g, 'type="number" inputmode="decimal"')}
          ${field('gOilM', 'Aceite, como mucho (g)', p.oil_max_g, 'type="number" inputmode="decimal"')}
        </div>`)}
        <div class="goals-actions"><button class="btn" onclick="dppSaveGoals(this)">Guardar cambios</button></div>
      </article>
      <article class="card goals-card"><h3>La app</h3>
        ${fold('Colores', THEMES[window.dppTheme()] || '', `<div class="row">${select('gTheme', 'En este dispositivo', THEMES, window.dppTheme(), 6)}</div>`)}
        ${fold('Copias y exportar', backups?.backups?.[0] ? `última copia, ${window.friendlyDate(String(backups.backups[0].created_at).slice(0, 10)).toLowerCase()}` : 'aún no hay copias', dataPanel(backups))}
        ${window.dppAuditCardHtml ? fold('Revisión de datos', 'busca pesos o raciones mal escritos', window.dppAuditCardHtml()) : ''}
        ${ai ? fold('Ayuda con IA', ai.enabled ? 'activada' : 'sin activar, es opcional', aiPanel(ai)) : ''}
      </article>
      <div class="footer-space"></div>`;
  }

  async function renderGoals() {
    $('#view').innerHTML = '<section class="card"><h3>Cargando objetivos…</h3></section>';
    try {
      const [data, ai, backups] = await Promise.all([api('/api/profile'), api('/api/ai/status').catch(() => null), api('/api/backup').catch(() => null)]);
      if (page !== 'goals') return;
      $('#view').innerHTML = view(data, ai, backups);
      dppGoalModes();
      $('#gTheme').onchange = (e) => dppTheme(e.target.value);
    } catch (e) {
      if (page !== 'goals') return;
      $('#view').innerHTML = `<section class="card note-box"><h3>No pude cargar los objetivos</h3><p>${esc(e.message)}</p><button class="btn" type="button" onclick="render()">Reintentar</button></section>`;
    }
  }

  // Only what the chosen way of calculating uses is on screen; the rest keeps its saved value.
  window.dppGoalModes = () => {
    const chosen = [$('#gMode').value, $('#gProteinMode').value];
    document.querySelectorAll('#goalsForm [data-mode]').forEach((n) => { n.hidden = !chosen.includes(n.dataset.mode); });
  };

  window.dppSaveGoals = async (btn) => {
    const val = (id) => $(id)?.value ?? '';
    const payload = {
      sex: val('#gSex'), birth_year: val('#gBirth'), height_cm: val('#gHeight'), activity_level: val('#gActivity'),
      start_weight_kg: val('#gStart'), goal_weight_kg: val('#gGoal'), target_rate_kg_week: val('#gRate'), kcal_mode: val('#gMode'),
      kcal_base_target: val('#gKcal'), protein_mode: val('#gProteinMode'), protein_target_g: val('#gProtein'), protein_g_per_kg: val('#gProteinKg'),
      oil_normal_g: val('#gOilN'), oil_max_g: val('#gOilM'), oil_bad_g: Math.max(Number(val('#gOilM')) + 5, Number(window.DPP_PROFILE?.profile?.oil_bad_g || 15)), sport_bonus_factor: val('#gBonus'), max_sport_bonus_kcal: val('#gBonusMax'),
    };
    await busy(btn, async () => {
      const r = await api('/api/profile', {method: 'PUT', body: JSON.stringify(payload)});
      toast(r.message || 'Objetivos guardados');
      await window.DPP.loadProfile();
      renderGoals();
    });
  };
  window.dppBackupNow = async (btn) => { await busy(btn, async () => { const r = await api('/api/backup', {method: 'POST'}); toast(`${r.message}: ${r.name}`); btn.closest('article').outerHTML = dataPanel(await api('/api/backup')); }); // the rest of the page may have changes not saved yet
  };

  window.DPP.registerPage({id: 'goals', icon: '🎯', label: 'Objetivos', sub: 'Metas y datos', title: 'Objetivos y datos', render: renderGoals});
})();
