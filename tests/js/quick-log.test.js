// quick-log.js with meal-text.js: one line on "Hoy" is a meal or a weight, saved with one tap. The helpers of the app are stubbed.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = ['meal-text.js', 'quick-log.js'].map((f) => fs.readFileSync(path.join(__dirname, '../../static/js/features', f), 'utf8')).join('\n');

function load() {
  const sent = [], box = {innerHTML: '', focus() {}, blur() {}}, food = (id, name, typical_g) => ({id, name, typical_g, kcal: 100, protein: 10, brand: ''});
  const ctx = {sent, box, document: {activeElement: null}, queueMicrotask() {}, $: () => box, esc: String, fmt: String, kgText: (v) => String(v).replace('.', ','),
    normText: (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(), foodUses: () => new Map(), state: {foods: [food(1, 'Huevo entero', 60), food(2, 'Café solo', 50), food(3, 'Sopa', 300)], meals: []},
    calcFood: (f, grams) => ({food_id: f.id, kcal: f.kcal * grams / 100}), today: () => '2027-01-02', nowHM: () => '09:30', mealTypeNow: () => 'Desayuno', mealItems: [], mealDraft: {}, putFood: (f, g) => ctx.mealItems.push([f.id, g]),
    go: (p) => sent.push(p), openGuess: (n) => sent.push('calorías de ' + n), toast: (m) => sent.push(m), load: async () => {}, busy: (b, fn) => fn(), storeWeight: async (w) => sent.push(w), apiQueued: async (p, b) => sent.push([p, b])};
  ctx.window = ctx;
  vm.runInNewContext(SRC, ctx);
  return ctx;
}
const plain = (x) => JSON.parse(JSON.stringify(x));

test('a meal: what was understood, one button with its name and calories, and it is sent', async () => {
  const c = load(); c.DPPQuick.read('Cené sopa y 2 huevos');
  assert.match(c.box.innerHTML, /Guardar cena · 420\u00a0kcal[\s\S]*Sopa[\s\S]*Huevo entero/);
  c.DPPQuick.save({preventDefault() {}}); await null; await null;
  assert.deepEqual(plain(c.sent[0]), ['/api/meals', {date: '2027-01-02', time: '09:30', name: 'Cena', notes: '', items: [{food_id: 3, food_name: 'Sopa', grams: 300}, {food_id: 1, food_name: 'Huevo entero', grams: 120}]}]);
});

test('what is not in the catalogue is said, and can go by its calories', () => {
  const c = load(); c.DPPQuick.read('café, empanada de xoubas');
  assert.match(c.box.innerHTML, /Guardar desayuno sin eso[\s\S]*«empanada de xoubas» no está en tu catálogo/);
  c.DPPQuick.adjust();
  assert.deepEqual(plain([c.mealItems, c.sent]), [[[2, 50]], ['register', 'calorías de empanada de xoubas']]);
});

test('a weight is told from a food, and nothing is saved by mistake', () => {
  const c = load();
  assert.deepEqual(['82,4', '82.45 kg', 'peso 82', 'Peso: 82,4 kilos', 'he pesado 82,4'].map(c.DPPQuick.weightIn), [82.4, 82.45, 82, 82.4, 82.4]);
  assert.deepEqual(['82', '60 avena', '2,5 kg', '999 kg', '', 'pollo 82,4', '5,5'].map(c.DPPQuick.weightIn), [0, 0, 0, 0, 0, 0, 0]);
  c.DPPQuick.read('82,4'); assert.match(c.box.innerHTML, /Guardar peso: 82,4\u00a0kg/);
  c.DPPQuick.save({preventDefault() {}}); assert.equal(c.sent[0].kg, 82.4);
  c.DPPQuick.read('hu'); assert.equal(c.box.innerHTML, '');
});
