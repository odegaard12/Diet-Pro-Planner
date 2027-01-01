// progress.js: the last finished year told in one sentence.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const c = {localStorage: {getItem: () => null}, DPP: {registerPage() {}}, kgText: (v) => Number(v).toLocaleString('es-ES', {minimumFractionDigits: 1, maximumFractionDigits: 1})};
c.window = c;
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../static/js/features/progress.js'), 'utf8'), vm.createContext(c));
const month = (m, meals, days, workouts, min, first, last) => ({month: m, meals, logged_days: days, workouts, workout_min: min, first_weight: first, last_weight: last});
const line = (...months) => c.dppYearLine(months, '2027').replace(/\u00a0/g, ' ');

test('adds up the months of the last finished year, never the current one', () => {
  assert.equal(line(month('2026-11', 90, 30, 10, 600, 75.1, 72), month('2026-12', 1, 1, 1, 45, null, null), month('2027-01', 50, 9, 9, 90, 60, 59)),
    'En 2026 apuntaste 91 comidas en 31 días, hiciste 11 entrenos (11 horas) y pasaste de 75,1 a 72,0 kg.');
});

test('leaves out what there is not, and the joining word is right', () => {
  assert.equal(line(month('2026-12', 1, 1, 1, 20, 70, 70)), 'En 2026 apuntaste 1 comida en 1 día e hiciste 1 entreno.');
  assert.equal(line(month('2026-12', 0, 0, 0, 0, 75.1, 74)), 'En 2026 pasaste de 75,1 a 74,0 kg.');
  assert.equal(line(month('2027-01', 50, 9, 9, 90, 60, 59)), '');
});
