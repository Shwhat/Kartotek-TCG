/** Phase 4 wire contracts. No runtime dependencies, transport, storage or DOM effects. */
export const CONTRACT_VERSION = 1;
export const API_ROOT = '/api/v1';
export const LIMITS = Object.freeze({ id:128, name:160, cursor:512, page:100, depth:32, nodes:50000, string:262144, jsonBytes:2097152, svgBytes:2097152, fontBytes:8388608 });
const errorDefinitions = {
  INVALID_INPUT: [400, 'Invalid request.'],
  UNAUTHENTICATED: [401, 'Authentication required.'],
  FORBIDDEN: [403, 'Access denied.'],
  NOT_FOUND: [404, 'Resource not found.'],
  REVISION_CONFLICT: [409, 'Resource revision changed.'],
  IDEMPOTENCY_CONFLICT: [409, 'Operation key already used for a different request.'],
  LIMIT_EXCEEDED: [413, 'Request exceeds permitted limits.'],
  RATE_LIMITED: [429, 'Too many requests.'],
  DEPENDENCY_UNAVAILABLE: [503, 'Dependency unavailable.'],
  INTERNAL_ERROR: [500, 'Unexpected server error.'],
} as const;
export type ErrorCode = keyof typeof errorDefinitions;
declare const brand: unique symbol;
type Token<K extends string> = string & {readonly [brand]:K};
export type UserId = Token<'user'>;
export type DesignId = Token<'design'>;
export type AssetId = Token<'asset'>;
export type Revision = Token<'revision'>;
export type IdempotencyKey = Token<'operation'>;
export type CorrelationId = Token<'correlation'>;
export type Cursor = Token<'cursor'>;
export type ApiError = Readonly<{code:ErrorCode;message:string;correlationId:CorrelationId}>;
export class ContractError extends Error {
  readonly code:ErrorCode;
  constructor(code:ErrorCode) {
    const safe=Object.hasOwn(errorDefinitions,code)?code:'INTERNAL_ERROR';
    super(errorDefinitions[safe][1]);this.name='ContractError';this.code=safe;
  }
}
function invalid():never {throw new ContractError('INVALID_INPUT');}
function limit():never {throw new ContractError('LIMIT_EXCEEDED');}
const unsafeKeys=new Set(['__proto__','constructor','prototype']);
function token<K extends string>(v:unknown,max:number=LIMITS.id):Token<K> {
  if(typeof v!=='string'||v.length>max||!(/^[A-Za-z0-9][A-Za-z0-9_-]*$/).test(v)||unsafeKeys.has(v)) invalid();
  return v as Token<K>;
}
export const parseUserId=(v:unknown):UserId=>token<'user'>(v);
export const parseDesignId=(v:unknown):DesignId=>token<'design'>(v);
export const parseAssetId=(v:unknown):AssetId=>token<'asset'>(v);
export const parseRevision=(v:unknown):Revision=>token<'revision'>(v);
export const parseIdempotencyKey=(v:unknown):IdempotencyKey=>token<'operation'>(v);
export const parseCorrelationId=(v:unknown):CorrelationId=>token<'correlation'>(v);
export const parseCursor=(v:unknown):Cursor=>token<'cursor'>(v,LIMITS.cursor);
export function assertRevision(expected:unknown,current:unknown):void {
  if(parseRevision(expected)!==parseRevision(current))throw new ContractError('REVISION_CONFLICT');
}
export function errorResponse(code:ErrorCode,correlationId:unknown):{status:number;body:ApiError} {
  if(!Object.hasOwn(errorDefinitions,code))invalid();
  const [status,message]=errorDefinitions[code];
  return {status,body:{code,message,correlationId:parseCorrelationId(correlationId)}};
}
type DataRecord=Record<string,unknown>;
function record(v:unknown):DataRecord {
  if(v===null||typeof v!=='object'||Array.isArray(v))invalid();
  const proto=Object.getPrototypeOf(v);
  if(proto!==Object.prototype&&proto!==null)invalid();
  const keys=Reflect.ownKeys(v);
  if(keys.length>LIMITS.nodes)limit();
  const out:DataRecord=Object.create(null);
  for(const key of keys){
    if(typeof key!=='string'||unsafeKeys.has(key))invalid();
    const d=Object.getOwnPropertyDescriptor(v,key);
    if(!d||!d.enumerable||!('value' in d))invalid();
    out[key]=d.value;
  }
  return out;
}
function shape(v:unknown,required:readonly string[],optional:readonly string[]=[]):DataRecord {
  const o=record(v);
  if(required.some(k=>!Object.hasOwn(o,k))||Object.keys(o).some(k=>!required.includes(k)&&!optional.includes(k)))invalid();
  return o;
}
function list(v:unknown,max:number):unknown[] {
  if(!Array.isArray(v)||Object.getPrototypeOf(v)!==Array.prototype)invalid();
  if(v.length>max)limit();
  if(Reflect.ownKeys(v).length!==v.length+1)invalid();
  const out:unknown[]=[];
  for(let i=0;i<v.length;i++){
    const d=Object.getOwnPropertyDescriptor(v,String(i));
    if(!d||!d.enumerable||!('value' in d))invalid();
    out.push(d.value);
  }
  return out;
}
function choice<T extends string>(v:unknown,choices:readonly T[]):T {
  if(typeof v!=='string'||!choices.includes(v as T))invalid();
  return v as T;
}
function int(v:unknown,min:number,max:number):number{
  if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)invalid();
  return v;
}
function bool(v:unknown):boolean {if(typeof v!=='boolean')invalid();return v;}
function str(v:unknown,max:number=LIMITS.name):string{
  if(typeof v!=='string'||!v.trim()||v.length>max||/[\x00-\x1f\x7f]/.test(v))invalid();
  return v;
}
function timestamp(v:unknown):string{
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v))invalid();
  const d=new Date(v);
  if(!Number.isFinite(d.valueOf())||d.toISOString()!==v)invalid();
  return v;
}
export function parseApiError(v:unknown):ApiError{
  const o=shape(v,['code','message','correlationId']);
  const code=choice(o.code,Object.keys(errorDefinitions) as ErrorCode[]);
  const result=errorResponse(code,o.correlationId).body;
  if(o.message!==result.message)invalid();
  return result;
}
// This is a display response, never an inbound authorization claim.
export type HostedIdentity=Readonly<{userId:UserId;displayName:string;role:'member'|'admin';authentication:'session'|'device'}>;
export function parseHostedIdentity(v:unknown):HostedIdentity{
  const o=shape(v,['userId','displayName','role','authentication']);
  return {userId:parseUserId(o.userId),displayName:str(o.displayName),role:choice(o.role,['member','admin']),authentication:choice(o.authentication,['session','device'])};
}
export type JsonValue=null|boolean|number|string|readonly JsonValue[]|JsonObject;
export type JsonObject={readonly [key:string]:JsonValue};
/** Accept only bounded JSON data, detached and frozen. Conservative encoded byte budget. */
export function parseBoundedJsonObject(input:unknown):JsonObject {
  const active=new Set<object>();let nodes=0,bytes=0;const encoder=new TextEncoder();
  const spend=(s:string)=>{bytes+=encoder.encode(s).length;if(bytes>LIMITS.jsonBytes)limit();};
  function visit(v:unknown,depth:number):JsonValue{
    if(++nodes>LIMITS.nodes||depth>LIMITS.depth)limit();
    if(v===null||typeof v==='boolean'){spend(String(v));return v;}
    if(typeof v==='number'){if(!Number.isFinite(v))invalid();spend(String(v));return v;}
    if(typeof v==='string'){if(v.length>LIMITS.string)limit();spend(JSON.stringify(v));return v;}
    if(typeof v!=='object'||active.has(v))invalid();
    active.add(v);
    try{
      if(Array.isArray(v)){
        const a=list(v,LIMITS.nodes);spend('[]');bytes+=a.length;if(bytes>LIMITS.jsonBytes)limit();
        return Object.freeze(a.map(x=>visit(x,depth+1)));
      }
      const o=record(v),out:Record<string,JsonValue>=Object.create(null);
      spend('{}');
      for(const [key,val] of Object.entries(o)){
        if(key.length>256)limit();
        spend(JSON.stringify(key)+':,');out[key]=visit(val,depth+1);
      }
      return Object.freeze(out);
    }finally{active.delete(v);}
  }
  const result=visit(input,0);
  if(result===null||typeof result!=='object'||Array.isArray(result))invalid();
  return result as JsonObject;
}
export const DESIGN_KINDS=Object.freeze(['label','divider','drawers','project'] as const);
export type DesignKind=typeof DESIGN_KINDS[number];
export type DesignPayload=Readonly<{kind:DesignKind;schemaVersion:1;units:'mm';name:string;parameters:JsonObject}>;
export type DesignSummary=Readonly<{id:DesignId;kind:DesignKind;schemaVersion:1;name:string;revision:Revision;updatedAt:string}>;
export type DesignDocument=DesignPayload & Readonly<{id:DesignId;revision:Revision;updatedAt:string}>;
/** A caller must supply the source-derived domain validator. Shape/size checks
 * are not geometry validation; no default permissive validator is provided. */
export type GeometryValidator=(kind:DesignKind,parameters:JsonObject)=>boolean;
function payload(o:DataRecord,validateGeometry:GeometryValidator):DesignPayload{
  const kind=choice(o.kind,DESIGN_KINDS);
  if(o.schemaVersion!==CONTRACT_VERSION||o.units!=='mm')invalid();
  const name=str(o.name),parameters=parseBoundedJsonObject(o.parameters);
  if(typeof validateGeometry!=='function')invalid();
  try {if(validateGeometry(kind,parameters)!==true)invalid();}catch{invalid();}
  return {kind,schemaVersion:CONTRACT_VERSION,units:'mm',name,parameters};
}
const payloadFields=['kind','schemaVersion','units','name','parameters'] as const;
export function parseDesignPayload(v:unknown,validateGeometry:GeometryValidator):DesignPayload{
  return payload(shape(v,payloadFields),validateGeometry);
}
export function parseDesignDocument(v:unknown,validateGeometry:GeometryValidator):DesignDocument{
  const o=shape(v,[...payloadFields,'id','revision','updatedAt']);
  const id=parseDesignId(o.id),revision=parseRevision(o.revision),updatedAt=timestamp(o.updatedAt);
  return {...payload(o,validateGeometry),id,revision,updatedAt};
}
export function parseDesignSummary(v:unknown):DesignSummary{
  const o=shape(v,['id','kind','schemaVersion','name','revision','updatedAt']);
  if(o.schemaVersion!==CONTRACT_VERSION)invalid();
  return {id:parseDesignId(o.id),kind:choice(o.kind,DESIGN_KINDS),schemaVersion:CONTRACT_VERSION,name:str(o.name),revision:parseRevision(o.revision),updatedAt:timestamp(o.updatedAt)};
}
export type SaveDesign=Readonly<{operation:'create';idempotencyKey:IdempotencyKey;design:DesignPayload}>|
  Readonly<{operation:'update';id:DesignId;expectedRevision:Revision;idempotencyKey:IdempotencyKey;design:DesignPayload}>;
export function parseSaveDesign(v:unknown,validateGeometry:GeometryValidator):SaveDesign{
  const e=record(v),operation=choice(e.operation,['create','update']);
  const o=shape(e,operation==='create'?['operation','idempotencyKey','design']:['operation','id','expectedRevision','idempotencyKey','design']);
  const idempotencyKey=parseIdempotencyKey(o.idempotencyKey);
  if(operation==='create')return {operation,idempotencyKey,design:parseDesignPayload(o.design,validateGeometry)};
  const id=parseDesignId(o.id),expectedRevision=parseRevision(o.expectedRevision);
  return {operation,id,expectedRevision,idempotencyKey,design:parseDesignPayload(o.design,validateGeometry)};
}
export type DeleteDesign=Readonly<{id:DesignId;expectedRevision:Revision}>;
export function parseDeleteDesign(v:unknown):DeleteDesign{
  const o=shape(v,['id','expectedRevision']);return {id:parseDesignId(o.id),expectedRevision:parseRevision(o.expectedRevision)};
}
export type DesignListRequest=Readonly<{limit:number;cursor?:Cursor}>;
export function parseDesignListRequest(v:unknown):DesignListRequest{
  const o=shape(v,[],['limit','cursor']);
  const limit=Object.hasOwn(o,'limit')?int(o.limit,1,LIMITS.page):25;
  return Object.hasOwn(o,'cursor')?{limit,cursor:parseCursor(o.cursor)}:{limit};
}
export type DesignPage=Readonly<{items:readonly DesignSummary[];nextCursor:Cursor|null}>;
export function parseDesignPage(v:unknown):DesignPage{
  const o=shape(v,['items','nextCursor']),items=list(o.items,LIMITS.page).map(parseDesignSummary);
  if(new Set(items.map(x=>x.id)).size!==items.length)invalid();
  return {items,nextCursor:o.nextCursor===null?null:parseCursor(o.nextCursor)};
}

export const ASSET_TYPES=Object.freeze(['image/svg+xml','font/ttf','font/otf','font/woff'] as const);
export type AssetType=typeof ASSET_TYPES[number];
export type AssetMetadata=Readonly<{id:AssetId;name:string;contentType:AssetType;size:number;sha256:string;scope:'private'|'shared'|'standard';provenance:Readonly<{source:'user-upload'|'approved-standard'|'provider';reference:string;rights:string}>}>;
type UploadMetadata=Readonly<{name:string;contentType:AssetType;size:number;sha256:string}>;
function hash(v:unknown):string{if(typeof v!=='string'||!(/^[0-9a-f]{64}$/).test(v))invalid();return v;}
function assetFields(o:DataRecord):UploadMetadata{
  const contentType=choice(o.contentType,ASSET_TYPES);
  const size=int(o.size,1,Number.MAX_SAFE_INTEGER);
  if(size>(contentType==='image/svg+xml'?LIMITS.svgBytes:LIMITS.fontBytes))limit();
  return {name:str(o.name),contentType,size,sha256:hash(o.sha256)};
}
/** No caller-provided owner, scope, path or authorization. Actual content/hash
 * verification, authorization, rights clearance and storage are server duties. */
export function parseUploadMetadata(v:unknown):UploadMetadata{
  return assetFields(shape(v,['name','contentType','size','sha256']));
}
export function parseAssetMetadata(v:unknown):AssetMetadata{
  const o=shape(v,['id','name','contentType','size','sha256','scope','provenance']);
  const p=shape(o.provenance,['source','reference','rights']);
  const source=choice(p.source,['user-upload','approved-standard','provider']);
  const scope=choice(o.scope,['private','shared','standard']);
  if(scope==='standard'&&source==='user-upload')invalid();
  return {...assetFields(o),id:parseAssetId(o.id),scope,provenance:{source,reference:str(p.reference,512),rights:str(p.rights,512)}};
}
export type Asset=Readonly<{metadata:AssetMetadata;bytes:Uint8Array}>;
export type Theme='light'|'dark';
export type WorkspaceSettings=Readonly<{theme:Theme;view:'2d'|'3d';side2d:'front'|'back';guides:boolean}>;
export type WorkspacePreferences=WorkspaceSettings & Readonly<{revision:Revision}>;
const prefKeys=['theme','view','side2d','guides'] as const;
function preferences(o:DataRecord):WorkspaceSettings{
  return {theme:choice(o.theme,['light','dark']),view:choice(o.view,['2d','3d']),side2d:choice(o.side2d,['front','back']),guides:bool(o.guides)};
}
export function parseWorkspacePreferences(v:unknown):WorkspacePreferences{
  const o=shape(v,[...prefKeys,'revision']);return {...preferences(o),revision:parseRevision(o.revision)};
}
export type PreferencePatch=Readonly<{expectedRevision:Revision;changes:Partial<WorkspaceSettings>}>;
export function parsePreferencePatch(v:unknown):PreferencePatch{
  const o=shape(v,['expectedRevision','changes']),p=shape(o.changes,[],prefKeys);
  if(!Object.keys(p).length)invalid();
  const changes:{-readonly [K in keyof WorkspaceSettings]?:WorkspaceSettings[K]}={};
  if(Object.hasOwn(p,'theme'))changes.theme=choice<Theme>(p.theme,['light','dark']);
  if(Object.hasOwn(p,'view'))changes.view=choice<WorkspaceSettings['view']>(p.view,['2d','3d']);
  if(Object.hasOwn(p,'side2d'))changes.side2d=choice<WorkspaceSettings['side2d']>(p.side2d,['front','back']);
  if(Object.hasOwn(p,'guides'))changes.guides=bool(p.guides);
  return {expectedRevision:parseRevision(o.expectedRevision),changes};
}
export type Mode='hosted'|'standalone';
export function parseMode(v:unknown):Mode{return choice(v,['hosted','standalone']);}
export type LeaveDecision='clean'|'save'|'discard'|'cancel';
export type WorkspaceHandle={
  canLeave():Promise<LeaveDecision>;
  setTheme(theme:Theme):void;
  dispose():Promise<void>;
};
export interface ForgeHost {
  readonly mode:Mode;
  getDesign(id:DesignId,signal?:AbortSignal):Promise<DesignDocument>;
  saveDesign(input:SaveDesign,signal?:AbortSignal):Promise<DesignDocument>;
  deleteDesign(input:DeleteDesign,signal?:AbortSignal):Promise<void>;
  listDesigns(input:DesignListRequest,signal?:AbortSignal):Promise<DesignPage>;
  getAsset(id:AssetId,signal?:AbortSignal):Promise<Asset>;
  getPreferences(signal?:AbortSignal):Promise<WorkspacePreferences>;
  savePreferences(input:PreferencePatch,signal?:AbortSignal):Promise<WorkspacePreferences>;
}
export type MountContext=Readonly<{root:HTMLElement;signal:AbortSignal;navigate:(route:string)=>void}> & (
  Readonly<{mode:'hosted';host:ForgeHost & {readonly mode:'hosted'}}>|Readonly<{mode:'standalone';host:ForgeHost & {readonly mode:'standalone'}}>);
export type MountForge=(context:MountContext)=>Promise<WorkspaceHandle>;
