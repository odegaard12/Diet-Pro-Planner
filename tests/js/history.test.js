// history.js: the search finds a dish by its name, its foods or its notes, whatever the accents.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (f) => fs.readFileSync(path.join(__dirname, '../../static/js', f), 'utf8');
const src = read('core/workouts.js') + read('features/history.js');

function open(meals, workouts) {
  const els = {};
  const c = {state: {meals, workouts}, needHistory: () => {}, matches: (q, ...t) => { const n = (v) => String(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return n(q).split(/\s+/).every((w) => n(t.join(' ')).includes(w)); }, $: (s) => (els[s] ||= {}), today: () => '2027-03-10', esc: String, fmt: String,
    foodAmount: (i) => `${i.food_name} ${i.grams} g`, normText: (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()};
  c.window = c;
  vm.runInContext(src, vm.createContext(c));
  c.renderHistory();
  return {c, lead: () => els['#histLead'].textContent, list: () => els['#histList'].innerHTML, view: () => els['#view'].innerHTML};
}
const meal = (id, date, name, foods, notes) => ({id, date, time: '14:00', name, notes, items: foods.map((f) => ({food_name: f, grams: 100})), totals: {kcal: 500, protein: 30}});
const MEALS = [meal(1, '2027-03-10', 'Comida', ['Salmón', 'Arroz']), meal(2, '2027-03-09', 'Crema de calabacín', ['Calabacín']), meal(3, '2027-02-01', 'Cena', ['Tortilla'], 'con salmón ahumado')];
const RUNS = [{id: 1, date: '2027-03-08', name: 'Pádel', minutes: 60, kcal: 400}];

test('without a search everything is there, with the totals of the day', () => {
  const h = open(MEALS, RUNS);
  assert.match(h.lead(), /^3 comidas y 1 entreno\. /);
  assert.equal(h.list().match(/hist-row/g).length, 4);
  assert.doesNotMatch(h.list(), /hist-total" hidden/);
});

test('by food, by note and without accents; the totals of the day would be wrong, so they hide', () => {
  const h = open(MEALS, RUNS);
  h.c.dppHistorySearch('salmon');
  assert.equal(h.lead(), '2 comidas · la última vez, hoy');
  assert.equal(h.list().match(/hist-row/g).length, 2);
  assert.equal(h.list().match(/hist-total" hidden/g).length, 2);
  h.c.dppHistorySearch('padel');
  assert.match(h.lead(), /^1 entreno · la última vez, /);
});

test('nothing found says so, and an empty search brings everything back', () => {
  const h = open(MEALS, RUNS);
  h.c.dppHistorySearch('pizza');
  assert.equal(h.lead(), 'No hay nada con esa búsqueda.');
  assert.equal(h.list(), '');
  h.c.dppHistorySearch('  ');
  assert.match(h.lead(), /^3 comidas/);
});

test('a new app says where to start instead of offering a search', () => assert.match(open([], []).view(), /Todavía no hay nada apuntado/));

test('a workout typed by hand opens to be corrected; one from Strava does not', () => {
  const h = open([], [{...RUNS[0], id: 7}, {...RUNS[0], id: 8, source: 'strava'}]);
  assert.match(h.list(), /editWorkout\(7\)/);
  assert.doesNotMatch(h.list(), /editWorkout\(8\)/);
});

test('a day with only sport does not say that nothing was eaten, and its workout is told in Spanish', () => {
  const h = open([], [{id: 9, date: '2027-03-08', time: '18:00', name: 'Run', minutes: 50.4, kcal: 612, source: 'strava', notes: 'Strava · Vuelta al río · id=123 · kcal desde detalle Strava'}]);
  const text = h.list().replaceAll('\u00a0', ' ');
  assert.match(text, /hist-total">612 kcal de entreno</);
  assert.match(text, /<b>Carrera<\/b>.*50 min · 612 kcal.*Vuelta al río</s);
  assert.doesNotMatch(text, /g prot|id=123|detalle/);
  h.c.dppHistorySearch('carrera');
  assert.match(h.lead(), /^1 entreno · /);
});

test('only one kind, only one month', () => {
  const h = open(MEALS, RUNS);
  assert.match(h.view(), /value="2027-02"/);
  h.c.dppHistoryFilter('kind', 'food'); h.c.dppHistoryFilter('month', '2027-03');
  assert.match(h.lead(), /^2 comidas\. /);
  h.c.dppHistoryFilter('kind', 'sport');
  assert.match(h.lead(), /^1 entreno\. /);
  assert.match(h.list(), /hist-total" hidden/); // the day also had meals: its total would be wrong
});

test('a month tells its averages, without today nor the days marked as incomplete', () => {
  const days = ['2027-03-10', '2027-03-09', '2027-03-08', '2027-03-07', '2027-03-06'].map((d, i) => ({...meal(i + 1, d, 'Comida', ['Arroz']), totals: {kcal: d.endsWith('06') ? 100 : 2000 + i, protein: 100}}));
  const h = open(days, []);
  assert.doesNotMatch(h.lead(), /De media/);
  h.c.state.incomplete_days = ['2027-03-06'];
  h.c.dppHistoryFilter('month', '2027-03');
  assert.match(h.lead(), /De media, 2\.?002\u00a0kcal y 100\u00a0g/);
});
