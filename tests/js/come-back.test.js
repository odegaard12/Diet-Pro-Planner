// home.js and progress.js after weeks without logging: one first step instead of dashes. The helpers of the app are stubbed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = (f) => fs.readFileSync(path.join(__dirname, '../../static/js/features', f), 'utf8');

async function progress(series, last) {
  const view = {innerHTML: ''}, c = {
    console, page: 'progress', localStorage: {getItem: () => null, setItem() {}}, today: () => '2026-12-23', esc: String, kgText: (v) => (v ?? '—'), friendlyDate: String, $: () => view,
    document: {querySelector: () => null}, DPPCharts: {COLORS: {}, shortDate: String, timeChart() {}, stackBar() {}}, dppLastLog: () => last, DPPWeek: {mondayOf: () => '2026-12-21'}, DPP: {registerPage: (p) => { c.render = p.render; }},
    api: async () => ({series, weekly: [], monthly: [], insights: [{tone: 'warn', title: 'Registro incompleto', text: ''}], range: {from: '2026-10-25', to: '2026-12-23'}, targets: {protein: {}}, top_foods_kcal: [], top_foods_protein: [], summary: {complete_days: 0, workout_sessions: 0, streak_days: 0}}),
  };
  c.window = c;
  vm.runInContext(src('progress.js'), vm.createContext(c));
  await c.render();
  return view.innerHTML;
}

test('an empty range says since when and offers to look further back', async () => {
  const html = await progress([{date: '2026-12-23', meals: 0, weight: null}], '2026-07-06');
  assert.match(html, /Sin datos desde el 6 jul 2026/);
  assert.match(html, /dppProgressRange\(180\)/);
  assert.doesNotMatch(html, /pg-tiles|Registro incompleto/);
});

test('older than the longest range goes to the history, and a new installation has its own words', async () => {
  assert.match(await progress([], '2026-01-02'), /go\('history'\)/);
  assert.match(await progress([], ''), /Aún no hay nada que comparar/);
});

test('with one weight in the range the page is the usual one', async () => {
  assert.match(await progress([{date: '2026-12-23', meals: 0, weight: 80}], '2026-12-23'), /pg-tiles/);
});
