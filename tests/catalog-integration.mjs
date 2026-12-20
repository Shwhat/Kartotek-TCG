// Catalog symbols route: authentication, cursor paging, sanitizing and exclusions.
// Run from a disposable Vault workspace with NODE_ENV=test.
import { loadLibrary } from './apps/web/src/views/forge-runtime.ts';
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
  // Six icons fit by base64 length alone, but the metadata pushes them over 2 MiB.
  const large = svg.replace('</svg>', ' '.repeat(262000-svg.length)+'</svg>');
  for (let i=0;i<6;i++) {
    const code = 'yy'+i;
    set.run(code, 'A'.repeat(256), 'expansion', '2026-01-01', code);
    symbol.run(code, code, large);
  }
  const response = await get('/api/v1/catalog/symbols?cursor=xss');
  assert.ok(Buffer.byteLength(response.body)<=2097152);
  assert.equal(response.json().nextCursor,'yy4');
  assert.equal((await get('/api/v1/catalog/symbols?cursor=yy4')).json().items[0].code,'yy5');
  // Access can change after the private asset list, before the catalog response.
  const library = status => loadLibrary(async url=>url.endsWith('/assets') ?
    Response.json({items:[{name:'private'}],nextCursor:null}) : new Response(null,{status}),
    new AbortController().signal,true);
  for (const status of [401,403]) await assert.rejects(library(status),{status});
  assert.deepEqual((await library(503)).sets,[]);
  console.log('Catalog symbols paging, exclusions, sanitizing and authentication passed');
} finally {
  await app.close();
  db.close();
}
