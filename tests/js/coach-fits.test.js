// home.js: when "Hoy" lets the coach propose a plate.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function fits({slot = 1, next = null, day = '2026-12-26', free = 900} = {}) {
  const c = {console, today: () => '2026-12-26', document: {addEventListener() {}}, addEventListener() {}, DPPMenu: {slotNow: () => slot}, dppMenuNext: () => next};
  c.window = c;
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../static/js/features/home.js'), 'utf8'), vm.createContext(c));
  return c.dppCoachFits(day, free);
}

test('lunch and dinner with energy left and no dish in the menu', () => {
  assert.equal(fits(), true);
  assert.equal(fits({slot: 3}), true);
});

test('not against the menu, for a snack, on a past day or with little left', () => {
  for (const x of [{next: {id: 'cena'}}, {slot: 0}, {slot: 2}, {day: '2026-12-25'}, {free: 200}]) assert.equal(fits(x), false, JSON.stringify(x));
});
