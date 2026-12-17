import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {stripTypeScriptTypes} from 'node:module';
import {RequestCache} from '../apps/vault/apps/web/src/request-cache.ts';
import {appAddress,appPath,loginPath} from '../apps/vault/apps/web/src/navigation.ts';
import test from 'node:test';
const expected = {
  "navigation.ts": "0be4eb17e578a93bfbb07f2da5a0ae6fb5df79ee",
  "navigation.test.ts": "55d33de9574f8307fde60f26255c77af3fab48f1",
  "filters.ts": "108306283057520435c68be3c965147731be4523",
  "filters.test.ts": "21b4b2ed4a92f2bdbc9d562bdf848845480f21e8",
  "formats.ts": "d68e8665a208fbcc431e4ce17f175a6e744fab6b",
  "query-match.ts": "3657aaa7657bc58683697ff58605bd85da0f88c1",
  "query-match.test.ts": "dd129dbbdea41500c18928d17eadeeba6c412004",
  "request-cache.ts": "ccc5d9e363167d80c7fbe9585d4569434d45eb23"
};
for (const [name,sha] of Object.entries(expected)) {
  test(name+' exact source and TypeScript syntax',()=>{
    const bytes=readFileSync(new URL('../apps/vault/apps/web/src/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha);
    stripTypeScriptTypes(bytes.toString(),{mode:'strip'});
  });
}
test('navigation round-trip and malformed path rejection',()=>{
  const url=new URL(appPath('collection','card/1','binder + one'),'http://localhost');
  assert.deepEqual(appAddress(url.pathname,url.search),{view:'collection',card:'card/1',item:'binder + one'});
  assert.equal(appAddress('/app/cards/card/%XX'),null);
  assert.equal(loginPath({pathname:'/share/token',search:'',hash:''}),'/login');
});
test('request cache deduplicates pending reads and isolates returned values',async()=>{
  const cache=new RequestCache();
  let calls=0;
  const load=async()=>{calls++;return {value:1};};
  const [a,b]=await Promise.all([cache.read('k',load,10000),cache.read('k',load,10000)]);
  assert.equal(calls,1);a.value=9;assert.equal(b.value,1);
  cache.clear();await cache.read('k',load);assert.equal(calls,2);
});
test('request cache retries failed reads',async()=>{
  const cache=new RequestCache();
  await assert.rejects(cache.read('k',async()=>{throw Error('failed');}),/failed/);
  assert.equal(await cache.read('k',async()=>42),42);
});

const dependencies = {
  "apps/web/src/types.ts": "c7f2bcaf7a75c88b038ad615031ce03047575024",
  "apps/web/src/brand.ts": "7f111545a5f9e20b26a5fb0bc788eba5f430b1ce",
  "apps/server/src/search-expression.ts": "f154ae62c3021bcdf96f4608c2115f344bc23b5b",
  "apps/server/src/search-visibility.ts": "869d4f3eba4fabb2e641416b8b206b73e86cc64f",
  "apps/web/src/api.ts": "a1c728df7b8278cb5e6fcc45d8c54c8ea2c70e5b",
  "apps/web/src/android/catalog.ts": "013ff3fce66ccffdb3744152a831f8cca74a6ee4"
};
for (const [name,sha] of Object.entries(dependencies)) {
  test(name+' exact source and TypeScript syntax',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha);
    stripTypeScriptTypes(bytes.toString(),{mode:'strip'});
  });
}

const offlineDependencies = {
  "apps/server/src/foil-types.ts": "89ed7bb1e81e6c7b68b0bf76331e231302549cb3",
  "apps/server/src/scan-core.ts": "4e4865e174ad2973fdec7faf060925c24ca49cb8",
  "apps/web/src/search-sort.ts": "5afe5a50e9a3564b7d9b43c3186015164f6f01eb",
  "apps/web/src/android/idb.ts": "ae064a8cac148ccfd389044ba8ef84ac5f9ae488",
  "apps/web/src/android/net.ts": "57bd9bff8f30449529ecd274d86a4a418116349b",
  "apps/web/src/android/offline.ts": "1f05f33d8f607beed5439d85d4a2ddfe6a50d009",
  "apps/web/src/android/platform.ts": "7fdbf57270788a0914e208ab09aa49e9619b0471"
};
for (const [name,sha] of Object.entries(offlineDependencies)) {
  test(name+' exact source and TypeScript syntax',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha);
    stripTypeScriptTypes(bytes.toString(),{mode:'strip'});
  });
}
