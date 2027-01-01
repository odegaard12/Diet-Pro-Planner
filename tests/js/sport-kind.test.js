// sport.js: the line above the table when only one exercise is shown. app.js: the waist against half of the height.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (...p) => fs.readFileSync(path.join(__dirname, '..', '..', 'static', ...p), 'utf8');
const plain = (s) => s.replaceAll('\u00a0', ' ');

test('one exercise: totals and the longest session, in km when there are any', () => {
  const ctx = {today: () => '2026-12-28', fmt: (n) => String(n).replace('.', ','), normText: (v) => v.toLowerCase()};
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('js', 'core', 'workouts.js') + read('js', 'features', 'sport.js'), ctx);
  const line = (l) => plain(ctx.DPPWeek.kindLine(l));
  assert.equal(line([{date: '2026-12-01', minutes: 48, distance_km: 9.2}, {date: '2025-05-03', minutes: 60, distance_km: 12.4}]), '2 sesiones · 108 min · 21,6 km. La más larga, 12,4 km el 3 de mayo de 2025');
  assert.equal(line([{date: '2026-12-01', minutes: 60}, {date: '2026-12-03', minutes: 90}]), '2 sesiones · 2 h 30 min. La más larga, 90 min el 3 de diciembre');
  assert.equal(line([{date: '2026-12-01', minutes: 60}]), '1 sesión · 60 min');
});

test('the waist is compared with half of the height, and only when both are known', () => {
  const ctx = {kgText: (n) => String(n).replace('.', ',')};
  vm.createContext(ctx);
  vm.runInContext(/function waistRatio[\s\S]+?\n}/.exec(read('app.js'))[0], ctx);
  assert.match(plain(ctx.waistRatio(84, 175)), /menos de la mitad de tu altura \(87,5 cm\)/);
  assert.match(plain(ctx.waistRatio(91.5, 175)), /no llegue a la mitad de tu altura: 87,5 cm/);
  assert.match(ctx.waistRatio(87.5, 175), /no llegue/);
  assert.equal(ctx.waistRatio(84, undefined), '');
});
