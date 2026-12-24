import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as c from '../src/index.ts';

const invalid=fn=>assert.throws(fn,{code:'INVALID_INPUT'});
// Synthetic values; Vault counters become opaque wire revisions.
const snapshot={
  snapshotId:'snap-1',collectionId:'col-a',collectionRevision:'5',taxonomyRevision:'2',
  createdAt:'2026-12-17T00:00:00.000Z',expiresAt:'2026-12-17T00:10:00.000Z',
  locations:[{id:'old',label:'Existing drawer',revision:'3'},{id:'slot-a',label:'Drawer A',revision:'1'}],
  rows:[
    {rowId:'r1',printingId:'print-1',finish:'regular',language:'en',condition:'NM',proxy:false,
      quantity:12,rowRevision:'7',allocationRevision:'3',classCode:'530',callNumber:'530 SYN SYN 1',name:'Synthetic card',setCode:'SYN',
      allocations:[{locationId:'old',quantity:4}]},
    {rowId:'r2',printingId:'print-1',finish:'foil',language:'en',condition:'NM',proxy:false,
      quantity:6,rowRevision:'2',allocationRevision:'0',allocations:[]},
    {rowId:'r3',printingId:'print-1',finish:'regular',language:'ja',condition:'LP',proxy:true,
      quantity:2,rowRevision:'1',allocationRevision:'0',allocations:[]}
  ]
};
const moves=snapshot.rows.slice(0,2).map(({rowId,rowRevision,allocationRevision},i)=>({
  rowId,rowRevision,allocationRevision,source:null,destination:{id:'slot-a',revision:'1'},quantity:i?4:8
}));
const preview={collectionId:'col-a',collectionRevision:'5',moves};
const confirmation={...preview,confirmed:true,idempotencyKey:'synthetic-key-1'};

test('identical external IDs stay namespaced',()=>{
  const refs=[['mtg','scryfall'],['mtg','mtgjson'],['synthetic-other','fixture']].map(
    ([franchise,provider])=>c.parseProviderReference({franchise,provider,entityType:'printing',externalId:'same'}));
  assert.equal(new Set(refs.map(ref=>JSON.stringify(ref))).size,3);
});
test('immutable projection distinguishes variants and derives balances',()=>{
  const input=structuredClone(snapshot);
  const {rows}=c.parseStorageSnapshot(input);
  input.rows[0].allocations[0].quantity=9;
  assert.equal(rows[0].allocations[0].quantity,4);
  assert.deepEqual(rows.map(r=>r.callNumber),['530 SYN SYN 1',undefined,undefined]);
  assert.throws(()=>{rows[0].allocations[0].quantity=1},TypeError);
  assert.deepEqual(rows.map(r=>[r.finish,r.language,r.proxy,r.unassigned]),
    [['regular','en',false,8],['foil','en',false,6],['regular','ja',true,2]]);
  for(const patch of [{quantity:3},{quantity:1.5},{owner:'user-b'},{unassigned:99},
    {allocations:[{locationId:'hidden',quantity:1}]},{allocations:Array(2).fill({locationId:'old',quantity:1})}])
    invalid(()=>c.parseStorageSnapshot({...snapshot,rows:[{...snapshot.rows[0],...patch}]}));
  invalid(()=>c.parseStorageSnapshot({...snapshot,rows:Array(2).fill(snapshot.rows[0])}));
  invalid(()=>c.parseStorageSnapshot({...snapshot,expiresAt:snapshot.createdAt}));
});
test('preview and label cannot act as confirmations',()=>{
  const label={designId:'label',designRevision:'1',text:'530 Synthetic card',snapshotId:'snap-1'};
  assert.deepEqual(c.parseLabelProposal(label),label);
  invalid(()=>c.parseAssignmentConfirmation(label));
  assert.deepEqual(c.parseAssignmentPreview(preview),preview);
  invalid(()=>c.parseAssignmentConfirmation(preview));
  invalid(()=>c.parseAssignmentPreview(confirmation));
  assert.deepEqual(c.parseAssignmentConfirmation(confirmation),confirmation);
  const reverse={...moves[0],source:moves[0].destination,destination:null};
  assert.deepEqual(c.parseAssignmentPreview({...preview,moves:[reverse]}).moves,[reverse]);
});
test('reject ambiguous revisions, duplicates and client authority',()=>{
  for(const patch of [{confirmed:false},{confirmed:1},{idempotencyKey:''},{owner:'user-b'},
    {role:'editor'},{snapshotId:'snap-1'},{moves:[]},{moves:[moves[0],moves[0]]},
    {moves:[moves[0],{...moves[1],destination:{id:'slot-a',revision:'2'}}]},
    {moves:[moves[0],{...moves[0],rowRevision:'8',destination:{id:'old',revision:'3'}}]}])
    invalid(()=>c.parseAssignmentConfirmation({...confirmation,...patch}));
  for(const patch of [{quantity:0},{quantity:-1},{quantity:0.5},{quantity:2**53},{quantity:NaN},
    {source:moves[0].destination},{destination:null},{rowRevision:7},{available:999},{destination:{id:'old'}}])
    invalid(()=>c.parseAssignmentConfirmation({...confirmation,moves:[{...moves[0],...patch}]}));
  for(const code of ['INSUFFICIENT_STOCK','REVISION_CONFLICT','IDEMPOTENCY_CONFLICT']){
    const {status,body}=c.errorResponse(code,'req');
    assert.equal(status,409);
    assert.deepEqual(c.parseApiError(body),body);
  }
});
test('export metadata pins bytes without asserting mesh readiness',()=>{
  const data={designId:'drawer',designRevision:'3',format:'stl',units:'mm',parts:['drawer-1'],
    sha256:createHash('sha256').update('abc').digest('hex'),byteLength:3};
  assert.equal(c.parseStorageExport(data).sha256,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  for(const patch of [{sha256:'abc'},{units:'px'},{parts:[]},{parts:['a','a']},{manufacturingReady:true}])
    invalid(()=>c.parseStorageExport({...data,...patch}));
});

test('unsaved suggestions and snapshot-bound confirmation require paired references',()=>{
  assert.deepEqual(c.parseLabelProposal({text:'New'}),{text:'New'});
  invalid(()=>c.parseLabelProposal({text:'New',designId:'incomplete'}));
  const bound={...confirmation,snapshotId:'snap-1',taxonomyRevision:'2'};
  assert.deepEqual(c.parseAssignmentConfirmation(bound),bound);
  assert.throws(()=>c.parseAssignmentPreview({...preview,moves:Array(101).fill(moves[0])}),{code:'LIMIT_EXCEEDED'});
});
