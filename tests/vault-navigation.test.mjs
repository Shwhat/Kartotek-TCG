import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { RequestCache } from '../apps/vault/apps/web/src/request-cache.ts';
import { appAddress, appPath, loginPath } from '../apps/vault/apps/web/src/navigation.ts';

test('navigation round-trip and malformed path rejection', () => {
  const url = new URL(appPath('collection', 'card/1', 'binder + one'), 'http://localhost');
  assert.deepEqual(appAddress(url.pathname, url.search), { view: 'collection', card: 'card/1', item: 'binder + one' });
  assert.equal(appAddress('/app/cards/card/%XX'), null);
  assert.equal(loginPath({ pathname: '/share/token', search: '', hash: '' }), '/login');
});

test('request cache deduplicates pending reads and isolates returned values', async () => {
  const cache = new RequestCache();
  let calls = 0;
  const load = async () => { calls++; return { value: 1 }; };
  const [a, b] = await Promise.all([cache.read('k', load, 10000), cache.read('k', load, 10000)]);
  assert.equal(calls, 1);
  a.value = 9;
  assert.equal(b.value, 1);
  cache.clear();
  await cache.read('k', load);
  assert.equal(calls, 2);
});

test('request cache retries failed reads', async () => {
  const cache = new RequestCache();
  await assert.rejects(cache.read('k', async () => { throw Error('failed'); }), /failed/);
  assert.equal(await cache.read('k', async () => 42), 42);
});

test('older WebView JSON cache reads remain independent without structuredClone', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'structuredClone');
  try {
    Object.defineProperty(globalThis, 'structuredClone', { configurable: true, value: undefined });
    const cache = new RequestCache();
    const first = await cache.read('row', async () => ({ copies: [{ quantity: 2 }] }), 10000);
    first.copies[0].quantity = 0;
    const second = await cache.read('row', async () => assert.fail('cache miss'));
    assert.equal(second.copies[0].quantity, 2);
    assert.equal(await cache.read('empty', async () => null), null);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'structuredClone', descriptor);
    else delete globalThis.structuredClone;
  }
});

test('build dependency files match their checksums', () => {
  const base = new URL('../apps/vault/dependencies/', import.meta.url);
  const rows = readFileSync(new URL('SHA256SUMS', base), 'utf8').trim().split(/\r?\n/);
  assert.deepEqual(rows.map(row => row.split('  ')[1]).sort(), [
    'apps/android/package.json',
    'apps/server/package.json',
    'apps/web/package.json',
    'licenses.json',
    'package-lock.json',
    'package.json',
    'packages/play-core/package.json',
    'packages/playmat-protocol/package.json',
  ]);
  for (const row of rows) {
    const [sha, name] = row.split('  ');
    const contents = readFileSync(new URL(name, base), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(createHash('sha256').update(contents).digest('hex'), sha);
  }
});
