/* Demo without a server: answers come from api.json, the clock stops on the day it was built and nothing is saved. */
{
  const Real = Date, gap = Real.now() - +new Real('2026-12-24T18:10:00');
  globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() - gap); } static now() { return Real.now() - gap; } };
  delete Navigator.prototype.serviceWorker;
  const real = globalThis.fetch.bind(globalThis), NO = 'Esto es una demostración: aquí no se guarda nada.';
  const reply = (d, status = 200) => new Response(JSON.stringify(d), {status, headers: {'Content-Type': 'application/json'}});
  const saved = real('api.json').then((r) => r.json());
  globalThis.fetch = async (url, o) => {
    if (typeof url !== 'string' || !url.startsWith('/')) return real(url, o);
    if (o?.method && o.method !== 'GET') return reply({error: NO}, 403);
    const d = (await saved)[url];
    return d ? reply(d) : reply({error: url.startsWith('/api/foods/') ? 'La búsqueda en internet no funciona en la demostración.' : 'La demostración no tiene datos de esas fechas.'}, 404);
  };
  addEventListener('click', (e) => { if (e.target.closest?.('a[href^="/api/"]')) { e.preventDefault(); toast(NO); } }, true);
  // inside the presentation page the text next to it already says what this is, and the first picture has no notice
  if (self !== top) document.documentElement.classList.add('embed');
  addEventListener('DOMContentLoaded', () => document.body.insertAdjacentHTML('afterbegin',
    '<style>#btnLogout,.embed .demo-note{display:none}.demo-note{margin:0;padding:8px 14px;text-align:center;font-size:14px;color:var(--text-2);border-bottom:1px solid var(--border)}.demo-note a{color:var(--primary)}</style><p class="demo-note">Demo con datos inventados · <a href="https://github.com/odegaard12/Diet-Pro-Planner">Ver en GitHub</a></p>'));
}
