// sport-week.js: repeating a week moves each plan seven days and leaves out what was cancelled or falls on a day already gone.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'static', 'js', 'features', 'sport-week.js'), 'utf8');

test('a week is repeated seven days later, as a plain plan', () => {
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const ctx = {DPPWeek: {addDays, mondayOf: (d) => d, weekLabel: String}, DPP: {registerPage() {}}, today: () => '2026-12-28'};
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  const got = JSON.parse(JSON.stringify(ctx.dppNextWeek([
    {id: 7, date: '2026-12-29', time: '19:00', title: 'Pádel', sport_type: 'Pádel', minutes: 90, intensity: 'hard', status: 'completed', matched_workout: {id: 3}, manual_status: 'planned'},
    {id: 6, date: '2026-12-20', title: 'Carrera', manual_status: 'planned'},
    {id: 8, date: '2026-12-30', title: 'Bici', manual_status: 'cancelled'},
  ])));
  assert.deepEqual(got, [{date: '2027-01-05', time: '19:00', title: 'Pádel', sport_type: 'Pádel', minutes: 90, intensity: 'hard'}]);
});
