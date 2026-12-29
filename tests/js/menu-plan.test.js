// menu-plan.js: the weekly proposal and the shopping list, with recipe-info.js for real and the app helpers stubbed.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'static', 'js', 'features', f), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));

const MAINS = ['Pechuga de pollo', 'Merluza', 'Lentejas cocidas', 'Huevo entero', 'Ternera magra'];
const FOODS = [
  ...MAINS.map((name) => ({name, kcal: 130, protein: 20, sugar: 0, salt: 0.2, typical_g: name === 'Huevo entero' ? 60 : 150, purchased: 0})),
  {name: 'Tomate', kcal: 20, protein: 1, sugar: 3, salt: 0, typical_g: 150, purchased: 0},
  {name: 'Tomate frito', kcal: 80, protein: 1, sugar: 6, salt: 1, typical_g: 100, purchased: 0},
  {name: 'Arroz integral', kcal: 350, protein: 8, sugar: 1, salt: 0, typical_g: 80, purchased: 1},
  {name: 'Aceite de oliva', kcal: 884, protein: 0, sugar: 0, salt: 0, typical_g: 5, purchased: 0},
];
let id = 0;
const recipe = (category, items) => ({id: ++id, name: `${category} ${id}`, payload: JSON.stringify({recipe: true, category, items: items.map(([food, grams]) => ({food, grams}))})});
const TEMPLATES = ['desayuno', 'comida', 'merienda', 'cena'].flatMap((cat) => Array.from({length: 12}, (_, n) =>
  recipe(cat, [[MAINS[n % 5], cat === 'merienda' ? 60 : 150], ['Tomate', 100], ['Arroz integral', 20 + n], ['Aceite de oliva', 5]])));

function load({pantry = [], meals = []} = {}) {
  const ctx = {
    state: {templates: TEMPLATES, foods: FOODS, meals},
    normText: (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(),
    fmt: (n) => String(Math.round(n * 10) / 10).replace('.', ','),
    esc: String,
    byDate: (arr, d) => arr.filter((x) => x.date === d),
    foodByName: (n) => FOODS.find((f) => f.name === n),
    api: async () => ({pantry: {items: pantry}}),
    templateItems: (t) => JSON.parse(t.payload).items.map((i) => { const f = FOODS.find((x) => x.name === i.food), k = i.grams / 100; return {food_name: f.name, grams: i.grams, kcal: f.kcal * k, protein: f.protein * k, sugar: 0, salt: 0}; }),
    DPPWeek: {addDays: (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10)},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('recipe-info.js'), ctx);
  vm.runInContext(read('menu-plan.js'), ctx);
  return ctx;
}
const DAYS = Array.from({length: 7}, (_, i) => `2027-01-${String(11 + i)}`);
const EMPTY = () => ({days: {}, done: {}, extra: []});
const GOAL = {kcal: 1800, protein: 110};

test('a full week meets the target and does not repeat a dish within three days', () => {
  const c = load(), days = plain(c.DPPMenu.propose(DAYS, EMPTY(), GOAL)), menu = {...EMPTY(), days};
  const all = DAYS.flatMap((d) => Object.values(days[d]));
  assert.equal(all.length, 28);
  assert.deepEqual(plain(c.DPPMenu.propose(DAYS, EMPTY(), GOAL)), days, 'same week, same proposal');
  for (const d of DAYS) {
    const dishes = c.DPPMenu.SLOTS.map((s) => c.DPPMenu.dish(menu, d, s.id));
    const kcal = dishes.reduce((a, x) => a + x.kcal, 0);
    assert.ok(Math.abs(kcal - GOAL.kcal) < GOAL.kcal * 0.12, `${d}: ${Math.round(kcal)} kcal`);
    assert.equal(new Set(dishes.map((x) => x.t.id)).size, 4);
  }
  for (const s of c.DPPMenu.SLOTS) DAYS.slice(3).forEach((d, i) => assert.ok(!DAYS.slice(i, i + 3).some((p) => days[p][s.id].t === days[d][s.id].t), `${s.id} ${d} repeats within 3 days`));
});

test('only the gaps are filled, past meals of today are left alone and "another one" never returns the same dish', () => {
  const c = load(), mine = {t: TEMPLATES[15].id, x: 2}, menu = {...EMPTY(), days: {[DAYS[0]]: {lunch: mine}}};
  const days = plain(c.DPPMenu.propose(DAYS.slice(0, 1), menu, GOAL, {first: 1}));
  assert.deepEqual(Object.keys(days[DAYS[0]]).sort(), ['dinner', 'snack']);
  const seen = new Set([mine.t]);
  for (let n = 0; n < 11; n += 1) {
    const next = c.DPPMenu.propose(DAYS.slice(0, 1), menu, GOAL, {only: 'lunch', skip: seen})[DAYS[0]].lunch.t;
    assert.ok(!seen.has(next)); seen.add(next);
  }
});

test('what has been eaten off the menu leaves less for the rest of the day', () => {
  const total = (c) => { const menu = {...EMPTY(), days: c.DPPMenu.propose(DAYS.slice(0, 1), EMPTY(), GOAL, {first: 2})}; return c.DPPMenu.SLOTS.reduce((a, s) => a + (c.DPPMenu.dish(menu, DAYS[0], s.id)?.kcal || 0), 0); };
  assert.ok(total(load({meals: [{date: DAYS[0], name: 'Tapas', totals: {kcal: 1300, protein: 40}}]})) < total(load()) - 200);
});

test('without a target every dish is one portion', () => {
  const c = load(), days = plain(c.DPPMenu.propose(DAYS, EMPTY(), {kcal: 0, protein: 0}));
  assert.ok(Object.values(days).flatMap((d) => Object.values(d)).every((d) => d.x === 1));
});

test('the shopping list adds up portions, skips what is at home, eaten or past, and keeps ticks and extras', async () => {
  const eggs = recipe('comida', [['Huevo entero', 120], ['Tomate', 200], ['Arroz integral', 60], ['Aceite de oliva', 10]]), fish = recipe('cena', [['Merluza', 800], ['Tomate', 100], ['Tomate frito', 52]]);
  TEMPLATES.push(eggs, fish);
  const menu = {days: {[DAYS[0]]: {breakfast: {t: eggs.id, x: 1}, lunch: {t: eggs.id, x: 1.5}, dinner: {t: fish.id, x: 1}}, [DAYS[1]]: {lunch: {t: eggs.id, x: 1}, dinner: {t: fish.id, x: 1}}, '2027-02-01': {lunch: {t: fish.id, x: 1}}}, done: {Tomate: DAYS[0]}, extra: ['Hielo']};
  const c = load(), rows = (x) => plain(x.DPPMenu.shopping(DAYS, menu, 1)).map((g) => [g.aisle, ...g.rows.map((r) => `${r.name} ${r.qty}${r.done ? ' ok' : ''}`)]);
  assert.deepEqual(rows(c), [['Fruta y verdura', 'Tomate 700 g · 5 ud. ok'], ['Carne y pescado', 'Merluza 1,6 kg'], ['Huevos y lácteos', 'Huevo entero 300 g · 5 ud.'], ['Despensa', 'Tomate frito 105 g'], ['Añadido por ti', 'Hielo ']]);
  const eaten = load({pantry: [{name: 'Merluza', available: true, stock: 'ok'}, {name: 'Tomate frito', available: false, stock: 'out'}], meals: [{date: DAYS[0], name: eggs.name, totals: {kcal: 1}}]});
  await eaten.dppLoadPantryNames();
  assert.deepEqual(rows(eaten), [['Fruta y verdura', 'Tomate 400 g · 3 ud. ok'], ['Huevos y lácteos', 'Huevo entero 120 g · 2 ud.'], ['Despensa', 'Tomate frito 105 g'], ['Añadido por ti', 'Hielo ']]);
});

test('a deleted recipe leaves its slot empty and pantry names get a sensible group', () => {
  const c = load();
  assert.equal(c.DPPMenu.dish({...EMPTY(), days: {[DAYS[0]]: {lunch: {t: 99999, x: 1}}}}, DAYS[0], 'lunch'), null);
  assert.deepEqual(['Plátano', 'Tomate', 'Huevo entero', 'Merluza', 'Yogur natural', 'Arroz integral', 'Cacao puro en polvo'].map(c.DPPMenu.pantryCategory), ['fruit', 'vegetable', 'protein', 'protein', 'dairy', 'carb', 'other']);
});

test('a dish can be repeated later: lunch and dinner share their leftovers', () => {
  const r = (date, slot, days = DAYS.slice(0, 2)) => plain(load().DPPMenu.repeats(days, date, slot)).map((x) => `${DAYS.indexOf(x.date)} ${x.slot}`);
  assert.deepEqual(r(DAYS[0], 'lunch'), ['0 dinner', '1 lunch', '1 dinner']);
  assert.deepEqual(r(DAYS[0], 'dinner'), ['1 lunch', '1 dinner']);
  assert.deepEqual(r(DAYS[0], 'breakfast'), ['1 breakfast']);
  assert.deepEqual(r(DAYS[1], 'dinner'), []);
});
