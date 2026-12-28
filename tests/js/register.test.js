// register.js: "pollo 150" in the search box and the usual meals of this time of day, with the app helpers stubbed.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'static', 'js', 'features', 'register.js'), 'utf8');

function load({typed = '', meals = [], hour = 9} = {}) {
  const ctx = {
    normText: (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(),
    $: () => ({value: typed}),
    state: {meals},
    Date: class extends Date { getHours() { return hour; } },
  };
  ctx.window = ctx;
  vm.runInNewContext(SRC, ctx);
  return ctx;
}
const plain = (x) => JSON.parse(JSON.stringify(x));

test('a number after the food is its grams', () => {
  const read = (typed) => { const {terms, grams} = load({typed}).typedFood(); return plain([terms, grams]); };
  assert.deepEqual(read('Pollo 150'), [['pollo'], 150]);
  assert.deepEqual(read(' pechuga  de pollo 150 g '), [['pechuga', 'de', 'pollo'], 150]);
  assert.deepEqual(read('queso 0% 40gr'), [['queso', '0%'], 40]);
  assert.deepEqual(read('yogur 0%'), [['yogur', '0%'], 0]);
  assert.deepEqual(read('yogur 0'), [['yogur', '0'], 0]);
  assert.deepEqual(read('150'), [['150'], 0]);
  assert.deepEqual(read('8410000000000'), [['8410000000000'], 0]);
  assert.deepEqual(read(''), [[], 0]);
});

test('usual meals: the most repeated at this time of day, with the last grams', () => {
  const meal = (id, date, time, name, ...foods) => ({id, date, time, name, items: foods.map((food_name) => ({food_name}))});
  const meals = [
    meal(1, '2027-01-01', '08:00', 'Desayuno', 'Avena', 'Leche'), meal(2, '2027-01-02', '08:00', 'Desayuno', 'Leche', 'Avena'),
    meal(3, '2027-01-03', '08:30', 'Desayuno', 'Pan'), meal(4, '2027-01-03', '09:00', 'Tostada de siempre', 'Pan', 'Tomate'),
    meal(5, '2027-01-03', '14:00', 'Comida', 'Arroz'), meal(6, '2027-01-04', '08:00', 'Cena', 'Sopa'), meal(7, '2027-01-04', '08:00', 'Desayuno'),
  ];
  assert.deepEqual(plain(load({meals}).usualMeals().map(({m, n}) => [m.id, n])), [[2, 2], [3, 1], [4, 1]]);
  assert.deepEqual(plain(load({meals, hour: 14}).usualMeals().map(({m, n}) => [m.id, n])), [[5, 1]]);
});

test('after midnight it is still dinner, not breakfast', () => {
  assert.deepEqual([0, 4, 5, 11, 12, 16, 20, 23].map((h) => load().mealTypeNow(h)), ['Cena', 'Cena', 'Desayuno', 'Desayuno', 'Comida', 'Merienda', 'Cena', 'Cena']);
});

test('a dish known only by its calories: named, marked and with a sane protein', () => {
  const g = load().guessItem;
  assert.deepEqual(plain(g(' Kebab ', 750, 35)), {food_id: null, food_name: 'Kebab (a ojo)', grams: 100, kcal: 750, protein: 35, carbs: 0, fat: 0, sugar: 0, salt: 0});
  assert.equal(g('', 100, 90).food_name, 'Comida (a ojo)');
  assert.equal(g('', 100, 90).protein, 25);
  assert.equal(g('', 100, NaN).protein, 0);
});
