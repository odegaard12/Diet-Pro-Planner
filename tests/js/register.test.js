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

test('usual meals: the most repeated at this time of day, with the last grams; what was eaten once, only when nothing repeats', () => {
  const meal = (id, date, time, name, ...foods) => ({id, date, time, name, items: foods.map((food_name) => ({food_name}))});
  const meals = [
    meal(1, '2027-01-01', '08:00', 'Desayuno', 'Avena', 'Leche'), meal(2, '2027-01-02', '08:00', 'Desayuno', 'Leche', 'Avena'),
    meal(3, '2027-01-03', '08:30', 'Desayuno', 'Pan'), meal(4, '2027-01-03', '09:00', 'Tostada de siempre', 'Pan', 'Tomate'),
    meal(5, '2027-01-03', '14:00', 'Comida', 'Arroz'), meal(6, '2027-01-04', '08:00', 'Cena', 'Sopa'), meal(7, '2027-01-04', '08:00', 'Desayuno'),
  ];
  assert.deepEqual(plain(load({meals}).usualMeals().map(({m, n}) => [m.id, n])), [[2, 2]]);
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

test('the amount can go first, in grams or in portions', () => {
  const read = (typed) => { const {terms, grams, units} = load({typed}).typedFood(); return plain([terms, grams, units]); };
  assert.deepEqual(read('60 avena'), [['avena'], 60, 0]);
  assert.deepEqual(read('200 g de pollo'), [['pollo'], 200, 0]);
  assert.deepEqual(read('2 huevos'), [['huevos'], 0, 2]);
  assert.deepEqual(read('Medio plátano'), [['platano'], 0, 0.5]);
  assert.deepEqual(read('10 g de miel'), [['miel'], 10, 0]);
});

test('a whole meal in one line: each part with its best match and what is missing', () => {
  const food = (id, name, typical_g) => ({id, name, typical_g, brand: ''});
  const list = (typed) => { const ctx = load({typed}); ctx.state = {meals: [], foods: [food(1, 'Clara de huevo', 100), food(2, 'Huevo entero', 60), food(3, 'Copos de avena', 50), food(4, 'Plátano', 120), food(5, 'Arroz con pollo y verduras', 300), food(6, 'Leche 1,5%', 200), food(7, 'Pollo crispy', 100), {...food(8, 'Pechuga de pollo', 150), brand: 'Genérico (aprox.)'}]}; ctx.foodUses = () => new Map(); return plain(ctx.typedList()?.map((x) => [x.food?.id ?? x.part, x.grams ?? 0]) ?? null); };
  assert.deepEqual(list('2 huevos, 60 avena y un plátano'), [[2, 120], [3, 60], [4, 120]]);
  assert.deepEqual(list('avena; caviar'), [[3, 50], ['caviar', 0]]);
  assert.deepEqual(list('pollo, huevo'), [[8, 150], [2, 60]]); // the plain food before a brand that starts with the word
  assert.equal(list('arroz con pollo y verduras'), null);
  assert.equal(list('leche 1,5%'), null);
  assert.equal(list('huevo'), null);
});
