// sw.js: what stays in the phone. Cache and network are faked.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '../../static/sw.js'), 'utf8');

async function visit(url, mode) {
  const on = {}, kept = [], ctx = {URL, Request: class {}, Response, Promise, Date, setTimeout, clearTimeout,
    caches: {open: async () => ({put: (k) => kept.push(k.url || k), match: async () => undefined, addAll: async () => {}}), match: async () => undefined, keys: async () => []},
    fetch: async () => ({ok: true, redirected: false, headers: new Headers(), clone() { return this; }})};
  ctx.self = {addEventListener: (n, f) => { on[n] = f; }, location: {origin: 'https://pi.test'}, skipWaiting() {}, clients: {claim() {}}};
  vm.runInNewContext(SRC, ctx);
  let answered = false; const wait = [];
  on.fetch({request: {url: 'https://pi.test' + url, method: 'GET', mode}, respondWith: (p) => { answered = true; wait.push(p); }, waitUntil: (p) => wait.push(p)});
  await Promise.all(wait); await new Promise((r) => setImmediate(r));
  return [answered, kept];
}

test('the page is kept to open without connection; a download never takes its place', async () => {
  assert.deepEqual(await visit('/', 'navigate'), [true, ['/']]);
  for (const file of ['/api/backup/download', '/api/export/meals.csv', '/uploads/food-1.jpg']) assert.deepEqual(await visit(file, 'navigate'), [false, []]);
  assert.deepEqual(await visit('/api/profile', 'cors'), [true, ['https://pi.test/api/profile']]);
});
