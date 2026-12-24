// progress.js: the last finished week told in one sentence.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const c = {localStorage: {getItem: () => null}, DPP: {registerPage() {}}};
c.window = c;
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../static/js/features/progress.js'), 'utf8'), vm.createContext(c));
const week = (iso, days, kcal, protein, min, trend) => ({week: iso, logged_days: days, avg_kcal: kcal, avg_protein: protein, workout_min: min, trend_end: trend});
const line = (...weeks) => c.dppWeekLine(weeks, '2026-12-21').replace(/\u00a0/g, ' ');

test('compares the last finished week with the one before, never the current one', () => {
  assert.equal(line(week('2026-12-07', 7, 1679, 120, 241, 69), week('2026-12-14', 6, 1500, 114, 251, 68.5), week('2026-12-21', 4, 900, 50, 10, 68)),
    'La semana pasada comiste 1.500 kcal al día (179 kcal menos que la anterior), con 114 g de proteína (6 g menos) y 251 min de deporte (10 min más). El peso, −0,5 kg de tendencia.');
  assert.match(line(week('2026-12-07', 7, 1500, 120, 0, null), week('2026-12-14', 7, 1500, 120, 0, 68)), /\(igual que la anterior\).*\(igual\)\.$/);
});

test('says nothing when a week has too few days to compare', () => {
  assert.equal(line(week('2026-12-07', 3, 1679, 120, 241, 69), week('2026-12-14', 7, 1500, 114, 251, 68.5)), '');
  assert.equal(line(week('2026-12-14', 7, 1500, 114, 251, 68.5)), '');
});
