// pantry.js: one tap changes the stock and saves itself; a failed save is kept and sent again when the network is back.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '../../static/js/features/pantry.js'), 'utf8');

function load(items) {
  const nodes = {}, on = {}, sent = [], toasts = [];
  const node = (sel) => (nodes[sel] ||= {innerHTML: '', value: '', focus() {}, addEventListener(type, fn) { this[type] = fn; }});
  const c = {
    console, clearTimeout, setTimeout: (fn) => { c.pending = fn; return 1; }, CSS: {escape: String}, page: 'pantry', online: true, sent, toasts, nodes,
    esc: String, normText: (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(), $: node, setTitle() {}, newClientId: () => String(sent.length), toast: (m) => toasts.push(m),
    api: async (url, opt) => { if (!opt) return {pantry: {items}}; if (!c.online) throw new Error('Sin conexión'); sent.push(JSON.parse(opt.body).items); return {}; },
    document: {querySelector: node, addEventListener: (type, fn) => { on[type] = fn; }}, addEventListener: (type, fn) => { on[type] = fn; },
    DPP: {registerPage: (p) => { c.render = p.render; }}, DPPMenu: {pantryCategory: () => 'protein'},
  };
  c.window = c;
  vm.runInContext(SRC, vm.createContext(c));
  c.tap = (dataset) => on.click({target: {closest: () => ({dataset})}});
  c.flush = async () => { c.pending(); await new Promise(setImmediate); };
  c.back = async () => { c.online = true; on.online(); await new Promise(setImmediate); };
  return c;
}
const RICE = {id: 'a', name: 'Arroz', available: false, stock: 'out', category: 'carb'};

test('one tap on Hay saves the food as available', async () => {
  const c = load([{...RICE}]);
  await c.render(); c.tap({stock: 'ok', id: 'a'}); await c.flush();
  assert.equal(c.sent.length, 1);
  assert.deepEqual([c.sent[0][0].available, c.sent[0][0].stock], [true, 'ok']);
});

test('adding a food that is already there does not repeat it', async () => {
  const c = load([{...RICE}]);
  await c.render(); c.tap({add: 'ARROZ'}); c.tap({add: 'Merluza'}); await c.flush();
  assert.deepEqual(c.sent[0].map((i) => [i.name, i.stock]), [['Arroz', 'ok'], ['Merluza', 'ok']]);
});

test('without connection nothing is lost: it is sent when the network is back', async () => {
  const c = load([{...RICE}]);
  await c.render(); c.online = false; c.tap({stock: 'low', id: 'a'}); await c.flush();
  assert.equal(c.sent.length, 0);
  assert.match(c.toasts.at(-1), /no se ha guardado/);
  await c.render(); // coming back to the page must not read the old list over the unsent change
  await c.back();
  assert.equal(c.sent[0][0].stock, 'low');
});
