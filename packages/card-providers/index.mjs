import {parseProviderReference} from '../shared-contracts/dist/index.js';

export function identity(reference) {
  const {franchise,provider,entityType,externalId}=parseProviderReference(reference);
  return JSON.stringify([franchise,provider,entityType,externalId]);
}

const sources=['tcgplayer','scryfall','cardkingdom','cardsphere'];
export function price(selected,values) {
  if(!sources.includes(selected)) throw new TypeError('Unsupported price source');
  for(const source of new Set([selected,...sources])) {
    if(!Object.hasOwn(values,source)) continue;
    const minor=values[source];
    if(Number.isSafeInteger(minor) && minor>=0) return {source,minor,currency:'USD'};
  }
  return null;
}

// Trusted server composition supplies the reader, attribution and access scope.
// No provider endpoints, credentials, user-supplied URLs or third-party content.
export function mtgPrices({provider,read,rights,attribution,now=Date.now,
  sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}) {
  if(!rights || !attribution || typeof read!=='function') throw new TypeError('Missing provider policy');
  const cache=new Map(), pending=new Map();
  let next=0;
  async function refresh(key,ref,locale,scope,selected) {
    const previous=cache.get(key);
    if(previous && previous.expiresAt>now()) return previous;
    for(let attempt=0;attempt<3;attempt++) {
      const start=Math.max(now()+attempt*500,next);
      next=start+250;
      await sleep(Math.max(0,start-now()));
      try {
        const response=await read({ref,locale,scope,etag:previous?.etag});
        const quote=response.notModified ? previous?.quote : price(selected,response.prices);
        if(!quote) break;
        const fetchedAt=now();
        const entry=Object.freeze({quote:Object.freeze(quote),provider,rights,attribution,
          fetchedAt,expiresAt:fetchedAt+300000,stale:false,
          etag:response.notModified ? previous.etag : response.etag});
        cache.delete(key);
        if(cache.size>=256) cache.delete(cache.keys().next().value);
        cache.set(key,entry);
        return entry;
      } catch(error) {
        if(error?.retryable!==true) break;
      }
    }
    return previous ? {...previous,stale:true} : {state:'unknown'};
  }
  return Object.freeze({
    version:1, capabilities:Object.freeze(['prices']),
    async lookup({reference,scope,locale,selected,capability='prices'}) {
      const ref=Object.freeze(parseProviderReference(reference));
      if(ref.franchise!=='mtg'||ref.provider!==provider||ref.entityType!=='printing'||capability!=='prices')
        return {state:'unsupported'};
      if(!sources.includes(selected)||![scope,locale].every(s=>typeof s==='string'&&s.trim()&&s.length<=128))
        throw new TypeError('Invalid provider query');
      const key=JSON.stringify([1,identity(ref),scope,locale,selected]);
      if(pending.has(key)) return pending.get(key);
      if(pending.size>=16) return {state:'busy'};
      const task=refresh(key,ref,locale,scope,selected).finally(()=>pending.delete(key));
      pending.set(key,task);
      return task;
    }
  });
}
