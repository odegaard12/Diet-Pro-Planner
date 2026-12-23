/* Diet Pro Planner v0.0.18 · polished Strava integration */
(function () {
  'use strict';

  let stravaConfig = null;
  let stravaDiagnostics = null;

  const esc = (value) => String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

  function currentCallback() {
    return window.location.origin + '/api/strava/callback';
  }

  function rateParts(rate) {
    if (!rate || typeof rate !== 'object') return null;
    const usage = Array.isArray(rate.read_usage) && rate.read_usage.length ? rate.read_usage : rate.usage;
    const limit = Array.isArray(rate.read_limit) && rate.read_limit.length ? rate.read_limit : rate.limit;
    if (!Array.isArray(usage) || !Array.isArray(limit) || !usage.length || !limit.length) return null;
    return {
      shortUsed: Number(usage[0] || 0),
      shortLimit: Number(limit[0] || 0),
      dailyUsed: Number(usage[1] || 0),
      dailyLimit: Number(limit[1] || 0),
      reset: rate.next_reset_local || ''
    };
  }

  function rateText(rate) {
    const parts = rateParts(rate);
    if (!parts) {
      return rate && rate.status_code === 429
        ? `Límite temporal alcanzado · disponible sobre las ${rate.next_reset_local || 'próximo cuarto de hora'}`
        : 'Consumo disponible después de la primera consulta.';
    }
    return `${parts.shortUsed}/${parts.shortLimit || '?'} en 15 min · ${parts.dailyUsed}/${parts.dailyLimit || '?'} hoy`;
  }

  function statusTone(configured, connected) {
    return connected ? 'ok' : configured ? 'warn' : 'bad';
  }

  function setText(selector, value) {
    const node = document.querySelector(selector);
    if (node) node.textContent = value;
  }

  /* A "label: value" row; the tone only colours the value. */
  function setStatusPill(selector, tone, label, value) {
    const node = document.querySelector(selector);
    if (node) node.innerHTML = `<span>${esc(label)}</span><b class="${tone === 'ok' ? 'good' : tone === 'neutral' ? '' : tone}">${esc(value)}</b>`;
  }

  function when(label) { // "2026-12-21 18:03:10" -> "21 dic, 18:03"
    const m = String(label || '').match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
    return m ? `${m[1] === today() ? 'hoy' : shortDate(m[1])}, ${m[2]}` : String(label || '');
  }

  function syncBodyClass() {
    document.body.classList.toggle('dpp-strava-page', page === 'integrations');
  }

  window.useCurrentStravaCallback = function () {
    const input = document.querySelector('#stravaRedirectUri');
    if (input) input.value = currentCallback();
    const domain = document.querySelector('#stravaCallbackDomain');
    if (domain) domain.textContent = new URL(currentCallback()).hostname;
  };

  window.toggleStravaSecret = function () {
    const input = document.querySelector('#stravaClientSecret');
    if (!input) return;
    input.type = input.type === 'password' ? 'text' : 'password';
    const button = document.querySelector('#stravaSecretToggle');
    if (button) button.textContent = input.type === 'password' ? 'Mostrar' : 'Ocultar';
  };

  window.loadStravaV018 = async function () {
    try {
      const [config, diagnostics, status, auto] = await Promise.all([
        api('/api/integrations/strava/config'),
        api('/api/integrations/strava/diagnostics'),
        api('/api/strava/status'),
        api('/api/strava/auto-status')
      ]);

      stravaConfig = config;
      stravaDiagnostics = diagnostics;
      window.__stravaConnectUrl = status.connect_url || '';

      const connectionLabel = status.connected
        ? 'Conectado'
        : status.configured
          ? 'Pendiente de autorizar'
          : 'Sin configurar';
      const connectionDetail = status.connected
        ? 'Los entrenos entran solos en tu historial.'
        : status.configured ? 'Falta dar permiso: pulsa «Conectar».' : 'Tus entrenos pueden entrar solos. Se prepara una vez, en tres pasos.';

      setStatusPill('#stravaConnectionPill', statusTone(status.configured, status.connected), 'Conexión', connectionLabel);
      setStatusPill('#stravaAutoPill', auto.enabled ? 'ok' : 'neutral', 'Sincronización automática', auto.enabled ? 'Activa' : 'Apagada');
      setText('#stravaConnectionDetail', connectionDetail);
      const main = document.querySelector('#stravaMain');
      if (main) main.hidden = !status.configured;
      if (main && !status.connected) { main.textContent = 'Conectar'; main.onclick = connectStrava; }
      setText('#stravaLastSync', auto.last_success_at ? when(auto.last_success_at) : 'Nunca');

      const idInput = document.querySelector('#stravaClientId');
      const redirectInput = document.querySelector('#stravaRedirectUri');
      const storage = document.querySelector('#stravaStorage');
      if (idInput) idInput.value = config.client_id || '';
      if (redirectInput) redirectInput.value = config.redirect_uri || config.suggested_redirect_uri || currentCallback();
      const domain = config.callback_domain || new URL(config.suggested_redirect_uri || currentCallback()).hostname;
      document.querySelectorAll('.stravaCallbackDomain').forEach((n) => { n.textContent = domain; });
      document.querySelectorAll('[data-strava-on]').forEach((n) => { n.hidden = !status.connected; });
      document.querySelectorAll('[data-strava-off]').forEach((n) => { n.hidden = !!status.connected; });
      if (storage) storage.textContent = config.storage === 'data/integrations.json' ? 'archivo local' : 'archivo .env';

      const secretInput = document.querySelector('#stravaClientSecret');
      if (secretInput) secretInput.placeholder = config.client_secret_set ? 'Secreto guardado · dejar vacío para conservar' : 'Pega el Client Secret';

      const diagnosticBox = document.querySelector('#stravaDiagnostics');
      if (diagnosticBox) {
        diagnosticBox.innerHTML = `
            <div><span>Credenciales</span><b>${diagnostics.configured ? 'Correctas' : 'Incompletas'}</b></div>
            <div><span>Autorización</span><b>${diagnostics.connected ? 'Activa' : 'Pendiente'}</b></div>
            <div><span>Permisos</span><b>${esc(diagnostics.scope || '—')}</b></div>
            <div><span>Consultas a Strava</span><b>${esc(rateText(diagnostics.rate))}</b></div>`;
      }

      const settingsPanel = document.querySelector('#stravaSettingsPanel');
      if (settingsPanel && !status.configured) settingsPanel.open = true;
      if (diagnosticBox) diagnosticBox.hidden = !status.configured;

      const result = auto.last_result || {};
      const autoBox = document.querySelector('#stravaAutoStatus');
      if (autoBox) {
        autoBox.textContent = `${auto.last_message || 'Aún sin sincronizar'}${result.imported ? ` (${fmt(result.imported)} nuevos)` : ''}`;
      }

      const enabled = document.querySelector('#stravaAutoEnabled');
      const interval = document.querySelector('#stravaAutoInterval');
      const from = document.querySelector('#stravaAutoFrom');
      if (enabled) enabled.checked = !!auto.enabled;
      if (interval) {
        const valid = ['30', '60', '180', '360', '720'];
        const value = String(auto.interval_minutes || 180);
        interval.value = valid.includes(value) ? value : '180';
      }
      if (from) from.value = auto.after_date || auto.latest_import_date || today();
    } catch (error) {
      setStatusPill('#stravaConnectionPill', 'bad', 'Conexión', 'Error');
      setText('#stravaConnectionDetail', `No se pudo cargar el estado: ${error.message}`);
    }
  };

  window.saveStravaWebConfig = async function () {
    const clientId = document.querySelector('#stravaClientId')?.value.trim() || '';
    const clientSecret = document.querySelector('#stravaClientSecret')?.value.trim() || '';
    const redirectUri = document.querySelector('#stravaRedirectUri')?.value.trim() || currentCallback();
    try {
      const result = await api('/api/integrations/strava/config', {
        method: 'POST',
        body: JSON.stringify({client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri})
      });
      toast(result.message || 'Configuración guardada');
      await loadStravaV018();
    } catch (error) {
      toast('Configuración Strava: ' + error.message);
    }
  };

  window.testStravaConnection = async function () {
    const button = document.querySelector('#stravaTestButton');
    if (button) button.disabled = true;
    try {
      const result = await api('/api/integrations/strava/test', {method: 'POST', body: '{}'});
      const athlete = result.athlete || {};
      toast(`Conexión correcta${athlete.firstname ? ': ' + athlete.firstname : ''}`);
      await loadStravaV018();
    } catch (error) {
      toast('Prueba Strava: ' + error.message);
    } finally {
      if (button) button.disabled = false;
    }
  };

  window.disconnectStravaWeb = function () {
    const n = state.workouts.filter((w) => w.source === 'strava').length;
    dppSheet('Desconectar Strava', `<p>Se retira el permiso en Strava y se borran de tu servidor las claves de acceso y los datos temporales.</p>
      ${n ? `<p class="muted">Entrenos traídos de Strava: ${fmt(n)}. Sus normas piden borrarlos al desconectar. Si los borras, cambian las calorías de esos días y no se puede deshacer.</p>` : ''}
      <div class="btn-row"><button class="btn" type="button" onclick="dppStravaOff(this, false)">Desconectar${n ? ' y conservarlos' : ''}</button>${n ? '<button class="btn danger" type="button" onclick="dppStravaOff(this, true)">Desconectar y borrarlos</button>' : ''}</div>`);
  };
  window.dppStravaOff = async function (button, deleteWorkouts) {
    button.disabled = true;
    try {
      const result = await api('/api/integrations/strava/disconnect', {method: 'POST', body: JSON.stringify({delete_workouts: deleteWorkouts})});
      dppCloseSheet();
      toast(result.message || 'Strava desconectado', !result.revoked);
      if (result.deleted) await load();
      await loadStravaV018();
    } catch (error) {
      toast('Strava: ' + error.message);
    }
  };

  window.connectStrava = function () {
    if (!window.__stravaConnectUrl) {
      const panel = document.querySelector('#stravaSettingsPanel');
      if (panel) panel.open = true;
      toast('Guarda primero la configuración');
      return;
    }
    window.location.href = window.__stravaConnectUrl;
  };

  function activityRow(activity, selectable) {
    const title = activity.title || activity.sport_type || activity.type || 'Actividad';
    const sport = activity.sport_type || activity.type || 'Strava';
    const state = activity.already_imported ? 'Importada' : 'Nueva';
    const stateClass = activity.already_imported ? 'done' : 'new';
    return `
      <article class="strava-activity-row ${stateClass}">
        <div class="strava-activity-date"><b>${esc(activity.date ? shortDate(activity.date) : '')}</b><span>${esc(activity.time || '')}</span></div>
        <div class="strava-activity-main"><b>${esc(title)}</b><span>${esc(sport)} · ${fmt(activity.minutes)} min${Number(activity.distance_km || 0) ? ` · ${fmt(activity.distance_km)} km` : ''}</span></div>
        <div class="strava-activity-energy"><b>~${fmt(activity.kcal)} kcal</b><span>aprox.</span></div>
        <div class="strava-activity-state"><span class="strava-state ${stateClass}">${state}</span>${selectable ? `<input type="checkbox" data-strava-id="${esc(activity.id)}" checked aria-label="Seleccionar ${esc(title)}">` : ''}</div>
      </article>`;
  }

  function renderPreviewV018() {
    const list = document.querySelector('#stravaList');
    if (!list) return;
    const activities = Array.isArray(__stravaPreview) ? __stravaPreview : [];
    if (!activities.length) {
      list.innerHTML = '<div class="strava-empty-state"><b>Sin actividades</b><span>No hay resultados en el rango seleccionado.</span></div>';
      return;
    }

    const pending = activities.filter((activity) => !activity.already_imported);
    const imported = activities.filter((activity) => activity.already_imported);

    list.innerHTML = `
      <div class="strava-list-head">
        <div><b>${pending.length ? `${pending.length} actividades nuevas` : 'Todo al día'}</b><span>${activities.length} encontradas en total</span></div>
        ${pending.length ? `<button class="btn" type="button" onclick="importSelectedStrava(this)">Importar ${pending.length}</button>` : ''}
      </div>
      ${pending.length ? `<div class="strava-activity-list">${pending.map((activity) => activityRow(activity, true)).join('')}</div>` : '<div class="strava-empty-state success"><b>No hay nada pendiente</b><span>Las actividades de este intervalo ya están guardadas.</span></div>'}
      ${imported.length ? `<details class="strava-imported-details"><summary><span>Ya importadas</span><b>${imported.length}</b></summary><div class="strava-activity-list imported">${imported.map((activity) => activityRow(activity, false)).join('')}</div></details>` : ''}`;
  }

  window.renderStravaPreview = renderPreviewV018;
  try { renderStravaPreview = renderPreviewV018; } catch (error) {}

  window.previewStrava = (btn) => busy(btn, async () => {
    const afterDate = document.querySelector('#stravaFrom')?.value;
    const beforeDate = document.querySelector('#stravaTo')?.value;
    const list = document.querySelector('#stravaList');
    if (list) list.innerHTML = '<div class="strava-empty-state loading"><b>Consultando Strava</b><span>Un momento…</span></div>';
    try {
      const result = await api('/api/strava/preview', {
        method: 'POST',
        body: JSON.stringify({after_date: afterDate, before_date: beforeDate})
      });
      __stravaPreview = result.activities || [];
      renderPreviewV018();
      setText('#stravaRequestInfo', `${result.received || 0} entrenos en esas fechas. Las kcal son aproximadas hasta importarlos.`);
    } catch (error) {
      if (list) list.innerHTML = `<div class="strava-empty-state error"><b>No se pudo consultar Strava</b><span>${esc(error.message)}</span></div>`;
    }
  });

  window.importSelectedStrava = (btn) => busy(btn, async () => {
    const ids = [...document.querySelectorAll('[data-strava-id]:checked')].map((input) => input.dataset.stravaId);
    if (!ids.length) throw new Error('No has marcado ningún entreno');
    const result = await api('/api/strava/import', {
      method: 'POST',
      body: JSON.stringify({after_date: document.querySelector('#stravaFrom')?.value, before_date: document.querySelector('#stravaTo')?.value, ids})
    });
    toast(`Importados: ${result.imported || 0}`);
    await load();
  });

  window.saveStravaAutoConfig = (btn) => busy(btn, async () => {
    await api('/api/strava/auto-config', {
      method: 'POST',
      body: JSON.stringify({
        enabled: !!document.querySelector('#stravaAutoEnabled')?.checked,
        after_date: document.querySelector('#stravaAutoFrom')?.value,
        interval_minutes: document.querySelector('#stravaAutoInterval')?.value || 180
      })
    });
    toast('Guardado');
    await loadStravaV018();
  });

  window.runStravaAutoNow = (btn) => busy(btn, async () => {
    setText('#stravaAutoStatus', 'Sincronizando…');
    try {
      const result = await api('/api/strava/auto-run', {method: 'POST', body: '{}'});
      toast(result.message || `Importados: ${result.imported || 0}`);
      await load();
    } catch (error) {
      await loadStravaV018();
      throw error;
    }
  });

  function renderIntegrationsV018() {
    syncBodyClass();
    const to = today();
    const from = DPPWeek.addDays(to, -7);

    document.querySelector('#view').innerHTML = `
      <div class="page-bar"><p><b>Strava</b><br><span id="stravaConnectionDetail">Comprobando…</span></p><button id="stravaMain" class="btn" type="button" onclick="runStravaAutoNow(this)">Sincronizar ahora</button></div>
      <ol class="steps" data-strava-off hidden>
        <li>En <a href="https://www.strava.com/settings/api" target="_blank" rel="noopener">strava.com/settings/api</a> crea tu aplicación. En «Authorization Callback Domain» pon <b class="stravaCallbackDomain">—</b>.</li>
        <li>Copia aquí abajo su Client ID y su Client Secret, y guarda.</li>
        <li>Pulsa «Conectar» y da permiso.</li>
      </ol>
      <div class="kv" data-strava-on hidden>
        <div id="stravaConnectionPill"><span>Conexión</span><b>…</b></div>
        <div id="stravaAutoPill"><span>Sincronización automática</span><b>…</b></div>
        <div><span>Última vez</span><b id="stravaLastSync">…</b></div>
        <div><span>Resultado</span><b id="stravaAutoStatus">…</b></div>
      </div>

      <details class="card" data-strava-on hidden><summary>Sincronización automática</summary>
        <div class="row">
          <div class="field span-12"><label class="check"><input id="stravaAutoEnabled" type="checkbox"> Traer solos los entrenos nuevos</label></div>
          <div class="field span-6"><label>Cada</label><select id="stravaAutoInterval"><option value="30">30 min</option><option value="60">1 hora</option><option value="180" selected>3 horas</option><option value="360">6 horas</option><option value="720">12 horas</option></select></div>
          <div class="field span-6"><label>Desde el día</label><input id="stravaAutoFrom" type="date" value="${from}"></div>
        </div>
        <button class="btn" type="button" onclick="saveStravaAutoConfig(this)">Guardar</button>
      </details>

      <details class="card" data-strava-on hidden><summary>Buscar entrenos antiguos</summary>
        <div class="row">
          <div class="field span-6"><label>Desde</label><input id="stravaFrom" type="date" value="${from}"></div>
          <div class="field span-6"><label>Hasta</label><input id="stravaTo" type="date" value="${to}"></div>
        </div>
        <button class="btn" type="button" onclick="previewStrava(this)">Buscar</button>
        <p class="muted page-hint" id="stravaRequestInfo">Las kcal de la búsqueda son aproximadas; al importar se guarda el dato exacto.</p>
        <div id="stravaList"></div>
      </details>

      <details id="stravaSettingsPanel" class="card"><summary>Cuenta y credenciales</summary>
        <p class="muted page-hint">Se guardan solo en tu servidor (<span id="stravaStorage">…</span>). El secreto no se vuelve a mostrar.</p>
        <div class="row">
          <div class="field span-4"><label>Client ID</label><input id="stravaClientId" inputmode="numeric" autocomplete="off"></div>
          <div class="field span-8"><label>Client Secret</label><div class="strava-secret-row"><input id="stravaClientSecret" type="password" autocomplete="new-password"><button id="stravaSecretToggle" class="btn secondary small" type="button" onclick="toggleStravaSecret()">Mostrar</button></div></div>
          <div class="field span-12"><label>Dirección de vuelta (Callback URL)</label><input id="stravaRedirectUri" autocomplete="off"></div>
        </div>
        <p class="muted page-hint" data-strava-on>En Strava, en «Authorization Callback Domain», pon <b class="stravaCallbackDomain">—</b>.</p>
        <p class="page-hint"><button class="btn secondary small" type="button" onclick="useCurrentStravaCallback()">Usar la dirección actual</button></p>
        <div class="btn-row"><button class="btn" type="button" onclick="saveStravaWebConfig(this)">Guardar</button><button class="btn secondary" type="button" data-strava-on onclick="connectStrava()">Renovar el permiso</button><button id="stravaTestButton" class="btn secondary" type="button" data-strava-on onclick="testStravaConnection()">Probar</button><button class="btn danger" type="button" data-strava-on onclick="disconnectStravaWeb()">Desconectar</button></div>
        <div id="stravaDiagnostics" class="kv"></div>
      </details>`;

    loadStravaV018();
  }

  window.renderIntegrations = renderIntegrationsV018;
  try { renderIntegrations = renderIntegrationsV018; } catch (error) {}

  try {
    const previousRender = window.render || render;
    const wrappedRender = function () {
      syncBodyClass();
      return previousRender.apply(this, arguments);
    };
    window.render = wrappedRender;
    render = wrappedRender;
  } catch (error) {}

  const params = new URLSearchParams(window.location.search);
  if (params.get('strava') === 'connected') {
    setTimeout(() => {
      page = 'integrations';
      renderNav();
      render();
      toast('Strava conectado correctamente');
      history.replaceState({}, '', window.location.pathname);
    }, 50);
  }
})();
