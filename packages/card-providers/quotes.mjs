import {identity,price} from './index.mjs';

// Vault stores USD values in decimal dollars. Only already-local catalog fields
// are used here. An external reference never establishes ownership.
export function cachedQuote(row,selected,card){
  if(!card || row.proxy) return null;
  const [finish,usd]=({regular:['r',''],foil:['rf','_foil'],etched:['re','_etched']})[row.finish];
  const cents={};
  for(const [source,key] of Object.entries({tcgplayer:'tcg_'+finish,cardkingdom:'ck_'+finish,
    cardsphere:'cs_'+finish,scryfall:'price_usd'+usd})){
    const value=card[key];
    if(typeof value==='number' && value>=0) cents[source]=Math.round(value*100);
  }
  const quote=price(selected,cents);
  if(!quote) return null;
  const reference=identity({franchise:'mtg',provider:'scryfall',entityType:'printing',externalId:row.printingId});
  return {...quote,reference,finish:row.finish,language:row.language};
}
