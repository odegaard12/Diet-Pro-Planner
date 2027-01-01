// workouts.js: sports in Spanish, the title given on Strava without its jargon, and the same session logged twice. Invented data.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (...p) => fs.readFileSync(path.join(__dirname, '..', '..', 'static', 'js', ...p), 'utf8');
const ctx = {fmt: (n) => String(n), normText: (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), today: () => '2027-01-08', localIso: (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)};
ctx.window = ctx;
vm.runInContext(read('core', 'workouts.js') + read('features', 'sport.js'), vm.createContext(ctx));
const W = ctx.DPPWorkout, plain = (s) => s.replaceAll('\u00a0', ' ');
const strava = (name, title) => ({name, source: 'strava', notes: `Strava · ${title} · id=12345 · kcal desde detalle Strava`});

test('the sport is in Spanish; a name written by hand stays as it is', () => {
  assert.deepEqual(['Padel', 'WeightTraining', 'TrailRun', 'Cinta andando', ''].map(W.kind), ['Pádel', 'Fuerza', 'Carrera de montaña', 'Cinta andando', 'Entreno']);
});

test('from Strava only its title is shown, and not when it repeats the sport', () => {
  assert.equal(W.about(strava('Run', 'Vuelta al río · con viento')), 'Vuelta al río · con viento');
  assert.equal(W.about(strava('Padel', 'pádel')), '');
  assert.equal(W.about({name: 'Run', notes: 'Strava · id=12345'}), '');
  assert.equal(W.about({name: 'Fuerza', notes: ' Piernas '}), 'Piernas');
  assert.equal(W.strava({notes: 'Strava · X · id=1'}), true); // an old row without its source
});

test('minutes without decimals, and hours from two on', () => {
  assert.deepEqual([34.1, 119.4, 120, 524.5, 0].map((m) => plain(W.dur(m))), ['34 min', '119 min', '2 h', '8 h 45 min', '0 min']);
});

test('two that share more than half of the longer one are the same session', () => {
  const w = (id, date, time, minutes) => ({id, date, time, minutes});
  const ids = (l) => JSON.parse(JSON.stringify(W.twins(l).map((p) => p.map((x) => x.id))));
  assert.deepEqual(ids([w(1, '2027-01-02', '18:00', 60), w(2, '2027-01-02', '18:02', 52), w(3, '2027-01-03', '18:00', 60)]), [[1, 2]]);
  assert.deepEqual(ids([w(1, '2027-01-02', '18:00', 65), w(2, '2027-01-02', '18:45', 15)]), []); // fifteen minutes of bike at the end of the gym
  assert.deepEqual(ids([w(1, '2027-01-02', '18:00', 60), w(2, '2027-01-02', '19:00', 60), w(4, '2027-01-02', '', 60)]), []);
});

test('hours per week: Monday to Sunday up to this one, and a mean of whole weeks only', () => {
  const weeks = ctx.DPPWeek.weeks([{date: '2027-01-08', minutes: 30}, {date: '2027-01-03', minutes: 60}, {date: '2026-12-28', minutes: 60}, {date: '2026-12-22', minutes: 240}, {date: '2026-11-01', minutes: 999}], 4);
  assert.deepEqual(JSON.parse(JSON.stringify(weeks.map((x) => [x.week, x.minutes]))), [['2026-12-14', 0], ['2026-12-21', 240], ['2026-12-28', 120], ['2027-01-04', 30]]);
  assert.equal(plain(ctx.DPPWeek.meanLine(weeks)), 'De media, 3 h a la semana.');
  assert.equal(ctx.DPPWeek.meanLine(weeks.slice(2)), '');
});
