import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {stripTypeScriptTypes} from 'node:module';
import {RequestCache} from '../apps/vault/apps/web/src/request-cache.ts';
import {appAddress,appPath,loginPath} from '../apps/vault/apps/web/src/navigation.ts';
import test from 'node:test';
// Phase 4 4I-02 deliberately changes a bounded set of original source blobs.
// Keep every original assertion and use an exact, separately verified target identity.
const identityRemediations = Object.freeze({
  "f85dacad054309656dea07ce117811572096d4bf": "63c15f352b98cdd12fbe5249c9041d6d7737de4e",
  "791e9be0e3c487907609e3c35aeb622347bf685a": "7b144fcb772a654e26a3b2b4bffbc911edd54ae0",
  "1a55f7d034f7d125401a46a6862d1e877778597c": "2ec9498ba8be57424f3ddb7718e3eab0c96dda2c",
  "7f4fe883b929200258885a2d63706eda03c89bfa": "6bcb3f1e7426f3790cc1ceaeabc7ba4da9fea819",
  "67a8542717a37146072ab94f6fdc766cd5731b71": "126497f29c8de657c75761ba6300094a00e8001a",
  "2bdb9276c6a9087404d8766e7a3191704daa358e": "1518a2b7f90d3ffe0d778b779537af5cc949c584",
  "158da2cac21618c80d09f4b1ded2be1f9718380d": "67df40b478b57dbbc3629b3d049b5bafdfb85732",
  "108829f406c834fd1d2269ca4fda68ec2f0974cf": "90a19878bd4c67537d8f411ede2b9f05b3a5c530",
  "bceeb515caabe3ef4c6ebcf8d3b2694784f45b5a": "d3f4b1661e82f3aa024f77e5dae43d597c85e91b",
  "9fc73c6fbb9e5637092d2e33f506aee74f254c8a": "4276a599f89069cecf75bd65ed7ab8028800c56f",
  "fdfc955d7756bc8497c8f8aa0b482654c0defcc8": "e2ebe27cb71117e697bde59bef27fa5b8d8088f5",
  "656ff875e4f577b8ced95bd45f960825518d838d": "0cac5fdb48c0925833391363a9c7619fc12bc1a2",
  "e0d865e1f38b383571e294dd172a10ccd32d8356": "b0158e3980c609d2d8acbe264f30bfea9a713d3f"
});
const integrationTargets = Object.freeze({
  "7533663ccdc6129bd1cf3d715922c0f9d67210d6": "86092ab1fcd4f67f9b5c781821b4430cc4ce94ef",
  "3a15eced60e97c91b062000bb1892dacc64fe796": "eef3dbb6e9e7e74a6a084741dcbe735b8cd6ae71",
  "1fd6222e296e7dc86d6d6b9f9dd68e70fde7959c": "ecc31d68c269082a46366f90a20203df07b9ad78",
  "d34771c385e0b268e5704df75029ea457690c06e": "a8c782f9fbc7b833575ef2ae211f1efd9714a6b8",
  "c9bcf35416d62a76ac738e1c896783aad120eedc": "d34771c385e0b268e5704df75029ea457690c06e",
  "6b3e24e8dda803f2da50e4737aa962440010cef9": "1fd6222e296e7dc86d6d6b9f9dd68e70fde7959c",
  "52fadb4dcc8227ba7dd7622f7116a99943b7c1b2": "9e25540662ac1b633fa49006134efefb37e5cef2",
  "baf5370fcbe359a87fce49c8c96bfbb274fd16a9": "4b768e8ef4a800b2bfc13554f2460ea692a75722",
  "5cb9751808e6fd8c6863a76fbeb733412f979457": "5af202a8ca6b395128c8cb5b29bc0f6f1c8403d0",
  "62ee3517e1c634cedb8bab431fb907148d9427b4": "b517b9e477acc9eb07f2e6a344976bea2a770bb3",
  "0be4eb17e578a93bfbb07f2da5a0ae6fb5df79ee": "52b8e49d1959020222fd80a96b4b948f258449db",
  "a6314d60e1fd536cc9f1117099819b246dcff8f1": "ba5f01c76aacb1cf7f6857f4630bba0d2e23b58a",
  "4702e43cf25b28deb6b5fa68189c333e4bb956f3": "52fadb4dcc8227ba7dd7622f7116a99943b7c1b2",
  "7b144fcb772a654e26a3b2b4bffbc911edd54ae0": "c9bcf35416d62a76ac738e1c896783aad120eedc",
  "63c15f352b98cdd12fbe5249c9041d6d7737de4e": "4c358c0d388a14ce44ce364de20ca17b6a9f038a",
});
// Phase 6 visual identity. Pin every changed imported source to its new Git blob.
const brandTargets = Object.freeze({
  "a8c782f9fbc7b833575ef2ae211f1efd9714a6b8": "d0acf3423d4b27a93fd8e795df740d0ed4ef6474",
  "7f111545a5f9e20b26a5fb0bc788eba5f430b1ce": "2cfc01e7e9ad6782f39b181b2699bfddad7b49fb",
  "b38ca0ff1837c91f0835e426d25874d0ad1f5632": "deaed1bfeb3eb13dce5d0fba7e664369ef4cde29",
  "8fd253831e1ee66012bfe4441ce3a6d6ede3215b": "3ac9f0a8a77c85a0028547ef02b5f00c849da2d6",
  "f9efad9fea8798680996d2b554442c187bfcd8db": "e4b53bfcbbd36b5b04b1c56942fe6a30ef992dc8",
  "27ad84ae01cc185a9f199df9ab1891ec68ee2873": "d67da713a11f4975889826c666e7939bbe70e7b1",
  "a130ceb8a6d279345c6ff9852bb6536218533834": "97383d26d971305c0a2d6c7e8236e8d3ce0f68ca",
  "a736fceeaf703ba749db1f9fc29558c4830a25be": "6c59c7b64031a31b7808b6fb94ef88144a8fa864",
  "57973c16c16fc94df73efc1ae7f08a04cae7c501": "e1cb955d8875a2c975b5818b60413ef5dd89ec32",
  "7263547832c7d07bc5cf3d4bf26a989754f15bcb": "d7845ea2df6a2ac078fcc70ff3a7dc8c6f5a10e4",
  "2eb3c34529d431aa462e36ea71236ef2aeca3be9": "da00bf7eca0d07c68bbdc4ebb8fa6b77a78f8563",
  "2974774b0c3fe108127d3c289d95309d40cdecdd": "f1c2ad2095c6c464690aabe81c90859525938440",
  "152a0f6d36b41a76c7c166f728c15f4d65e1652f": "930aa6e8a5509ed30cfc5801603c0e2b8a83b367",
  "9e25540662ac1b633fa49006134efefb37e5cef2": "40510dc9bfa8d94fbc6fd3bec7a5520572760f79",
  "ba5f01c76aacb1cf7f6857f4630bba0d2e23b58a": "32426182f4e4f90684f500bd567decc3a9aea1a5",
  "8ff31fb2fec9a78a72c2927032cd57f282fd5467": "82a0899f51e05bf4d8a51ed92b8327ee0128437e"
});
const androidTargets = Object.freeze({
  "da3b5999231f1bc36a4d9a49dcb0bdc096b58fb9": "0715a88e210ca9deebb7d1e62d022da1a86df592",
  "d0acf3423d4b27a93fd8e795df740d0ed4ef6474": "9e8330a1317242ccd18a4e3fc3664a9881be3c18",
  "ab8425a5c0b6a46164f95a4d37c6e9160f7e1b8c": "ce53697a111365861fd8efcb8836fd4641984969",
  "091f1375b59f04a58ec17a6561c4414996f82057": "52d939b79a35cd1059643344f47ef1bc507fddb3"
});
const webviewTargets = Object.freeze({
  "52d939b79a35cd1059643344f47ef1bc507fddb3": "ae3fcecb2a396bf108308e98b8e24e2fac1702c5",
  "a1c728df7b8278cb5e6fcc45d8c54c8ea2c70e5b": "d42cf4714850afef49027d7dcc0b33bc2b39eb7c",
  "930aa6e8a5509ed30cfc5801603c0e2b8a83b367": "caa3d2f8eb1d0d578e690951be5674b77ff6a328",
  "708130a9bc96238d28cc7f17c2d73d933e4d7872": "3fcafc13869b19b355f5af6fb5e15f23f3b151f2",
  "6d89009def59c7589f90f032fa29bb4b45d053f9": "9aba572736abb5b45213d71ba070ab32dab498a0",
  "c385a3d6b99265b35861af03ffee15e98c315b13": "7192ad1513e62240ad5f1a4fb5b9b3f07476ef53",
  "3657aaa7657bc58683697ff58605bd85da0f88c1": "b3633f472892f540995402d209058680cd616bc0",
  "ccc5d9e363167d80c7fbe9585d4569434d45eb23": "22692f46978cec4e0d883ed07cadac71c259d811",
  "9d9e1194c1ea80232aba28fcb1833a0c1fc78275": "ff6e19ea84ae9153e5161fdb87e39602ce71ec94",
  "3f7769b8b5b57764338fc7324f24e4acbb2af20c": "c443851bd86d7d0a125e97a90d8219e294e66577",
  "a4595275c866b8cd915c678cb14bb543918f1544": "c95c4353463913449e3cc97122849475fa925915"
});
const recoveryTargets = Object.freeze({
  "4c358c0d388a14ce44ce364de20ca17b6a9f038a": "745b8a7b68a3cf018d60e9e3b9687c8139db5217",
});
const targetIdentity = sha => {
  let current = identityRemediations[sha] ?? sha;
  for(let i=0; i<Object.keys(integrationTargets).length && Object.hasOwn(integrationTargets,current); i++) current=integrationTargets[current];
  current = brandTargets[current] ?? current;
  current = androidTargets[current] ?? current;
  current = webviewTargets[current] ?? current;
  return recoveryTargets[current] ?? current;
};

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
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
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
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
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
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  });
}

const shellSources = {
  "apps/web/src/components/Shell.tsx": "775d5bfc12ea8f214a20f129586658e8b37032fc",
  "apps/web/src/components/Dock.tsx": "51a5f9ff4695fff198f4e3290ed14bc2437211c4",
  "apps/web/src/components/Dialog.tsx": "80578c2d1488dbda20324326b6c31b851dd13f2f",
  "apps/web/src/main.tsx": "a6314d60e1fd536cc9f1117099819b246dcff8f1",
  "apps/web/src/dock.ts": "31cb0fa02254bb613e36263cd66b022d6ea0c7a5",
  "apps/web/src/prefs.ts": "c385a3d6b99265b35861af03ffee15e98c315b13",
  "apps/web/src/polling.ts": "91d47e8d2a7e0b3799ca0e587d315f80ab72cc8c",
  "apps/web/src/uuid.ts": "7bca517f3e2b570328e482bd01d678cf21003689",
  "apps/web/src/uuid.test.ts": "9a6f1937dfdc0335e5a0ebe0802097ca8b8ad5c1",
  "apps/server/src/deck-profile.ts": "2276eabe7b0db7b555c3b6f52be68d3f38ee52f3"
};
for (const [name,sha] of Object.entries(shellSources)) {
  test(name+' exact source'+(name.endsWith('.tsx')?'':' and TypeScript syntax'),()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    if (!name.endsWith('.tsx')) stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  });
}

const uiStateSources = {
  "apps/web/src/style.css": "93914cc72ac26da6bb21807fb50132a99256fc75",
  "apps/web/src/menus.ts": "af638164f2157fbedd4ea9f056b521ad58bd360d",
  "apps/web/src/store.tsx": "240d4ef8e951d70657908e4819a0da253b4ccf37",
  "apps/web/src/actions.tsx": "c596c5dbddaf8ec60c799b0c04889b8c5ba2e095",
  "apps/web/src/narrow.ts": "f667b027269e533360a33d30650918061500127d",
  "apps/web/src/components/Picker.tsx": "cb375d2c4b1db96dd2dc41eceec671e6bb1bb165",
  "apps/web/src/components/MenuBar.tsx": "4702e43cf25b28deb6b5fa68189c333e4bb956f3",
  "apps/web/src/components/StatusBar.tsx": "d23aa6be9fa897d31d9ee3eb5edef6d1a6a739d4",
  "apps/web/src/components/ContextMenu.tsx": "5710e9e7e20566ba9e7ba6ea9d455c19517c1e2f",
  "apps/web/src/views/HomeView.tsx": "62ee3517e1c634cedb8bab431fb907148d9427b4",
  "apps/web/src/views/Views.tsx": "701b1279b8555d5592f2da862febc768a8bace6c"
};
for (const [name,sha] of Object.entries(uiStateSources)) {
  test(name+' exact source',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    if (name.endsWith('.ts')) stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  });
}

const backendSources = {
  "apps/server/src/database.ts": "914fb0496341018a36063a51fcc39efdecdbe5f5",
  "apps/server/src/app.ts": "791e9be0e3c487907609e3c35aeb622347bf685a",
  "apps/server/src/auth.ts": "7f4fe883b929200258885a2d63706eda03c89bfa",
  "apps/server/src/index.ts": "2bdb9276c6a9087404d8766e7a3191704daa358e",
  "apps/server/src/card-search.ts": "2613a120fc5122999cb243911329657e28a583fe",
  "apps/server/src/deck-builder.ts": "62ee46cf0cdd227d5a3cceb46164dc383823b1bd",
  "apps/server/src/deck-builder.test.ts": "5cb9751808e6fd8c6863a76fbeb733412f979457",
  "apps/server/src/search-visibility.test.ts": "2eb9f477230ba037ff95abb28a00ec3d580facd2",
  "apps/server/src/price-context.ts": "9321099c78ed907ffded18f08840f2a568bb0b88",
  "apps/server/src/copies.ts": "ad68c73c7cf8a642acc04aa390ae55426a37f6c7"
};
for (const [name,sha] of Object.entries(backendSources)) {
  test(name+' exact source and TypeScript syntax',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  });
}

const deckServiceSources = {
  "apps/server/src/brand.ts": "7f111545a5f9e20b26a5fb0bc788eba5f430b1ce",
  "apps/server/src/deck-import.ts": "fe4c8be6877456694f7cd01862ffa5e609fd0d91",
  "apps/server/src/decks.ts": "b94706b2e87c2e8334b3c6ed7ff0d5d7fab086f6",
  "apps/server/src/links.ts": "b189ad9457dd88a8e49b60c78472760538fb498c",
  "apps/server/src/copy-events.ts": "141b09898ffb103ac6d28037510ab33e06b7ac73",
  "apps/server/src/settings.ts": "656ff875e4f577b8ced95bd45f960825518d838d",
  "apps/server/src/auth.test.ts": "1a55f7d034f7d125401a46a6862d1e877778597c"
};
for (const [name,sha] of Object.entries(deckServiceSources)) {
  test(name+' exact source and TypeScript syntax',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  });
}

const librarySources = {
  "apps/server/src/library.ts": "0d7252e96ea17579ceb93d85ea35784a20b8a090",
  "apps/server/src/library.test.ts": "baf5370fcbe359a87fce49c8c96bfbb274fd16a9",
  "apps/server/src/collection-import.ts": "26db3a005d28f928111b767c379af2af2252f87b",
  "apps/server/src/purchases.ts": "49246d565d582952a1f9f54e235db341f463e87b",
  "apps/server/src/trades.ts": "97dd7664d9d94c6b4f9992fbbda73606e4aaefe4",
  "apps/server/src/notes.ts": "b38ca0ff1837c91f0835e426d25874d0ad1f5632",
  "apps/server/src/catalog-updater.ts": "6e7882a98049e9c26e146e3caa7d00577abcc42d"
};
for (const [name,sha] of Object.entries(librarySources)) {
  test(name+' exact source and TypeScript syntax',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  });
}

const catalogSources = {
  "apps/server/src/import-cards.ts": "40f8ea1c19af3310db9591bb30ba542e1d93fdfd",
  "apps/server/src/import-bulk.ts": "fc134b6d74d7966c971f49ac687062de781397dc",
  "apps/server/src/mtgjson.ts": "4ed3e310537b2090d53080894db7849e86af4655",
  "apps/server/src/sets.ts": "e38d83a9d99e4062c7aa832855cf783eeb9ed7f0",
  "apps/server/src/catalog-updater.test.ts": "c93c4f9100bd6d867815959752f90dfd8542f85e",
  "apps/server/src/import-cards.test.ts": "0a728eeb953f9e9a9bb9603421cdb9883f8a7ca4",
  "apps/server/src/import-bulk.test.ts": "acad06495a1dd21742f59785ae14841ab85c47fc"
};
for (const [name,sha] of Object.entries(catalogSources)) {
  test(name+' exact source and TypeScript syntax',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  });
}

const workspaceConfigs = {
  "package.json": "b096120325f08c7e3c5923afa10acee7cd1d0b49",
  "apps/server/package.json": "de65ce235e76aaa38d0d618e1639e8b82ef54c80",
  "apps/web/package.json": "2bd98d33813b8a5f7e6bbbd09c3c73c5cee7f73e",
  "apps/android/package.json": "c3e84b00fe082f2694a4afb8803067983d3cbf00",
  "packages/play-core/package.json": "6c3778741fb7f83e4f20f4deb4f517641096967d",
  "packages/playmat-protocol/package.json": "b89be2b240ff73c4ccf919086857ca188dfa7b33",
  "tsconfig.base.json": "84abf4e2432c6805f7111c712d3a5f0867e7f159",
  "apps/server/tsconfig.json": "c7b37a21a9c0ee0b8c236dddb56c914ceba3a66f",
  "apps/server/tsconfig.build.json": "9261c82731792145a1bfc7e6be259b3413d3f542",
  "apps/web/tsconfig.json": "0729f658759b2e6d2d485bd2b75e1d5c55707a70",
  "packages/play-core/tsconfig.json": "32a1de5174fe173a86557ac35623794a6b4fdd14",
  "packages/play-core/tsconfig.build.json": "79b70be330f058dcbb97ac5f700516507b4a68ab",
  "packages/playmat-protocol/tsconfig.json": "32a1de5174fe173a86557ac35623794a6b4fdd14",
  "packages/playmat-protocol/tsconfig.build.json": "79b70be330f058dcbb97ac5f700516507b4a68ab"
};
for (const [name,sha] of Object.entries(workspaceConfigs)) {
  test(name+' exact source and JSON syntax',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    JSON.parse(bytes.toString());
  });
}

const internalSources = {
  "packages/play-core/src/engine.test.ts": "7f52d7d879970f99eb135ac4ad6b459c2a055d9d",
  "packages/play-core/src/engine.ts": "25de864e778ffccb134a8aaf3401acfc6b991d8d",
  "packages/play-core/src/index.ts": "ec05a083fcddeda091dcbc340b0a512f43c2a119",
  "packages/play-core/src/types.ts": "f05ae00d59c19b588b4c750707703df294893340",
  "packages/playmat-protocol/src/events.ts": "6930ad314d80e113329d0a86092c1f37ef5925a5",
  "packages/playmat-protocol/src/index.ts": "8b18e86fd66e9e5cc4fd5f7d3353b63c8781da07",
  "packages/playmat-protocol/src/protocol.test.ts": "4e626aabba08cabdff7b4532864ca9e340edce16",
  "packages/playmat-protocol/src/rpc.ts": "cc9b5e95793e6b8ff313ce43b3d3cc0fa48d269d",
  "apps/web/vite.config.ts": "a4595275c866b8cd915c678cb14bb543918f1544"
};
for (const [name,sha] of Object.entries(internalSources)) {
  test(name+' exact source and TypeScript syntax',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  });
}

const closureSources = {
  "apps/server/src/scan.ts": "d0b116e78f3a90e72f306e5362e55ba0f5438519",
  "apps/server/src/insights.ts": "d68546cab451c9a7f72cd8dac7d2f5d4f5fba26e",
  "apps/server/src/events.ts": "67a8542717a37146072ab94f6fdc766cd5731b71",
  "apps/server/src/app-updates.ts": "da3b5999231f1bc36a4d9a49dcb0bdc096b58fb9",
  "apps/server/src/logs.ts": "2e97eb854d0d8a146f2f5aba2615b1832c337ec0",
  "apps/web/src/vite-env.d.ts": "d5337f4c1962dcb72982418da386113eef3e29fe",
  "apps/web/src/card-search.ts": "bfb1169793e1bb2b1e472f63001f599026222dda"
};
for (const [name,sha] of Object.entries(closureSources)) {
  test(name+' exact source and TypeScript syntax',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    if(!name.endsWith('.d.ts')) stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  });
}

const sealedLayoutSources = {
  "apps/server/src/boosters.ts": "67039294c6b0b0bd6712abd17905e272e14e9de3",
  "apps/server/src/sealed.ts": "a069e9537eb8584d47c7346bc48526a9502023cf",
  "apps/server/src/sealed-inventory.ts": "91616d33d88d6f3c5939ed4a8cf5a58eede85fc2",
  "apps/server/src/physical-library-model.ts": "2875cacc3a0e7cd15369e1b821fc774f65060045",
  "apps/server/src/physical-library.ts": "6b3e24e8dda803f2da50e4737aa962440010cef9",
  "apps/web/src/card-layout.ts": "96160580b0fb42314e9cb987fe2b79099376ddf5",
  "apps/web/src/list-groups.ts": "d0097642a545c26120296615fce82c25953a68cc"
};
for (const [name,sha] of Object.entries(sealedLayoutSources)) {
  test(name+' exact source and TypeScript syntax',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  });
}

const frontendClosureSources = {
  "components/AddButtons.tsx": "484a79d58a300f0fbf61e3335d371cc2e75633a4",
  "components/CardFrame.tsx": "9c386b1e0c2c2571594287ce0ae492af2fdc9f23",
  "components/CardMarks.tsx": "22b356beb36773dc22faedb89d4ca32904e6ba3a",
  "components/CardResults.tsx": "e988998b199ee1dd28401d67ce33cf5bdf03c42a",
  "components/GroupedList.tsx": "6e545903611ff3afe50d6dfb716259a8ad85d4c3",
  "components/GuideSearch.tsx": "8172f9ac20e90202e523ebb3afd64e84dfb96241",
  "components/Options.tsx": "64c46dda54696c2bdca03a2a0ad128afaa473c34",
  "components/Suggest.tsx": "23277452851964c32a1157b9ecb3e2ccbc728fd3",
  "views/CardPage.tsx": "6c679abae7a12479801981dc4f5b80892c6d0192",
  "views/CollectionView.tsx": "79459f0827eb024ee5b30dc9659917d4880c954f",
  "views/DeckView.tsx": "e6117c93037c02aab7061aff1f27eb58a1dba93d",
  "views/StatsView.tsx": "15ef78326c34f21ac4dbd621529fbfa5a66e1a6a",
  "views/TradeView.tsx": "cfaeca1d68fd436dcf0907a872adfda2bafce92e"
};
for (const [name,sha] of Object.entries(frontendClosureSources)) {
  test(name+' exact original source',()=>{
    const bytes=readFileSync(new URL('../apps/vault/apps/web/src/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
  });
}
test('retained dependency evidence matches recorded SHA-256',()=>{
  const base=new URL('../docs/baselines/vault-remediated/',import.meta.url);
  const rows=readFileSync(new URL('SHA256SUMS',base),'utf8').trim().split('\n');
  assert.equal(rows.length,9);
  for(const row of rows){const [sha,name]=row.split('  ');assert.equal(createHash('sha256').update(readFileSync(new URL(name,base))).digest('hex'),sha);}
  assert.equal(createHash('sha256').update(readFileSync(new URL('package-lock.json',base))).digest('hex'),'0a23c52e34f6dad8fd3c8fcf2b692db8df16e3f28684075a2ff9b03e2f809907');
});

const catalogClosureSources = {
  "apps/server/src/custom.ts": "a850bc00903d8fdc4098219254ffe9362030a4d4",
  "apps/server/src/extras.ts": "1a78cd4a2e6bb8a4bdcd698983650313c88ded07",
  "apps/server/src/mtgjson-routes.ts": "79f963131a92e4b55feee1f9fd92a81a6f4e516f",
  "apps/server/src/scryfall-search.ts": "834f3bc96b70fca16f9291fc95bf979cf7d96420",
  "apps/server/src/scryfall-extras.ts": "c14aabfd19ccd06878e3b479ef55e8cac614c2aa",
  "apps/server/src/receipts.ts": "eee29019027b070a6ad4b9d550ec8b258e3516c2",
  "apps/web/src/guide-search.ts": "316b7cd35741641dbd75a2c60b9ab8edfb436ea8",
  "apps/web/src/deck-rules.ts": "890014e4898a8d818ccfcf1f0154d3ab4dda7f9e"
};
for (const [name,sha] of Object.entries(catalogClosureSources)) {
  test(name+' exact original source',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  });
}

const stateClosureSources = {
  "apps/web/src/library-state.tsx": "7264dd89f8cf606fbcf237ba416155ed6fd5e30f",
  "apps/web/src/purchase-state.ts": "08f1ab03c00b86bee44eb81bc3e47105116411cf",
  "apps/web/src/trade-state.tsx": "8e5109eafbb4a0cd5e6438b6af8bda201daff04b",
  "apps/web/src/proxy-state.tsx": "fd014c604c98629b391fd4bf89958a799ce6c11a",
  "apps/web/src/scan-state.tsx": "0cd541427cdcc45adcb7812881b60b389eac7180",
  "apps/web/src/kept.ts": "ebfcf923f66445877f95a5c93dc0421aef619eab",
  "apps/web/src/zones.ts": "878e8861d60937c3f1cdce169fb2f953da1fd5b9",
  "apps/web/src/live.ts": "e0d865e1f38b383571e294dd172a10ccd32d8356"
};
for (const [name,sha] of Object.entries(stateClosureSources)) {
  test(name+' exact original source',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    if(!name.endsWith('.tsx')) stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  });
}

const backendServiceSources = {
  "apps/server/src/admin.ts": "f85dacad054309656dea07ce117811572096d4bf",
  "apps/server/src/backup.ts": "338eb227e6c79a622fbc60ea09d0906680746f62",
  "apps/server/src/proxies.ts": "a7f7f094d21809aafde476823acd73334ebcc791",
  "apps/server/src/mobile.ts": "108829f406c834fd1d2269ca4fda68ec2f0974cf",
  "apps/server/src/svg.ts": "57d0e9427271de33cae7c21cf83c9cdb198b45a1",
  "apps/server/src/notes-web.ts": "e5f6204cc7b83f84cf5be0d3058e6a6248985d6c",
  "apps/server/src/pictures.ts": "8f55a9f58451587539fb23bb18efd6951dea3c6f"
};
for (const [name,sha] of Object.entries(backendServiceSources)) {
  test(name+' exact original source',()=>{
    const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
    stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  });
}

const dialogClosureSources = {
  "TradeDialogs": "82c58e146a09549948481b8519931d2a5b38d16a",
  "LibraryDialogs": "7005bd7d6531594c778a03dc0ba3cfb8f113d118",
  "FileWindows": "08b73a17a605552e22755f9b50572dcfca70d656",
  "ItemMenus": "c4d0544a9a4aee68d52de04e105ca5e9bc6085e4",
  "Precons": "7f8ca609156dfa1ad2db43075fb8f9a79df54245",
  "PurchaseDialogs": "708130a9bc96238d28cc7f17c2d73d933e4d7872",
  "DeckDialogs": "0dace409b287ff0d2c784eeeb764845a75e3a8c0",
  "NotesPane": "9227d963451713058d7d4f5d4b390342fd62e745",
  "PrintingDialog": "213f61150f25bbce62f99d76c5d2a75c1d2fc595",
  "SymbolPicker": "24a4000ae7ef672faedcc7a42dd544b465d91f8d"
};
for (const [name,sha] of Object.entries(dialogClosureSources)) {
  test(name+' exact original source',()=>{
    const bytes=readFileSync(new URL('../apps/vault/apps/web/src/components/'+name+'.tsx',import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));
  });
}

const additionalViewSources = {
  "apps/web/src/views/ProxiesView.tsx": "77468eaad445271ad3e9a4191c067d96012faeed",
  "apps/web/src/views/PurchasesView.tsx": "1ea581f2b5a221415f129784b8b61b1043c99c37",
  "apps/web/src/views/AdminView.tsx": "de93ab489601ec462ed73f64b23c88320e1097b3",
  "apps/web/src/views/PhysicalLibraryView.tsx": "7533663ccdc6129bd1cf3d715922c0f9d67210d6"
};
for(const [name,sha] of Object.entries(additionalViewSources)) test(name+' exact original source',()=>{const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));});

const playBackendSources = {
  "deck-converter.ts": "8c489e456544e31323507a340dd753f6e7c3dce3",
  "deck-snapshot.ts": "46dbf03c49c640bc12ec129163e61126af99561b",
  "engine-identity.ts": "8fda9a33e5d044eb0953346aedd78b0d227e2bac",
  "manual-routes.ts": "3494d98e3bf12ffcd4edd9450f6e5c6a3876a898",
  "play-sessions.ts": "9fc73c6fbb9e5637092d2e33f506aee74f254c8a",
  "playmat-connection.ts": "fa3d3faa909df21bb7e3225dc192fdd6b898964c",
  "routes.ts": "89319493ffeed5d4a2fb918b8c91ace856a67e56",
  "deck-converter.test.ts": "d34e53c1748a473ebd98a92899252cb8db2ab0a8"
};
for(const [name,sha] of Object.entries(playBackendSources)) test(name+' exact original Playmat source',()=>{const bytes=readFileSync(new URL('../apps/vault/apps/server/src/play/'+name,import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));stripTypeScriptTypes(bytes.toString(),{mode:'transform'});});

const notesRenderSources = {
  "note-files.ts": "292db4c65d9389b51b71e883f5b9e2ca6b645a00",
  "notes-io.ts": "5f9f4a20029d184d8455c9ff7607047a402ba3d4",
  "notes-state.ts": "8ff31fb2fec9a78a72c2927032cd57f282fd5467",
  "physical-library.ts": "3a15eced60e97c91b062000bb1892dacc64fe796",
  "physical-library.test.ts": "0906e51694aaed7df8474a30bb7d47f044060c7a",
  "card-render.ts": "e780f3b42d16ef1da119cc7ad26df7630bd3a3ef",
  "proxy-print.ts": "feb61cc4c878bcb9b7412a9b4807107f7fa1e990",
  "icons.tsx": "fae155a468a123b509934a11190187fdd6e7b95a"
};
for(const [name,sha] of Object.entries(notesRenderSources)) test(name+' exact original source',()=>{const bytes=readFileSync(new URL('../apps/vault/apps/web/src/'+name,import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));if(!name.endsWith('.tsx'))stripTypeScriptTypes(bytes.toString(),{mode:'transform'});});

const sharedClosureSources = {
  "apps/web/src/components/CollectionPicker.tsx": "25439ec548730c6a8dbde43f142bf0b9fffcdd18",
  "apps/web/src/components/Switcher.tsx": "037665529f69e9cb66b2a140bd9f6733f7b95743",
  "apps/web/src/components/WishlistAsk.tsx": "724d2bf2029404986e784638605b621aae7cbd6c",
  "apps/web/src/components/SealedInventory.tsx": "876d047492d306ad55c55eda1d69d16f82f227e9",
  "apps/web/src/components/Picks.tsx": "83153b8b9c878087ec45aec4d433d277bd5aacd4",
  "apps/web/src/android/notes-offline.ts": "a659644b4470151eac138da919ebb1d88d5798a0"
};
for(const [name,sha] of Object.entries(sharedClosureSources)) test(name+' exact original source',()=>{const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));if(!name.endsWith('.tsx'))stripTypeScriptTypes(bytes.toString(),{mode:'transform'});});

const finalFrontendSources = {
  "card-fonts.ts": "439e53583573fe5bdbbbc2fbb8e27006f23603ec",
  "notes-md.ts": "88ca53c415c98228cc0f4af9baacd8b3edf1e4c7",
  "panels/Panels.tsx": "615ad2c014ee5380319abebc440bfc55ca595f37",
  "android/AppScreens.tsx": "091f1375b59f04a58ec17a6561c4414996f82057",
  "components/CardScanner.tsx": "f970769ba32d9086f87829438647ef2617546a59",
  "components/DeckProfile.tsx": "7b50cf033e26b2a1a8a10797356fcb1c34c8570a",
  "views/PriceHistory.tsx": "88f5a7903c9af1857f148ede4684625c011a3995"
};
for(const [name,sha] of Object.entries(finalFrontendSources)) test(name+' exact original source',()=>{const bytes=readFileSync(new URL('../apps/vault/apps/web/src/'+name,import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));if(!name.endsWith('.tsx'))stripTypeScriptTypes(bytes.toString(),{mode:'transform'});});

const editorPlaySources = {
  "components/NoteEditor.tsx": "22f14e7d721e3b69bb361daad184991faae5809b",
  "components/CustomSets.tsx": "895bdb2f1eba7e270468af10cec298d5b65480e3",
  "components/CardMaker.tsx": "e3bf8533ba6bf3b870b604e26d303f32faa2c3fe",
  "views/WikiView.tsx": "21b4d92d241bad6b991b765eb1c156fa193c3e0e",
  "views/PlayView.tsx": "9d9e1194c1ea80232aba28fcb1833a0c1fc78275",
  "recognize.ts": "9b64042495a66234e5c3514a55e0d2834ed82a88",
  "components/PickOpen.tsx": "aa0625d38d916c87a1399928a35bce0d274c4821"
};
for(const [name,sha] of Object.entries(editorPlaySources)) test(name+' exact original source',()=>{const bytes=readFileSync(new URL('../apps/vault/apps/web/src/'+name,import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));if(!name.endsWith('.tsx'))stripTypeScriptTypes(bytes.toString(),{mode:'transform'});});

const typecheckClosureSources = {
  "components/ArtLibrary.tsx": "d9b8139fefd9bfe309147e31316bbc3e600c8c2b",
  "manual-play.ts": "94f9c2f28cdc454e4757b32bb953d7699225e7cf",
  "manual-play.test.ts": "2da19ab7e8c236643cf5e315a6d1a8176739cd69"
};
for(const [name,sha] of Object.entries(typecheckClosureSources)) test(name+' exact original source',()=>{const bytes=readFileSync(new URL('../apps/vault/apps/web/src/'+name,import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));if(!name.endsWith('.tsx'))stripTypeScriptTypes(bytes.toString(),{mode:'transform'});});

const buildVerificationSources = {
  "apps/web/src/deck-rules.test.ts": "045f1f2bf54b7e43cd2998993fdf532423fddfea",
  "apps/web/src/guide-search.test.ts": "44e4a2556d27a2e89381411ca994e755310d155d",
  "apps/web/src/card-layout.test.ts": "e5451434fa5c021174c32bc0103efcd121d57c9a",
  "apps/web/src/purchase-state.test.ts": "b8cdaafd1818a164145e8abbb0f7e8545acd2d90",
  "apps/web/src/proxy-print.test.ts": "7427dde291c544b33fc7a7be9f36339f74e5b98b",
  "apps/web/index.html": "8fd253831e1ee66012bfe4441ce3a6d6ede3215b",
  "apps/web/src/about/01-overview.md": "7263547832c7d07bc5cf3d4bf26a989754f15bcb",
  "apps/web/src/about/03-getting-started.md": "7e7a3cdc6dc9dfe07d9f4ea577509c5b8884724c",
  "apps/web/src/about/24-glossary.md": "b023cc5abb309bb1c37ab3fe0d5021a6cfe0148a",
  "apps/web/public/brand.css": "f9efad9fea8798680996d2b554442c187bfcd8db"
};
for(const [name,sha] of Object.entries(buildVerificationSources)) test(name+' exact original source',()=>{const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));if(name.endsWith('.ts'))stripTypeScriptTypes(bytes.toString(),{mode:'transform'});});

const guideCompletenessSources = {
  "apps/web/src/about/02-capabilities.md": "88e4ea0b5a2e917d47989a7e8aab0818579058b5",
  "apps/web/src/about/04-screen-layout.md": "54a2cd909d63896551439085064f8402ec4bed4c",
  "apps/web/src/about/05-card-search.md": "06ecf0c1172065f5bad5e2350909cf81c2af9250",
  "apps/web/src/about/06-collections.md": "d3995c2690297b12707e791127989aa21c0c95b1",
  "apps/web/src/about/07-set-completion.md": "6bd23749905b30cfe55b7dc6fd097dc1880df875",
  "apps/web/src/about/08-decks.md": "63b2b83bf7d1ab1c8c2e7a9626998a373beea2c3"
};
for(const [name,sha] of Object.entries(guideCompletenessSources)) test(name+' exact original source',()=>{const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));});

const guideClosureBatch2 = {
  "apps/web/src/about/09-prices-and-statistics.md": "74e34c8a04e3f736ed30b35d5fe344f5f96e30f0",
  "apps/web/src/about/10-wishlists-and-trading.md": "c8a4eeed99637493f7a95cd7a5df7b62f0e2cb24",
  "apps/web/src/about/11-proxies.md": "7c0d4b15facbf97ada7daaa2dee27b9d24b90ed7",
  "apps/web/src/about/12-purchases.md": "cce911f7bc7856caf22d5ae8427a4c87ca763848",
  "apps/web/src/about/14-sending-and-sharing.md": "b0ecf1a9821a6a418c4629a4b71e8ba8d02484f1",
  "apps/web/src/about/15-import-and-export.md": "fdca1f8309dcf34fe793df194160c997a528a8e2"
};
for(const [name,sha] of Object.entries(guideClosureBatch2)) test(name+' exact original source',()=>{const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));});

const guideClosureBatch3 = {
  "apps/web/src/about/16-scanning-cards.md": "1d41277cee197a27e697c3aa059e11c5f9216945",
  "apps/web/src/about/17-card-database.md": "41e29e1b14d863a99f2d909cf8156218945af675",
  "apps/web/src/about/18-accounts.md": "0cf00fffb3f7e02737c268186e290e07f62e5d42",
  "apps/web/src/about/19-administration.md": "b9cd413a04add05a90f6c8eeff0b3fe38268543d"
};
for(const [name,sha] of Object.entries(guideClosureBatch3)) test(name+' exact original source',()=>{const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));});

const guideClosureBatch4 = {
  "apps/web/src/about/13-notes-and-the-wiki.md": "a20c443e9f09235cf2cb9c1c0d0d8b9e1fbe5997",
  "apps/web/src/about/20-android-app.md": "2eb3c34529d431aa462e36ea71236ef2aeca3be9",
  "apps/web/src/about/21-storage-and-backups.md": "5c13813cfbfac9f1afcdfd7dc79cf8619096eac2",
  "apps/web/src/about/22-settings-and-shortcuts.md": "1e1dacd50607805136a7b900386982938abf54a3",
  "apps/web/src/about/23-messages.md": "a5f40d18b44856fc2c2f98fc444a3ce2471b3f2b",
  "apps/web/src/about/25-play-table.md": "341080de31d1f10f7a3b2fe8bd1e6b125fc61fac",
  "apps/web/src/about/26-technical.md": "2974774b0c3fe108127d3c289d95309d40cdecdd",
  "apps/web/src/about/27-release-notes.md": "93e57951269dd4e3a62a18d3f8179bbc9ad3af63"
};
for(const [name,sha] of Object.entries(guideClosureBatch4)) test(name+' exact original source',()=>{const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));});

test("Manifest identity follows reviewed branding changes",()=>{const bytes=readFileSync(new URL('../apps/vault/apps/web/public/manifest.webmanifest',import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity('a736fceeaf703ba749db1f9fc29558c4830a25be'));});

const backendExpansionSources = {
  "apps/server/src/insights.test.ts": "158da2cac21618c80d09f4b1ded2be1f9718380d",
  "apps/server/src/physical-library.test.ts": "bceeb515caabe3ef4c6ebcf8d3b2694784f45b5a",
  "apps/server/src/scan.test.ts": "fdfc955d7756bc8497c8f8aa0b482654c0defcc8",
  "apps/server/src/scryfall-search.test.ts": "c3054e96a343bbb3304cbedb3590f6e99af38d78",
  "apps/server/src/sealed-inventory.test.ts": "135393f3e44f6e83c391c53037e23914cb7f69ff"
};
for(const [name,sha] of Object.entries(backendExpansionSources)) test(name+' exact original source',()=>{const bytes=readFileSync(new URL('../apps/vault/'+name,import.meta.url));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(sha));stripTypeScriptTypes(bytes.toString(),{mode:'transform'});});

const identityManifest=JSON.parse(readFileSync(new URL('../docs/phase-4-identity-source.json',import.meta.url),'utf8'));
test('Phase 4 identity source changes match exact recorded blob identities',()=>{
  assert.equal(identityManifest.base,'9429faa37cfb1564b48d877f51080adfdbed24e3');
  assert.equal(identityManifest.files.length,18);
  for(const entry of identityManifest.files){
    assert.match(entry.path,/^apps\/vault\//);
    const bytes=readFileSync(new URL('../'+entry.path,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),targetIdentity(entry.target));
    if(entry.original&&Object.hasOwn(identityRemediations,entry.original))assert.equal(identityRemediations[entry.original],entry.target);
    if(entry.path.endsWith('.ts'))stripTypeScriptTypes(bytes.toString(),{mode:'transform'});
  }
});

test('older WebView JSON cache reads remain independent without structuredClone', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'structuredClone');
  try {
    Object.defineProperty(globalThis,'structuredClone',{configurable:true,value:undefined});
    const cache = new RequestCache();
    const first = await cache.read('row',async () => ({copies:[{quantity:2}]}),10000);
    first.copies[0].quantity = 0;
    const second = await cache.read('row',async () => assert.fail('cache miss'));
    assert.equal(second.copies[0].quantity,2);
    assert.equal(await cache.read('empty',async () => null),null);
  } finally {
    if (descriptor) Object.defineProperty(globalThis,'structuredClone',descriptor);
    else delete globalThis.structuredClone;
  }
});
