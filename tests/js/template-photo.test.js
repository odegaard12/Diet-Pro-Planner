// A template without its own photo borrows the picture of its main ingredient, or of a product that is the same food.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'static', f), 'utf8');
function photoOf(foods) {
  const state = {foods, templates: []};
  const ctx = vm.createContext({
    state, window: {matchMedia: () => ({matches: false})},
    normText: (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(),
    foodById: (id) => foods.find((f) => f.id === id),
    templateItems: (t) => t.items.map(([name, grams]) => { const f = foods.find((x) => x.name === name); return f && {food_id: f.id, food_name: name, protein: f.protein * grams / 100}; }).filter(Boolean),
  });
  vm.runInContext(read('js/features/recipes.js'), ctx);
  return (...items) => ctx.window.dppFoodPhoto({items})?.name || null;
}
module.exports = {photoOf};

let id = 0;
const food = (name, protein, photo_v = 0) => ({id: ++id, name, protein, photo_v});
const pick = photoOf([
  food('Lentejas cocidas', 9), food('Lentejas cocidas · Marca', 9, 1),
  food('Merluza', 17), food('Merluza Empanada · Marca', 12, 1),
  food('Queso fresco tipo Burgos', 12), food('3 quesos · Marca', 20, 1),
  food('Huevo entero', 12.6), food('Huevos camperos · Marca', 12.6, 1),
  food('Aceite de oliva', 0, 1), food('Arroz seco', 7, 1),
]);

test('uses a product that is the same food', () => {
  assert.equal(pick(['Lentejas cocidas', 200]), 'Lentejas cocidas · Marca');
  assert.equal(pick(['Huevo entero', 120]), 'Huevos camperos · Marca');
});
test('never shows a different product', () => {
  assert.equal(pick(['Merluza', 200]), null);
  assert.equal(pick(['Queso fresco tipo Burgos', 100]), null);
});
test('a side ingredient or the oil never stands for the dish', () => {
  assert.equal(pick(['Merluza', 200], ['Aceite de oliva', 10]), null);
  assert.equal(pick(['Merluza', 200], ['Arroz seco', 80], ['Aceite de oliva', 10]), null);
});
