import { appSettings } from "./platform";
import { idbGet, idbKeys, idbSet } from "./idb";
import { appFetch, readJson, OfflineError } from "./net";
import { refreshCatalog, refreshRulings } from "./catalog-client";
import { keepInstalledRules } from "./rules-offline";
import type { RulesCopy } from "../../../server/src/rulebook";
import type { IndexManifest } from "../visual-index";
import { verify } from "../visual-index";

export type Inventory = {
  cards:number; decks:{resolved:number;catalog:number}; priceDate:string|null;
  tags:number; rules:number; rulings:number; estimate:number;
};
type Entry = {scryfallId:string; count:number; foil:boolean; etched?:boolean; zone:string};
type Precon = {cursor:number;code:string;name:string;type:string;setName:string;version:string;list:Entry[]};
type Tag = {kind:string;label:string;description:string;uses:number};
type Install = { summary:Inventory; precons:Precon[]; tags:Tag[]; when:number; scope:string; visual:boolean };
export const phoneScope = () => JSON.stringify([appSettings().server,appSettings().userId]);
const key = (scope:string) => "installed:"+scope;
const get = async <T>(url:string) => readJson<T>(await appFetch(url,{},180_000));
export const inventory = () => get<Inventory>("/api/offline/summary");
export async function installed() {
  const scope = phoneScope();
  const result = await idbGet<Install>("meta",key(scope));
  if (!result || result.scope !== phoneScope()) return;
  const keys = await idbKeys("meta");
  if (!keys.includes("catalog") || !keys.includes("rulings")) return;
  if (result.summary.rules && !keys.includes("rules")) return;
  if (result.visual && !keys.includes(key(scope)+":visual")) result.visual = false;
  return result;
}
export async function installPhone(progress:(value:string)=>void, visual:boolean) {
  const scope = phoneScope();
  const current = () => { if (phoneScope() !== scope || !appSettings().token) throw new OfflineError("Pair this phone again."); };
  current();
  const summary = await inventory();
  if (!summary.cards) throw new Error("Install the server catalog first.");
  progress("Downloading cards, prices and rulings…");
  await refreshCatalog(true);
  current();
  await refreshRulings(true);
  current();
  if (summary.rules) {
    const book = await get<RulesCopy>("/api/rules/book");
    current();
    await keepInstalledRules(book);
  }
  const tags = await get<Tag[]>("/api/offline/tags");
  const precons: Precon[] = [];
  while (precons.length < summary.decks.resolved) {
    current();
    progress("Precons "+precons.length+" / "+summary.decks.resolved);
    const after = precons.at(-1)?.cursor ?? 0;
    const page = await get<Precon[]>("/api/offline/precons?after="+after);
    if (!page.length || page.some(p => !p.list?.length || p.cursor <= after)) throw new Error("Incomplete precon transfer. Retry.");
    await Promise.all(page.map(async item => {
      const bytes = new TextEncoder().encode(JSON.stringify(item.list));
      const hash = await crypto.subtle.digest("SHA-256", bytes);
      if (Array.from(new Uint8Array(hash), n=>n.toString(16).padStart(2,"0")).join("") !== item.version)
        throw new Error("Invalid precon download. Retry.");
    }));
    precons.push(...page);
  }
  if (tags.length !== summary.tags || precons.length !== summary.decks.resolved ||
      new Set(precons.map(d => JSON.stringify([d.code,d.name]))).size !== precons.length) throw new Error("Server data changed. Retry.");
  if (visual) {
    progress("Verifying visual scanner…");
    const manifest = await get<IndexManifest>("/api/scan/index");
    const file = await appFetch("/api/scan/index/"+manifest.sha256,{},180_000);
    const buffer = await file.arrayBuffer();
    await verify(manifest,buffer);
    current();
    await idbSet("meta",key(scope)+":visual",{manifest,buffer});
  }
  current();
  const result: Install = {scope,summary,precons,tags,when:Date.now(),visual};
  await idbSet("meta",key(scope),result);
  return result;
}
export async function installedVisual(scope:string) {
  if (scope !== phoneScope() || !appSettings().token) return;
  if (!(await installed())?.visual) return;
  return idbGet<{manifest:IndexManifest;buffer:ArrayBuffer}>("meta",key(scope)+":visual");
}
export async function localSearch(path:string,query:string) {
  const data = await installed();
  if (!data) throw new OfflineError("Download offline data in Settings while connected to your server.");
  const params = new URLSearchParams(query);
  const q = (params.get("q") ?? "").toLowerCase().trim();
  if (path === "/api/tags") return data.tags.filter(t => t.kind === (params.get("kind")==="oracle"?"oracle":"art") && t.label.toLowerCase().includes(q)).slice(0,30);
  const words = q.split(/\s+/).slice(0,6);
  return data.precons.filter(d => words.every(w => [d.name,d.code,d.setName,d.type].join(" ").toLowerCase().includes(w))).slice(0,300).map(({list,...row}) => row);
}

import type { BoosterConfig, Priced } from "../../../server/src/boosters";
import { drawPacks } from "../../../server/src/virtual-pack";
import { compactCard } from "./catalog-client";

type SetFiles = {
  code:string; images:string[]; history:Record<string,unknown>;
  boosters:Array<{name:string; label:string; value:number; config:BoosterConfig;prices:Array<[string,Priced]>}>;
};
const setKey = (scope:string,code:string) => key(scope)+":set:"+code;
const imageKey = (scope:string,url:string) => key(scope)+":image:"+url;
export const estimateSet = (code:string) => get<SetFiles>("/api/offline/set/"+encodeURIComponent(code));
export async function installSet(code:string, media:boolean, history:boolean, boosters:boolean, progress:(s:string)=>void) {
  const scope = phoneScope();
  const data = await get<SetFiles>("/api/offline/set/"+encodeURIComponent(code)+"?history="+Number(history)+"&boosters="+Number(boosters));
  const check = () => { if (scope !== phoneScope()) throw new OfflineError("Account changed."); };
  check();
  let saved = 0;
  if (media) for (const url of new Set(data.images)) {
    check();
    if (!/^\/pictures\/(normal|large|small|png)\/(front|back)\/[a-f0-9]\/[a-f0-9]\/[a-f0-9-]{36}\.(jpg|png)(\?.*)?$/.test(url)) continue;
    const response = await appFetch(url.replace(/^\/pictures\/\w+\//,"/pictures/small/").replace(".png",".jpg"));
    if (!response.ok || !/^image\/(jpeg|png)/.test(response.headers.get("content-type")??"")) continue;
    const blob = await response.blob();
    check();
    if (blob.size) {
      await idbSet("meta",imageKey(scope,url),blob);
      progress("Installed "+(++saved)+" of "+data.images.length+" pictures");
    }
  }
  check();
  await idbSet("meta",setKey(scope,data.code),{...data,images:media?data.images:[]});
  return saved;
}
export async function setStatus() {
  const scope = phoneScope();
  const keys = new Set(await idbKeys("meta"));
  const sets = [];
  for (const k of keys) if (k.startsWith(setKey(scope,""))) {
    const data = await idbGet<SetFiles>("meta",k);
    if (data) sets.push({code:data.code,images:data.images.filter(url=>keys.has(imageKey(scope,url))).length,
      expected:data.images.length,boosters:data.boosters.length,history:Object.keys(data.history).length/2});
  }
  return sets;
}
export async function localExtras(path:string) {
  const scope = phoneScope();
  if (path==="/api/boosters/sets") {
    const sets = [];
    for (const k of await idbKeys("meta")) if (k.startsWith(setKey(scope,""))) {
      const data = await idbGet<SetFiles>("meta",k);
      if (data?.boosters.length) sets.push({code:data.code,name:data.code.toUpperCase(),releasedAt:null,boosters:data.boosters.map(({name,label})=>({name,label}))});
    }
    return sets;
  }
  const id = path.match(/^\/api\/cards\/([^/]+)\/(prices|store-history)$/)?.[1];
  if (id) {
    const card = await compactCard(id);
    if (card) return (await idbGet<SetFiles>("meta",setKey(scope,card.set_code)))?.history[path];
  }
}
export async function localPack(body:Record<string,unknown>) {
  const data = await idbGet<SetFiles>("meta",setKey(phoneScope(),String(body.set).toLowerCase()));
  const b = data?.boosters.find(item=>item.name===body.booster);
  const n = Number(body.count??1);
  if (!b || !Number.isInteger(n) || n<1 || n>36) throw new OfflineError("Download booster data for this set first.");
  const packs = drawPacks(b.config,new Map(b.prices),n,Math.random);
  const cards:Record<string,unknown> = {};
  for (const id of new Set(packs.flatMap(pack=>pack.cards.map(c=>c.cardId)))) {
    const card = await compactCard(id);
    if (!card) throw new OfflineError("Refresh the phone catalog.");
    cards[id] = card;
  }
  return {packs,cards,expected:b.value};
}

const urls = new Map<string,string>();
export async function useInstalledPictures<T>(value:T):Promise<T> {
  const scope = phoneScope();
  const visit = async (item:unknown):Promise<unknown> => {
    if (typeof item==="string" && item.startsWith("https://cards.scryfall.io/"))
      return visit(item.replace("https://cards.scryfall.io/","/pictures/"));
    if (typeof item==="string" && item.startsWith("/pictures/")) {
      const k = imageKey(scope,item);
      if (!urls.has(k)) {
        const blob = await idbGet<Blob>("meta",k);
        if (!blob || scope!==phoneScope()) return item;
        urls.set(k,URL.createObjectURL(blob));
      }
      return urls.get(k);
    }
    if (Array.isArray(item)) return Promise.all(item.map(visit));
    if (item && typeof item==="object") {
      const out:Record<string,unknown> = {...item};
      for (const [k,v] of Object.entries(out)) if (typeof v==="object" || typeof v==="string" && (v.startsWith("/pictures/") || v.startsWith("https://cards.scryfall.io/"))) out[k]=await visit(v);
      return out;
    }
    return item;
  };
  return await visit(value) as T;
}

export const recoveryKey = () => "unsynced-precon:"+phoneScope()+":";
export async function recoveredDecks() {
  const prefix = recoveryKey();
  const decks = [];
  for (const k of await idbKeys("meta")) if (k.startsWith(prefix)) {
    const detail = await idbGet<{name:string}>("meta",k);
    if (detail && prefix === recoveryKey()) decks.push({key:k,detail});
  }
  return decks;
}
