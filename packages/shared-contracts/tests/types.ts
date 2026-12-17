import type {AssetId, DesignId, ForgeHost, MountContext, SaveDesign, DesignPayload, Revision, IdempotencyKey} from '../src/index.ts';
declare const host:ForgeHost;
declare const asset:AssetId;
declare const design:DesignId;
declare const revision:Revision;
declare const key:IdempotencyKey;
declare const payload:DesignPayload;
host.getDesign(design);
host.getAsset(asset);
// @ts-expect-error asset identifiers are not design identifiers
host.getDesign(asset);
// @ts-expect-error unparsed strings are not opaque identifiers
host.getDesign('unvalidated');
const create:SaveDesign={operation:'create',idempotencyKey:key,design:payload};
const update:SaveDesign={operation:'update',id:design,expectedRevision:revision,idempotencyKey:key,design:payload};
// @ts-expect-error updates require expected revision
const missing:SaveDesign={operation:'update',id:design,idempotencyKey:key,design:payload};
declare const standalone:ForgeHost & {mode:'standalone'};
declare const root:HTMLElement;
declare const signal:AbortSignal;
// @ts-expect-error hosted mounting must not use a standalone host
const wrong:MountContext={mode:'hosted',host:standalone,root,signal,navigate:()=>{}};
void [create,update,missing,wrong];
