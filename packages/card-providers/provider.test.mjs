import {test} from 'node:test';
import assert from 'node:assert/strict';
import {identity,crosswalk,price,mtgPrices} from './index.mjs';
const reference={franchise:'mtg',provider:'mtgjson',entityType:'printing',externalId:'same'};
const query={reference,finish:'regular',language:'en',scope:'account-a',locale:'en',selected:'cardkingdom'};
const prices={tcgplayer:125,scryfall:130};
const policy={provider:'mtgjson',rights:'synthetic-only',attribution:'fixture'};
test('P5-T01 distinct references and actual fallback source',()=>{
  assert.equal(new Set([reference,{...reference,provider:'scryfall'},
    {...reference,franchise:'synthetic-other',provider:'fixture'}].map(identity)).size,3);
  assert.deepEqual(price(query.selected,prices),{source:'tcgplayer',minor:125,currency:'USD'});
  assert.equal(price('scryfall',prices).minor,130);
  assert.equal(price('scryfall',{scryfall:0}).minor,0);
  assert.equal(price('cardsphere',{}),null);
});
test('conditional refresh, isolated scope, bounded failure and stale last good quote',async()=>{
  let time=0,calls=0,fail=false;
  const adapter=mtgPrices({...policy,now:()=>time,sleep:async ms=>{time+=ms},read:async({etag})=>{
    calls++;
    if(fail) throw {retryable:true};
    return etag ? {notModified:true} : {prices,etag:'tag'};
  }});
  await Promise.all([adapter.lookup(query),adapter.lookup(query)]);
  assert.equal(calls,1);
  time+=300001;
  assert.equal((await adapter.lookup(query)).etag,'tag');
  fail=true;
  time+=300001;
  const stale=await adapter.lookup(query);
  assert.equal(stale.stale,true);
  assert.equal(stale.quote.minor,125);
  assert.equal(calls,5);
  assert.equal((await adapter.lookup({...query,scope:'other'})).state,'unknown');
  assert.equal((await adapter.lookup({...query,capability:'images'})).state,'unsupported');
  assert.equal(calls,8);
});
test('printing variants and explicit crosswalk provenance',async()=>{
  const target={...reference,provider:'scryfall'};
  assert.throws(()=>crosswalk(reference,target,''));
  assert.throws(()=>crosswalk(reference,{...target,entityType:'concept'},'fixture'));
  assert.equal(crosswalk(reference,target,'fixture').origin,'fixture');
  let calls=0;
  const adapter=mtgPrices({...policy,sleep:async()=>{},read:async({variant})=>{
    calls++;
    return {prices:{tcgplayer:variant.finish==='foil'?200:125}};
  }});
  assert.equal((await adapter.lookup(query)).quote.minor,125);
  assert.equal((await adapter.lookup({...query,finish:'foil'})).quote.minor,200);
  assert.equal((await adapter.lookup({...query,language:'ja'})).variant.language,'ja');
  assert.equal(calls,3);
});
