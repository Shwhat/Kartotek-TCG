// Run in a disposable built Vault workspace. Inputs are local reference files only.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { openDatabase } from './apps/server/src/database.js';
import { buildApp } from './apps/server/src/app.js';
import { importBulkFile } from './apps/server/src/import-bulk.js';
import { importAllPrintings, importPrices } from './apps/server/src/mtgjson.js';
import { deckCoverage } from './apps/server/src/precon-install.js';

assert.equal(process.env.NODE_ENV,'test');
const [cards,inventory,printings,prices,landing,book] = process.argv.slice(2);
assert.ok(book,'Supply cards.jsonl DeckList.json AllPrintings.json.gz AllPricesToday.json.gz rules.html rules.txt');
const temp = mkdtempSync(resolve(tmpdir(),'offline-lan-'));
const databasePath = resolve(temp,'catalog.db');
const attempts = [];
const deny = async url => { attempts.push(String(url)); throw new Error('external request'); };
globalThis.fetch = deny;
let db = openDatabase(databasePath);
const start = notesFetcher => buildApp(db,resolve('apps/web/dist'),undefined,undefined,{
  databasePath, requireSignIn:false, mtgjsonSchedule:false, pictureDownloads:false, notesFetcher,
  fetcher:deny, mtgjsonFetcher:deny, scryfallSearchFetcher:deny
});
let app, browser;
let peak = 0;
const timer = setInterval(()=>{
  peak = Math.max(peak,['','-wal','-journal'].reduce((size,suffix)=>{
    try { return size+statSync(databasePath+suffix).size; } catch { return size; }
  },0));
},100);
try {
  console.time('core');
  console.log(await importBulkFile(cards,db));
  console.log(await importAllPrintings(db,printings,JSON.parse(readFileSync(inventory,'utf8'))));
  console.timeEnd('core');
  const coverage = deckCoverage(db);
  console.log(coverage,db.prepare("SELECT file_name,issues FROM sealed_decks WHERE issues!='[]'").all());
  console.log(await importPrices(db,prices));
  app = await start(async url=>({url,type:'',bytes:readFileSync(url.endsWith('/rules')?landing:book)}));
  assert.equal((await app.inject({method:'POST',url:'/api/rules/check'})).json().ready,true);
  app.serverSettings.set({offline:true});
  await app.close();
  db.close();
  db = openDatabase(databasePath);
  app = await start(deny);
  assert.equal(app.serverSettings.get().offline,true);
  const priced = db.prepare('SELECT card_id FROM store_price_history WHERE r>0 LIMIT 1').get().card_id;
  const origin = await app.listen({host:'127.0.0.1',port:0});
  browser = await chromium.launch();
  const page = await browser.newPage({serviceWorkers:'block'});
  await page.route('**/*',route=>{
    const url = route.request().url();
    if (new URL(url).origin === origin) return route.continue();
    attempts.push(url);
    return route.abort();
  });
  await page.goto(origin);
  await page.getByText(`Precons — ${coverage.catalog} listed, ${coverage.installed} installed, ${coverage.resolved} verified, ${coverage.unresolved} unresolved lines.`,{exact:false}).first().waitFor();
  const result = await page.evaluate(async priced=>{
    async function call(path,body) {
      const response = await fetch('/api/'+path,{redirect:'error',headers:{'content-type':'application/json','x-mana-vault':'1'},
        ...(body ? {method:'POST',body:JSON.stringify(body)} : {})});
      if (!response.ok) throw new Error(path+' '+response.status);
      return response.json();
    }
    const d = (await call('precons?q=')).find(row=>row.verified);
    const c = await call('collections',{name:'Test'});
    const deck = await call('precons/deck',d);
    const collection = await call('precons/collection',{...d,collectionId:c.id});
    const set = (await call('boosters/sets')).find(row=>row.code==='dmu');
    const booster = await call('boosters/open',{set:set.code,booster:set.boosters[0].name,count:1});
    return {deck:deck.cards,collection:collection.cards,booster:booster.packs.length,
      search:(await call('cards?q=forest')).length, price:(await call('cards/'+priced+'/store-history'))[0],
      rules:(await call('rules')).ready, coverage:(await call('admin/mtgjson')).precons};
  },priced);
  console.log(result);
  assert.ok(result.deck && result.collection && result.booster && result.search && result.price && result.rules);
  assert.deepEqual(result.coverage,coverage);
  assert.deepEqual(attempts,[]);
} finally {
  clearInterval(timer);
  await browser?.close();
  await app?.close();
  if (db.isOpen) db.close();
  console.log({peak,rss:process.resourceUsage().maxRSS,attempts});
  rmSync(temp,{recursive:true,force:true});
}
