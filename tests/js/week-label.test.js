// sport.js: the name of a week, also when it starts in one year and ends in the next.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '../../static/js/features/sport.js'), 'utf8');
const localIso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const label = (today, monday) => {
  const c = {today: () => today, localIso, DPP: {registerPage() {}}};
  c.window = c;
  vm.runInContext(src, vm.createContext(c));
  return c.DPPWeek.weekLabel(monday);
};

test('the year shows only where it is not the current one', () => {
  assert.equal(label('2026-12-31', '2026-12-28'), 'Esta semana');
  assert.equal(label('2026-12-24', '2026-12-14'), '14 – 20 dic');
  assert.equal(label('2026-12-24', '2026-12-28'), '28 dic – 3 ene 2027');
  assert.equal(label('2027-01-04', '2026-12-28'), '28 dic 2026 – 3 ene');
  assert.equal(label('2027-01-04', '2026-12-21'), '21 – 27 dic 2026');
  assert.equal(label('2028-02-01', '2026-12-28'), '28 dic 2026 – 3 ene 2027');
});
