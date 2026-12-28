// Recipes by how often they are made, and what is left of today to choose one that fits.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'static', 'js', 'features', 'recipes.js'), 'utf8');
function load(day, meals = []) {
  const window = {matchMedia: () => ({matches: false}), dppDay: () => day};
  vm.runInContext(source, vm.createContext({window, state: {foods: [], templates: [], meals}, today: () => '2026-12-01'}));
  return window;
}

test('what is left today is never negative, and unknown without a target', () => {
  assert.equal(load({target: 2000, kcal: 1400.4}).dppLeftToday(), 600);
  assert.equal(load({target: 2000, kcal: 2300}).dppLeftToday(), 0);
  assert.equal(load({target: 0, kcal: 500}).dppLeftToday(), null);
});
test('counts the meals logged with the name of each recipe', () => {
  const made = load({}, [{name: 'Tortilla'}, {name: 'Cena'}, {name: 'Tortilla'}]).dppTimesMade();
  assert.equal(made.get('Tortilla'), 2);
  assert.equal(made.get('Lentejas'), undefined);
});
