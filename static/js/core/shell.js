/*
 * Diet Pro Planner · app shell helpers (classic script, loaded after app.js).
 * - window.DPP.registerPage(): add a page to the nav without monkeypatching render().
 * - Version comes from /health, targets from /api/profile (no hard-coded values).
 * - Logout button.
 */
(function () {
  'use strict';

  const pages = {};

  function registerPage(spec) {
    if (pages[spec.id]) return;
    pages[spec.id] = spec;
  }

  // One wrapper for every registered page (instead of one per module).
  const baseRender = render;
  render = function () {
    const spec = pages[page];
    if (!spec) return baseRender.apply(this, arguments);
    setTitle();
    document.body.classList.remove('fi13-home');
    spec.render();
    setTimeout(ui5ApplyShell, 0);
  };
  window.render = render;

  async function loadProfile() {
    try {
      const data = await api('/api/profile');
      window.DPP_PROFILE = data;
      document.dispatchEvent(new CustomEvent('dpp:profile', {detail: data}));
      return data;
    } catch (e) {
      return null;
    }
  }

  async function loadVersion() {
    try {
      const r = await fetch('/health', {cache: 'no-store'});
      const data = await r.json();
      window.DPP_VERSION = data.version || '';
      document.title = `Diet Pro Planner · ${window.DPP_VERSION}`;
      ui5ApplyShell();
    } catch (e) { /* offline */ }
  }

  /* Sign out here, or everywhere. The server goes first: if it cannot be reached the session would still be open. */
  window.dppLogout = async (all) => {
    const pending = readQueue().length;
    const lost = pending ? ` Hay ${pending} registro${pending > 1 ? 's' : ''} sin enviar y se perderán.` : '';
    if (!confirm((all ? '¿Cerrar la sesión en todos los dispositivos, también en este?' : '¿Cerrar sesión en este dispositivo?') + lost)) return;
    try {
      const r = await fetch('/api/auth/logout', {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({all})});
      if (!r.ok) throw new Error();
    } catch (e) { toast('Sin conexión: la sesión sigue abierta. Prueba otra vez con cobertura.', true); return; }
    // Nothing stays on this device: neither the offline copy nor what was waiting, refused or timed.
    try { Object.keys(localStorage).filter((k) => k.startsWith('dpp')).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* storage blocked */ }
    try { if (window.caches) await Promise.all((await caches.keys()).filter((k) => k.startsWith('dpp-')).map((k) => caches.delete(k))); } catch (e) { /* no Cache Storage */ }
    location.reload();
  };

  function addLogout() {
    const actions = document.querySelector('.top-actions');
    if (!actions || document.getElementById('btnLogout')) return;
    const btn = document.createElement('button');
    btn.id = 'btnLogout'; btn.className = 'ghost'; btn.type = 'button'; btn.textContent = 'Salir';
    btn.title = 'Cerrar sesión en este dispositivo';
    btn.onclick = () => dppLogout(false);
    actions.appendChild(btn);
  }

  window.DPP = {registerPage, loadProfile, pages};
  addLogout();
  loadVersion();
  loadProfile();
})();
