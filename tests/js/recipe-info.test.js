// recipe-info.js: the "sana" rules and the pantry matching, with the app helpers stubbed.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'static', 'js', 'features', 'recipe-info.js'), 'utf8');

function load({foods, pantry}) {
  const ctx = {
    normText: (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(),
    esc: (v) => String(v),
    foodByName: (n) => foods.find((f) => f.name === n),
    api: async () => ({pantry: {items: pantry}}),
    templateItems: (t) => JSON.parse(t.payload).items.map((i) => {
      const f = foods.find((x) => x.name === i.food); const k = i.grams / 100;
      return {food_name: f.name, grams: i.grams, kcal: f.kcal * k, protein: f.protein * k, sugar: f.sugar * k, salt: f.salt * k};
    }),
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return ctx;
}

const FOODS = [
  {name: 'Pechuga de pollo', kcal: 110, protein: 23, sugar: 0, salt: 0.2, purchased: 0},
  {name: 'Huevo entero', kcal: 143, protein: 12.6, sugar: 0.4, salt: 0.3, purchased: 0},
  {name: 'Bizcocho', kcal: 400, protein: 5, sugar: 40, salt: 0.5, purchased: 1},
  {name: 'Aceite de oliva', kcal: 884, protein: 0, sugar: 0, salt: 0, purchased: 0},
];
const tpl = (items, guide) => ({payload: JSON.stringify({items, guide})});

test('a balanced dish is sana and a sugary one lists why not', () => {
  const c = load({foods: FOODS, pantry: []});
  const good = c.dppRecipeInfo(tpl([{food: 'Pechuga de pollo', grams: 150}, {food: 'Aceite de oliva', grams: 5}], {tiempo_min: 20, dificultad: 'fácil'}), 'comida');
  assert.equal(good.ok, true);
  assert.equal(good.mins, 20);
  const bad = c.dppRecipeInfo(tpl([{food: 'Bizcocho', grams: 200}], {}), 'comida');
  assert.equal(bad.ok, false);
  assert.ok(bad.fails.some((f) => /azúcar/.test(f)));
});

test('pantry words match catalog names; oil and bought foods count as at home', async () => {
  const c = load({foods: FOODS, pantry: [{name: 'Pollo', available: true, stock: 'ok'}, {name: 'Huevos', available: true, stock: 'out'}]});
  await c.dppLoadPantryNames();
  const i = c.dppRecipeInfo(tpl([{food: 'Pechuga de pollo', grams: 100}, {food: 'Huevo entero', grams: 60}, {food: 'Aceite de oliva', grams: 5}, {food: 'Bizcocho', grams: 20}], {}), 'comida');
  assert.deepEqual(Array.from(i.missing), ['Huevo entero']);
  assert.equal(c.dppRecipeLine(i), 'te falta huevo entero');
});

test('a word in common is not enough: fried tomato, stock and short names', async () => {
  const c = load({foods: FOODS, pantry: ['Pollo', 'Tomate frito', 'Ajo'].map((name) => ({name, available: true, stock: 'ok'}))});
  await c.dppLoadPantryNames();
  assert.deepEqual(['Muslo de pollo sin piel', 'Caldo de pollo', 'Tomate', 'Tomate frito', 'Ajo', 'Cebolla'].map(c.dppAtHome), [true, false, false, true, true, false]);
});

test('foods packed in oil do not count as oil', () => {
  const foods = [...FOODS, {name: 'Sardinas en aceite (escurridas)', kcal: 200, protein: 24, sugar: 0, salt: 1, purchased: 0}];
  const c = load({foods, pantry: []});
  const i = c.dppRecipeInfo(tpl([{food: 'Sardinas en aceite (escurridas)', grams: 100}, {food: 'Aceite de oliva', grams: 5}], {}), 'comida');
  assert.equal(i.ok, true);
});

test('what is missing goes by name up to two things', () => {
  const c = load({foods: FOODS, pantry: []});
  assert.equal(c.dppMissingText(['Pechuga de pollo']), 'falta pechuga de pollo');
  assert.equal(c.dppMissingText(['Arroz blanco (crudo)', 'Huevo entero']), 'faltan arroz blanco y huevo entero');
  assert.equal(c.dppMissingText(['a', 'b', 'c']), 'faltan 3');
});

test('what runs out in the pantry is offered once, out of stock first', async () => {
  const c = load({foods: FOODS, pantry: [
    {name: 'Arroz', available: true, stock: 'low'}, {name: 'Pollo', available: false, stock: 'out'}, {name: 'Leche', available: true, stock: 'ok'},
    {name: 'Huevos', available: false, stock: 'out'}, {name: 'Merluza', available: false, stock: 'out', priority: 'avoid'}]});
  await c.dppLoadPantryNames();
  assert.deepEqual(JSON.parse(JSON.stringify(c.dppRunningOut(['Huevo entero']))), [{name: 'Pollo', out: true}, {name: 'Arroz', out: false}]);
});
