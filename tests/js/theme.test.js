// theme.js: dark unless this device says otherwise; "auto" follows the device, also when it changes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '../../static/js/core/theme.js'), 'utf8');

function open(saved, deviceLight, broken) {
  const store = saved ? {tema: saved} : {}, system = {matches: deviceLight, addEventListener: (_, fn) => { system.fire = fn; }};
  const c = {store, system, document: {documentElement: {dataset: {}}, querySelector: () => null}, matchMedia: () => system,
    localStorage: {getItem: (k) => { if (broken) throw new Error('blocked'); return store[k] || null; }, setItem: (k, v) => { if (broken) throw new Error('blocked'); store[k] = v; }}};
  c.window = c;
  vm.runInContext(src, vm.createContext(c));
  c.now = () => c.document.documentElement.dataset.theme;
  return c;
}

test('dark by default, even on a light device', () => assert.equal(open(null, true).now(), 'dark'));

test('the choice is applied at once and remembered', () => {
  const c = open(null, false);
  c.dppTheme('light');
  assert.equal(c.now(), 'light');
  assert.equal(open(c.store.tema, false).now(), 'light');
});

test('auto follows the device when it changes', () => {
  const c = open('auto', true);
  assert.equal(c.now(), 'light');
  c.system.matches = false; c.system.fire();
  assert.equal(c.now(), 'dark');
});

test('with storage blocked it still works until the page closes', () => {
  const c = open(null, false, true);
  c.dppTheme('light');
  assert.equal(c.now(), 'light');
});
