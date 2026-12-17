import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../src/index.ts';

const reject=(fn,code='INVALID_INPUT')=>assert.throws(fn,e=>e instanceof c.ContractError&&e.code===code);
const payload={kind:'label',schemaVersion:1,units:'mm',name:'Test label',parameters:{width:42, nested:{text:'A'}}};
// Synthetic geometry fixture only, not a production validator.
const geometry=(kind,p)=>kind==='label'&&typeof p.width==='number'&&p.width>0;
const summary={id:'design_1',kind:'label',schemaVersion:1,name:'Test',revision:'rev_1',updatedAt:'2026-12-17T00:00:00.000Z'};
const upload={name:'symbol.svg',contentType:'image/svg+xml',size:100,sha256:'a'.repeat(64)};
test('opaque identifiers reject paths, coercion, reserved keys and overlong tokens',()=>{
  for(const parse of [c.parseUserId,c.parseDesignId,c.parseAssetId,c.parseRevision,c.parseIdempotencyKey,c.parseCorrelationId,c.parseCursor]){
    assert.equal(parse('valid_123-A'),'valid_123-A');
    for(const x of [null,42,'','../a','a/b','a.b','a%2fb',' a','a\n','__proto__','constructor','prototype','a'.repeat(513)])reject(()=>parse(x));
  }
});
test('revision checks are exact and stale edits have canonical conflict response',()=>{
  c.assertRevision('a','a');reject(()=>c.assertRevision('a','b'),'REVISION_CONFLICT');reject(()=>c.assertRevision(1,'1'));
  assert.deepEqual(c.errorResponse('REVISION_CONFLICT','req_1'),{status:409,body:{code:'REVISION_CONFLICT',message:'Resource revision changed.',correlationId:'req_1'}});
});
test('error responses cannot echo arbitrary exception details',()=>{
  for(const [code,status] of Object.entries({INVALID_INPUT:400,UNAUTHENTICATED:401,FORBIDDEN:403,NOT_FOUND:404,REVISION_CONFLICT:409,IDEMPOTENCY_CONFLICT:409,LIMIT_EXCEEDED:413,RATE_LIMITED:429,DEPENDENCY_UNAVAILABLE:503,INTERNAL_ERROR:500})){
    const response=c.errorResponse(code,'req_1');assert.equal(response.status,status);assert.deepEqual(c.parseApiError(response.body),response.body);
  }
  reject(()=>c.errorResponse('__proto__','req_1'));reject(()=>c.errorResponse('NOT_FOUND','../log'));reject(()=>c.parseApiError({code:'INTERNAL_ERROR',message:'private path',correlationId:'req_1'}));
});
test('identity display response excludes credentials and unrecognized roles',()=>{
  const id={userId:'user_1',displayName:'A',role:'member',authentication:'session'};
  assert.deepEqual(c.parseHostedIdentity(id),id);
  for(const x of [{...id,token:'secret'},{...id,role:'owner'},{...id,userId:12}])reject(()=>c.parseHostedIdentity(x));
});
test('bounded JSON detaches and deeply freezes valid input',()=>{
  const input={a:{b:[1,true,null,'value']}};const result=c.parseBoundedJsonObject(input);
  assert.deepEqual(JSON.parse(JSON.stringify(result)),input);input.a.b[0]=2;assert.equal(result.a.b[0],1);
  assert.ok(Object.isFrozen(result)&&Object.isFrozen(result.a)&&Object.isFrozen(result.a.b));
});
test('bounded JSON rejects pollution, accessors, special prototypes and non-JSON values',()=>{
  const cycle={};cycle.self=cycle;let invoked=false;const accessor={get x(){invoked=true;return 1;}};
  for(const bad of [cycle,accessor,{a:NaN},{a:Infinity},{a:undefined},{a:1n},{a:new Date()},{a:[,1]},JSON.parse('{"a":{"__proto__":{"admin":true}}}'),JSON.parse('{"constructor":1}'),Object.create({x:1}),{a:Symbol()}])reject(()=>c.parseBoundedJsonObject(bad));
  assert.equal(invoked,false);
  reject(()=>c.parseBoundedJsonObject([1]));reject(()=>c.parseBoundedJsonObject(null));
});
test('bounded JSON enforces depth, nodes and UTF-8 encoded size',()=>{
  let nested={};for(let i=0;i<40;i++)nested={nested};
  reject(()=>c.parseBoundedJsonObject(nested),'LIMIT_EXCEEDED');
  reject(()=>c.parseBoundedJsonObject({a:Array(c.LIMITS.nodes).fill(1)}),'LIMIT_EXCEEDED');
  reject(()=>c.parseBoundedJsonObject({a:'x'.repeat(c.LIMITS.string+1)}),'LIMIT_EXCEEDED');
  reject(()=>c.parseBoundedJsonObject({a:Array(4).fill('漢'.repeat(c.LIMITS.string))}),'LIMIT_EXCEEDED');
});
test('design envelope requires correct units, schema and domain validator',()=>{
  assert.equal(c.parseDesignPayload(payload,geometry).parameters.width,42);
  assert.ok(c.DESIGN_KINDS.includes('drawers')&&c.DESIGN_KINDS.includes('project'));
  for(const bad of [{...payload,units:'in'},{...payload,schemaVersion:2},{...payload,kind:'bad'},{...payload,parameters:{width:-1}},{...payload,ownerId:'user_2'}])reject(()=>c.parseDesignPayload(bad,geometry));
  reject(()=>c.parseDesignPayload(payload));reject(()=>c.parseDesignPayload(payload,()=>false));reject(()=>c.parseDesignPayload(payload,()=>{throw Error('secret');}));
});
test('save and delete contracts distinguish creation from revisioned updates',()=>{
  const create={operation:'create',idempotencyKey:'op_1',design:payload};
  const update={...create,operation:'update',id:'design_1',expectedRevision:'rev_1'};
  assert.equal(c.parseSaveDesign(create,geometry).operation,'create');
  assert.equal(c.parseSaveDesign(update,geometry).expectedRevision,'rev_1');
  for(const bad of [{...create,id:'d'},{...create,expectedRevision:'r'},{...update,expectedRevision:undefined},{...update,ownerId:'u'},{...create,idempotencyKey:''}])reject(()=>c.parseSaveDesign(bad,geometry));
  assert.deepEqual(c.parseDeleteDesign({id:'d',expectedRevision:'r'}),{id:'d',expectedRevision:'r'});
  reject(()=>c.parseDeleteDesign({id:'d'}));
});
test('document and list contracts enforce real UTC timestamp, unique IDs and bounded pagination',()=>{
  assert.equal(c.parseDesignDocument({...payload,id:summary.id,revision:summary.revision,updatedAt:summary.updatedAt},geometry).revision,'rev_1');
  assert.deepEqual(c.parseDesignListRequest({}),{limit:25});
  assert.deepEqual(c.parseDesignListRequest({limit:100,cursor:'next_1'}),{limit:100,cursor:'next_1'});
  for(const bad of [{limit:0},{limit:101},{limit:'2'},{cursor:null},{ownerId:'u'}])reject(()=>c.parseDesignListRequest(bad));
  assert.deepEqual(c.parseDesignPage({items:[summary],nextCursor:null}),{items:[summary],nextCursor:null});
  reject(()=>c.parseDesignPage({items:[summary,summary],nextCursor:null}));
  reject(()=>c.parseDesignSummary({...summary,updatedAt:'2026-02-30T00:00:00.000Z'}));
});
test('asset metadata is strict; upload cannot set scope, path, owner or rights',()=>{
  assert.deepEqual(c.parseUploadMetadata(upload),upload);
  for(const extra of [{scope:'standard'},{ownerId:'u'},{path:'/tmp/a'},{provenance:{rights:'approved'}},{contentType:'text/html'},{sha256:'x'},{size:0}])reject(()=>c.parseUploadMetadata({...upload,...extra}));
  reject(()=>c.parseUploadMetadata({...upload,size:c.LIMITS.svgBytes+1}),'LIMIT_EXCEEDED');
  const metadata={...upload,id:'asset_1',scope:'private',provenance:{source:'user-upload',reference:'upload_1',rights:'unreviewed'}};
  assert.deepEqual(c.parseAssetMetadata(metadata),metadata);reject(()=>c.parseAssetMetadata({...metadata,scope:'standard'}));
});
test('preference patch has revision, permitted fields and explicit mode',()=>{
  assert.deepEqual(c.parsePreferencePatch({expectedRevision:'r',changes:{theme:'dark',guides:false}}),{expectedRevision:'r',changes:{theme:'dark',guides:false}});
  assert.equal(c.parseWorkspacePreferences({revision:'r',theme:'light',view:'3d',side2d:'front',guides:true}).view,'3d');
  for(const bad of [{expectedRevision:'r',changes:{}},{expectedRevision:'r',changes:{ownerId:'u'}},{expectedRevision:'r',changes:{guides:1}},{changes:{theme:'dark'}}])reject(()=>c.parsePreferencePatch(bad));
  assert.equal(c.parseMode('hosted'),'hosted');assert.equal(c.parseMode('standalone'),'standalone');reject(()=>c.parseMode(undefined));reject(()=>c.parseMode('auto'));
});

test('invalid update or response metadata is rejected before invoking domain validation',()=>{
  let calls=0;const validate=()=>{calls++;return true;};
  const update={operation:'update',id:'design_1',expectedRevision:'rev_1',idempotencyKey:'op_1',design:payload};
  for(const bad of [{...update,id:'../invalid'},{...update,expectedRevision:''}])reject(()=>c.parseSaveDesign(bad,validate));
  const doc={...payload,id:summary.id,revision:summary.revision,updatedAt:summary.updatedAt};
  for(const bad of [{...doc,id:'../invalid'},{...doc,revision:''},{...doc,updatedAt:'invalid'}])reject(()=>c.parseDesignDocument(bad,validate));
  assert.equal(calls,0);
  c.parseSaveDesign(update,validate);c.parseDesignDocument(doc,validate);assert.equal(calls,2);
});
