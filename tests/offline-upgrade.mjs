// From a disposable Vault workspace, BASE_VAULT must point to the built prior Vault workspace.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

assert.equal(process.env.NODE_ENV,'test');
assert.ok(process.env.BASE_VAULT);
const root = mkdtempSync(resolve(tmpdir(),'upgrade-'));
const databasePath = resolve(root,'fixture.db');
const attempts = [];
globalThis.fetch = async url => { attempts.push(String(url)); throw new Error('external request'); };
try {
  let before;
  for (const phase of ['baseline','upgrade','rollback']) {
    const src = resolve(phase === 'upgrade' ? process.cwd() : process.env.BASE_VAULT,'apps/server/src');
    const load = name => import(pathToFileURL(resolve(src,name+'.ts')).href);
    const db = (await load('database')).openDatabase(databasePath);
    const app = await (await load('app')).buildApp(db,root,undefined,undefined,{
      requireSignIn:false,databasePath,pictureDownloads:false,mtgjsonSchedule:false
    });
    try {
      if (phase === 'baseline') {
        db.exec(`
          INSERT INTO cards(id,oracle_id,name,type_line,set_code,set_name,collector_number,rarity,finishes,custom)
            VALUES ('c','o','Personal','Land','z','Z','1','common','nonfoil',1),
                   ('ref','x','Reference','Land','a','A','1','common','nonfoil',0);
          INSERT INTO custom_cards(id,design,picture) VALUES('c','{"label":"private"}',X'012345');
          INSERT INTO decks(id,name,format,mode,owner_id) SELECT 'd','Keep','casual','theme',id FROM users LIMIT 1;
          INSERT INTO deck_cards(deck_id,oracle_id,printing_id,quantity,zone) VALUES('d','o','c',3,'main');
          INSERT INTO collections(id,name,owner_id) SELECT 'k','Keep',id FROM users LIMIT 1;
          INSERT INTO collection_cards(collection_id,card_id,quantity) VALUES('k','c',4);
          INSERT INTO forge_designs(id,owner,document) SELECT 'f',public_id,'{"kind":"label","size":{"w":4,"h":5,"t":1}}' FROM users LIMIT 1;
          INSERT INTO sealed_decks(code,name,file_name) VALUES ('A','New','New_A');
        `);
      } else if (phase === 'upgrade') {
        const file = resolve(root,'data.gz');
        writeFileSync(file,gzipSync(JSON.stringify({data:{A:{cards:[{uuid:'u',identifiers:{scryfallId:'ref'}}],
          decks:[{code:'A',name:'New',mainBoard:[{uuid:'u',count:1}]}]}}})));
        const { importAllPrintings } = await load('mtgjson');
        await importAllPrintings(db,file);
        const active = db.prepare("SELECT cards FROM sealed_decks WHERE code='A'").get().cards;
        assert.ok(active);
        writeFileSync(file,gzipSync('{"data":{"A":').subarray(0,12));
        await assert.rejects(importAllPrintings(db,file));
        assert.equal(db.prepare("SELECT cards FROM sealed_decks WHERE code='A'").get().cards,active);
      }
      const rows = ['collections','collection_cards','decks','deck_cards','custom_cards','forge_designs','cards WHERE custom=1']
        .map(table=>db.prepare('SELECT * FROM '+table).all());
      assert.ok(rows.every(r=>r.length));
      if (before) assert.deepEqual(rows,before);
      else before = rows;
      assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
      assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
      console.log(phase,'passed');
    } finally { await app.close(); db.close(); }
  }
  assert.deepEqual(attempts,[]);
} finally { rmSync(root,{recursive:true,force:true}); }
