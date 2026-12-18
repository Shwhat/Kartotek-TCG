// Catalog symbols route: authentication, cursor paging, sanitizing and exclusions.
// Run from a disposable Vault candidate with NODE_ENV=test.
import { buildApp } from './apps/server/src/app.js';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

assert.equal(process.env.NODE_ENV, 'test');
const db = new DatabaseSync(':memory:');
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true,
  pictureDownloads: false, mtgjsonSchedule: false
});
try {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg>';
  const set = db.prepare('INSERT INTO sets(code,name,set_type,released_at,icon_svg_uri) VALUES(?,?,?,?,?)');
  const symbol = db.prepare('INSERT INTO set_symbols(code,uri,svg) VALUES(?,?,?)');
  for (let i = 0; i < 150; i++) {
    const code = 's' + String(i).padStart(3, '0');
    set.run(code, 'Set ' + i, 'expansion', '2026-01-01', 'https://example.invalid/' + code + '.svg');
    if (i % 2 === 0) symbol.run(code, 'https://example.invalid/' + code + '.svg', svg);
  }
  set.run('zzz', 'Private custom', 'custom', '2026-01-01', null);
  set.run('bad.code', 'Unsafe code', 'expansion', '2026-01-01', null);
  set.run('xss', 'Scripted', 'expansion', '2026-01-01', 'https://example.invalid/xss.svg');
  symbol.run('xss', 'https://example.invalid/xss.svg',
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><path d="M0 0L1 1"/></svg>');

  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/catalog/symbols' })).statusCode, 401);
  const signup = await app.inject({ method: 'POST', url: '/api/signup', headers: { 'x-mana-vault': '1' },
    payload: { name: 'catalog_owner', password: 'synthetic test' } });
  assert.equal(signup.statusCode, 200);
  const cookie = [signup.headers['set-cookie']].flat().map(c => c.split(';')[0]).join('; ');
  const get = url => app.inject({ method: 'GET', url, headers: { cookie } });

  const items = [];
  let cursor = null, pages = 0;
  do {
    const response = await get('/api/v1/catalog/symbols' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''));
    assert.equal(response.statusCode, 200);
    const page = response.json();
    assert.ok(page.items.length <= 100);
    items.push(...page.items);
    cursor = page.nextCursor;
    assert.ok(++pages < 5, 'cursor must advance');
  } while (cursor);
  assert.equal(pages, 2);
  const codes = items.map(item => item.code);
  assert.equal(new Set(codes).size, codes.length, 'no duplicates across pages');
  assert.deepEqual(codes, [...codes].sort());
  assert.equal(codes.length, 151);
  assert.ok(!codes.includes('zzz') && !codes.includes('bad.code'));
  assert.equal(Buffer.from(items.find(i => i.code === 's000').svg, 'base64').toString().includes('<path'), true);
  assert.equal(items.find(i => i.code === 's001').svg, null);
  const scripted = items.find(i => i.code === 'xss').svg;
  assert.ok(scripted === null || !Buffer.from(scripted, 'base64').toString().includes('script'));
  assert.equal((await get('/api/v1/catalog/symbols?cursor=')).statusCode, 400);
  assert.equal((await get('/api/v1/catalog/symbols?url=https://example.invalid')).statusCode, 400);
  console.log('Catalog symbols paging, exclusions, sanitizing and authentication passed');
} finally {
  await app.close();
  db.close();
}
