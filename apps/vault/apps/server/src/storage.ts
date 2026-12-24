import {cachedQuote} from "../../../../../packages/card-providers/quotes.mjs";
import {activeSource} from "./price-context.js";
import {createHash,randomUUID} from "node:crypto";
import type {DatabaseSync} from "node:sqlite";
import type {FastifyInstance,FastifyRequest} from "fastify";
import * as c from "../../../../../packages/shared-contracts/dist/index.js";
import {access} from "./library.js";
import {callNumber,defaultTaxonomy,effectivePrimary,type TaxonomyNode} from "./physical-library-model.js";

const digest=(...values:unknown[])=>createHash("sha256").update(JSON.stringify(values)).digest("hex");
function fail(code:c.ErrorCode):never {throw new c.ContractError(code);}
function fields(input:unknown,keys:string[]){
  const data=c.parseBoundedJsonObject(input);
  if(Object.keys(data).some(key=>!keys.includes(key))) fail("INVALID_INPUT");
  return data;
}
function labelOf(input:unknown){
  if(typeof input!=="string" || !input.trim() || input.length>120 || /[\x00-\x1f\x7f]/.test(input)) fail("INVALID_INPUT");
  return input.trim();
}

export function registerStorage(server:FastifyInstance,db:DatabaseSync,live:(req:FastifyRequest)=>()=>boolean){
  db.exec(`
    CREATE TABLE IF NOT EXISTS storage_receipts(
      collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      actor INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      operation TEXT NOT NULL, payload_hash TEXT NOT NULL, created_at INTEGER NOT NULL,
      receipt TEXT NOT NULL, PRIMARY KEY(collection_id,actor,operation));
    CREATE TABLE IF NOT EXISTS storage_audit(
      receipt_id TEXT PRIMARY KEY, collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      actor INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at INTEGER NOT NULL,
      row_count INTEGER NOT NULL, payload_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS storage_stock_versions(
      collection_id TEXT PRIMARY KEY REFERENCES collections(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS storage_locations(
      id TEXT PRIMARY KEY, collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      label TEXT COLLATE NOCASE NOT NULL, kind TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
      UNIQUE(collection_id,label));
    CREATE TABLE IF NOT EXISTS storage_editors(
      collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY(collection_id,user_id));
    CREATE TRIGGER IF NOT EXISTS storage_revoke AFTER DELETE ON members WHEN OLD.kind='collection'
      BEGIN
        DELETE FROM storage_editors WHERE collection_id=OLD.item_id AND user_id=OLD.user_id;
        INSERT INTO storage_epochs(collection_id,revision) SELECT id,1 FROM collections WHERE id=OLD.item_id
          ON CONFLICT(collection_id) DO UPDATE SET revision=revision+1;
      END;
    CREATE TRIGGER IF NOT EXISTS storage_unshare AFTER UPDATE OF shared ON physical_library_settings
      WHEN NEW.shared=0 BEGIN DELETE FROM storage_editors WHERE collection_id=NEW.collection_id; END;
    CREATE TRIGGER IF NOT EXISTS storage_owner AFTER UPDATE OF owner_id ON collections
      BEGIN DELETE FROM storage_editors WHERE collection_id=OLD.id; END;
    CREATE TABLE IF NOT EXISTS storage_epochs(
      collection_id TEXT PRIMARY KEY REFERENCES collections(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL DEFAULT 0);
    INSERT OR IGNORE INTO storage_locations(id,collection_id,label,kind)
      SELECT lower(hex(randomblob(16))),collection_id,label,'other' FROM physical_library_locations;
    CREATE TRIGGER IF NOT EXISTS storage_register AFTER INSERT ON physical_library_locations
      BEGIN INSERT OR IGNORE INTO storage_locations(id,collection_id,label,kind)
        VALUES(lower(hex(randomblob(16))),NEW.collection_id,NEW.label,'other'); END;
  `);
  for(const table of ["collection_cards","physical_library_classifications","physical_library_location_revisions",
    "physical_library_settings","physical_library_locations","storage_locations","storage_editors"]){
    for(const event of ["INSERT","UPDATE","DELETE"]){
      const ref=event==="DELETE"?"OLD":"NEW";
      db.exec(`CREATE TRIGGER IF NOT EXISTS storage_${table}_${event} AFTER ${event} ON ${table}
        BEGIN INSERT INTO storage_epochs(collection_id,revision)
          SELECT id,1 FROM collections WHERE id=${ref}.collection_id
          ON CONFLICT(collection_id) DO UPDATE SET revision=revision+1; END;`);
    }
  }
  // Full page epochs include allocations. Commands compare stock and the
  // affected rows separately so independent assignments can share a drawer.
  for(const event of ["INSERT","UPDATE","DELETE"]){
    const ref=event==="DELETE"?"OLD":"NEW";
    db.exec(`CREATE TRIGGER IF NOT EXISTS storage_stock_${event} AFTER ${event} ON collection_cards
      BEGIN INSERT INTO storage_stock_versions(collection_id,revision)
        SELECT id,1 FROM collections WHERE id=${ref}.collection_id
        ON CONFLICT(collection_id) DO UPDATE SET revision=revision+1; END;`);
  }
  function permission(id:string,user:number){
    const grant=access(db,"collection",id,user);
    const row=db.prepare(`SELECT s.shared,s.taxonomy,s.revision,coalesce(v.revision,0) AS stock,coalesce(e.revision,0) AS epoch
      FROM collections c LEFT JOIN physical_library_settings s ON s.collection_id=c.id
      LEFT JOIN storage_stock_versions v ON v.collection_id=c.id LEFT JOIN storage_epochs e ON e.collection_id=c.id WHERE c.id=? AND c.kind='collection'`).get(id);
    if(!row || !grant || (grant.role!=="owner" && !row.shared)) fail("NOT_FOUND");
    const owner=grant.role==="owner";
    const editors=db.prepare("SELECT user_id FROM storage_editors WHERE collection_id=? ORDER BY user_id").all(id);
    const editor=owner || editors.some(e=>e.user_id===user);
    return {owner,editor,editorIds:owner?editors.map(e=>e.user_id):[],epoch:row.epoch,revision:digest(id,grant.ownerId,row.stock,row.revision,editors,locations(id)),taxonomyRevision:String(row.revision??0),
      taxonomy:(row.taxonomy?JSON.parse(String(row.taxonomy)):defaultTaxonomy()) as TaxonomyNode[]};
  }
  function locations(id:string){
    return db.prepare("SELECT id,label,kind,revision FROM storage_locations WHERE collection_id=? ORDER BY id").all(id)
      .map(l=>({id:String(l.id),label:String(l.label),kind:String(l.kind),revision:String(l.revision)}));
  }
  function atomic<T>(run:()=>T){
    db.exec("BEGIN IMMEDIATE");
    try {const result=run();db.exec("COMMIT");return result;}
    catch(error){db.exec("ROLLBACK");throw error;}
  }
  const requests=new Map<number,{start:number,count:number}>();
  const pages=new Map<string,{user:number,epoch:unknown,page:c.StorageSnapshot,scope:string,start:number,offset:number}>();
  function getPage(key:unknown,user:number){
    const entry=pages.get(c.parseSnapshotId(key));
    if(!entry || entry.user!==user || Date.parse(entry.page.expiresAt)<=Date.now()) fail("NOT_FOUND");
    const page=entry.page;
    const current=permission(page.collectionId,user);
    if(entry.epoch!==current.epoch) fail("REVISION_CONFLICT");
    c.assertRevision(page.collectionRevision,current.revision);
    return page;
  }
  type Preview=ReturnType<typeof c.parseAssignmentPreview>;
  function assign(user:number,command:Preview|c.AssignmentConfirmation,replayed?:()=>void){
    const id=command.collectionId;
    const grant=permission(id,user);
    const confirm="idempotencyKey" in command;
    if(confirm&&!grant.editor) fail("FORBIDDEN");
    const payloadHash=digest(command);
    const now=Date.now();
    if(confirm){
      const prior=db.prepare(`SELECT payload_hash,created_at,receipt FROM storage_receipts
        WHERE collection_id=? AND actor=? AND operation=?`).get(id,user,command.idempotencyKey);
      if(prior){
        if(prior.payload_hash!==payloadHash || now-Number(prior.created_at)>=86400000) fail("IDEMPOTENCY_CONFLICT");
        replayed?.();
        return JSON.parse(String(prior.receipt));
      }
    }
    c.assertRevision(command.collectionRevision,grant.revision);
    if(command.snapshotId){
      const page=getPage(command.snapshotId,user);
      if(page.collectionId!==id || command.moves.some(m=>!page.rows.some(r=>r.rowId===m.rowId))) fail("INVALID_INPUT");
      c.assertRevision(command.taxonomyRevision,grant.taxonomyRevision);
    }
    const targets=new Map(locations(id).map(l=>[l.id,l]));
    const grouped=new Map<c.RowId,Preview["moves"][number][]>();
    for(const move of command.moves){
      for(const end of [move.source,move.destination]){
        if(!end) continue;
        const target=targets.get(end.id);
        if(!target) fail("NOT_FOUND");
        c.assertRevision(end.revision,target.revision);
      }
      const moves=grouped.get(move.rowId)??[];
      moves.push(move);
      grouped.set(move.rowId,moves);
    }

    const match="collection_id=? AND card_id=? AND foil=? AND condition=? AND language=? AND proxy=?";
    const read=db.prepare(`SELECT s.id,l.quantity FROM physical_library_locations l
      JOIN storage_locations s ON s.collection_id=l.collection_id AND s.label=l.label
      WHERE l.collection_id=? AND l.card_id=? AND l.foil=? AND l.condition=? AND l.language=? AND l.proxy=?`);
    const plans=[];
    // Resolve the opaque copy IDs from the authenticated collection only.
    // Close the read cursor before changing any allocations.
    const inventory=db.prepare(`SELECT i.card_id,i.foil,i.condition,i.language,i.proxy,i.quantity,
      a.revision AS classification_revision FROM collection_cards i JOIN cards k ON k.id=i.card_id
      LEFT JOIN physical_library_classifications a ON a.collection_id=i.collection_id AND a.oracle_id=k.oracle_id
      WHERE i.collection_id=?`);
    for(const row of inventory.iterate(id)){
      const key=[id,String(row.card_id),Number(row.foil),String(row.condition),String(row.language),Number(row.proxy)];
      const rowId=c.parseRowId(digest(...key));
      const moves=grouped.get(rowId);
      if(!moves) continue;
      const revision=db.prepare("SELECT revision FROM physical_library_location_revisions WHERE "+match).get(...key);
      const before=Number(revision?.revision??0);
      const owned=Number(row.quantity);
      const stock=new Map<string|null,number>();
      let unassigned=owned;
      for(const a of read.all(...key)){
        stock.set(String(a.id),Number(a.quantity));
        unassigned-=Number(a.quantity);
      }
      stock.set(null,unassigned);
      // Incoming stock cannot fund another outgoing move in this batch.
      for(const move of moves){
        c.assertRevision(move.rowRevision,digest(rowId,owned,row.classification_revision));
        c.assertRevision(move.allocationRevision,String(before));
        const from=move.source?.id??null;
        const available=stock.get(from)??0;
        if(move.quantity>available) fail("INSUFFICIENT_STOCK");
        stock.set(from,available-move.quantity);
      }
      for(const move of moves){
        const to=move.destination?.id??null;
        stock.set(to,(stock.get(to)??0)+move.quantity);
      }
      const allocations=Array.from(stock,([locationId,quantity])=>({locationId,quantity}))
        .filter(a=>a.locationId!==null&&a.quantity>0);
      if(allocations.length>c.LIMITS.page) fail("LIMIT_EXCEEDED");
      const remaining=stock.get(null)!;
      if(!Number.isSafeInteger(owned)||remaining<0||remaining>owned) fail("INSUFFICIENT_STOCK");
      plans.push({key,before,result:{rowId,owned,unassigned:remaining,allocated:owned-remaining,allocations,
        allocationRevision:String(before+(confirm?1:0))}});
      if(plans.length===grouped.size) break;
    }
    if(plans.length!==grouped.size) fail("NOT_FOUND");
    const rows=plans.map(p=>p.result);
    if(!confirm) return {collectionId:id,rows};
    const cas=db.prepare(`INSERT INTO physical_library_location_revisions
      (collection_id,card_id,foil,condition,language,proxy,revision) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(collection_id,card_id,foil,condition,language,proxy)
      DO UPDATE SET revision=excluded.revision WHERE revision=?`);
    const clear=db.prepare("DELETE FROM physical_library_locations WHERE "+match);
    const insert=db.prepare(`INSERT INTO physical_library_locations
      (collection_id,card_id,foil,condition,language,proxy,label,quantity) VALUES(?,?,?,?,?,?,?,?)`);
    for(const {key,before,result} of plans){
      if(cas.run(...key,before+1,before).changes!==1) fail("REVISION_CONFLICT");
      clear.run(...key);
      for(const a of result.allocations) insert.run(...key,targets.get(a.locationId!)!.label,a.quantity);
    }
    const receipt={receiptId:randomUUID(),collectionId:id,confirmedAt:new Date(now).toISOString(),rows};
    db.prepare(`INSERT INTO storage_receipts(collection_id,actor,operation,payload_hash,created_at,receipt)
      VALUES(?,?,?,?,?,?)`).run(id,user,command.idempotencyKey,payloadHash,now,JSON.stringify(receipt));
    db.prepare(`INSERT INTO storage_audit(receipt_id,collection_id,actor,created_at,row_count,payload_hash)
      VALUES(?,?,?,?,?,?)`).run(receipt.receiptId,id,user,now,rows.length,payloadHash);
    return receipt;
  }
  server.register(async app=>{
    app.setErrorHandler((err,_,reply)=>{
      const status=(err as {statusCode?:number}).statusCode;
      const e=c.errorResponse(err instanceof c.ContractError?err.code:
        status===413?"LIMIT_EXCEEDED":status&&status<500?"INVALID_INPUT":"INTERNAL_ERROR",randomUUID());
      return reply.code(e.status).send(e.body);
    });
    app.addHook("preHandler",async req=>{
      if(!live(req)()) fail("UNAUTHENTICATED");
      const now=Date.now(),user=req.user!.id;
      for(const [id,window] of requests) if(now-window.start>=60000) requests.delete(id);
      const window=requests.get(user)??{start:now,count:0};
      requests.set(user,window);
      if(++window.count>120) fail("RATE_LIMITED");
      const expected=req.headers["x-kartotek-account"];
      if(expected!==undefined && expected!==req.principal?.identity.userId) fail("FORBIDDEN");
    });
    app.post("/assignment-previews",{bodyLimit:131072},async req=>
      atomic(()=>assign(req.user!.id,c.parseAssignmentPreview(req.body))));
    app.post("/assignments/confirm",{bodyLimit:131072},async (req,reply)=>{
      const command=c.parseAssignmentConfirmation(req.body);
      return atomic(()=>assign(req.user!.id,command,()=>{reply.header("Idempotency-Replayed","true");}));
    });
    app.get<{Params:{id:string}}>("/snapshots/:id",async req=>getPage(req.params.id,req.user!.id));
    app.get<{Params:{id:string}}>("/snapshots/:id/quotes",async req=>{
      const page=getPage(req.params.id,req.user!.id);
      const card=db.prepare(`SELECT price_usd,price_usd_foil,price_usd_etched,tcg_r,tcg_rf,tcg_re,
        ck_r,ck_rf,ck_re,cs_r,cs_rf,cs_re FROM cards WHERE id=? AND custom=0`);
      const source=activeSource();
      return Object.fromEntries(page.rows.map(row=>[row.rowId,cachedQuote(row,source,card.get(row.printingId))]));
    });
    app.post("/snapshots",{bodyLimit:16384},async req=>atomic(()=>{
      const user=req.user!.id;
      const data=fields(req.body,["collectionId","cursor","resume","locationId","classCode","rowIds"]);
      const id=c.parseCollectionId(data.collectionId);
      const grant=permission(id,user);
      const all=locations(id);
      const filter=data.locationId===undefined?null:c.parseLocationId(data.locationId);
      if(filter&&!all.some(l=>l.id===filter)) fail("NOT_FOUND");
      const code=data.classCode===undefined?null:labelOf(data.classCode);
      const selected=data.rowIds===undefined?null:data.rowIds;
      if(selected!==null&&(!Array.isArray(selected)||!selected.length||selected.length>100)) fail("INVALID_INPUT");
      const ids=Array.isArray(selected)?selected.map(c.parseRowId):null;
      const cursor=data.cursor===undefined?null:getPage(data.cursor,user);
      const previous=cursor?pages.get(cursor.snapshotId):null;
      const scope=digest(id,filter,code,ids);
      if(cursor && (!cursor.nextCursor || previous?.scope!==scope)) fail("INVALID_INPUT");
      // A refresh may reuse only the offset of the caller's former page.
      // Authorize again and project fresh rows even when its old epoch is stale.
      const resume=data.resume===undefined?null:pages.get(c.parseSnapshotId(data.resume));
      if(resume && (cursor||resume.user!==user||resume.scope!==scope)) fail("INVALID_INPUT");
      const offset=resume?.start??previous?.offset??0;
      const records=db.prepare(`SELECT i.*,c.name,c.set_code,c.collector_number,c.type_line,c.oracle_text,
        a.roles,a.primary_mode,a.primary_id,a.staple,a.revision AS classification_revision,
        coalesce(r.revision,0) AS allocation_revision
        FROM collection_cards i JOIN cards c ON c.id=i.card_id
        LEFT JOIN physical_library_classifications a ON a.collection_id=i.collection_id AND a.oracle_id=c.oracle_id
        LEFT JOIN physical_library_location_revisions r USING(collection_id,card_id,foil,condition,language,proxy)
        WHERE i.collection_id=? ORDER BY i.card_id,i.foil,i.condition,i.language,i.proxy LIMIT 101 OFFSET ?`).all(id,offset);
      const allocations=db.prepare(`SELECT s.id,l.quantity FROM physical_library_locations l JOIN storage_locations s
        ON s.collection_id=l.collection_id AND s.label=l.label
        WHERE l.collection_id=? AND l.card_id=? AND l.foil=? AND l.condition=? AND l.language=? AND l.proxy=?`);
      let consumed=0, full=false;
      const referenced=new Set<string>();
      const rows=records.slice(0,100).flatMap(r=>{
        if(full) return [];
        consumed++;
        const key=[id,String(r.card_id),Number(r.foil),String(r.condition),String(r.language),Number(r.proxy)];
        const rowId=digest(...key);
        if(ids&&!ids.includes(c.parseRowId(rowId))) return [];
        const assigned=allocations.all(...key).map(a=>({locationId:String(a.id),quantity:Number(a.quantity)}));
        if(filter&&!assigned.some(a=>a.locationId===filter)) return [];
        const primary=effectivePrimary({type_line:String(r.type_line),oracle_text:r.oracle_text?String(r.oracle_text):null},
          {roles:r.roles?JSON.parse(String(r.roles)):null,primaryMode:r.primary_mode==="manual"?"manual":"auto",
           primaryId:r.primary_id?String(r.primary_id):null,staple:!!r.staple,revision:Number(r.classification_revision??0)});
        const classCode=grant.taxonomy.find(n=>n.id===primary)?.code;
        if(code&&code!==classCode) return [];
        const shelf=callNumber(classCode??null,{name:String(r.name),set_code:String(r.set_code),collector_number:String(r.collector_number)});
        const additions=assigned.filter(a=>!referenced.has(a.locationId));
        if(referenced.size+additions.length>c.LIMITS.page){
          if(consumed===1) fail("LIMIT_EXCEEDED");
          full=true;
          consumed--;
          return [];
        }
        for(const a of additions) referenced.add(a.locationId);
        return [{rowId,printingId:r.card_id,finish:["regular","foil","etched"][Number(r.foil)],language:r.language,
          condition:r.condition,proxy:!!r.proxy,quantity:r.quantity,allocations:assigned,name:r.name,setCode:r.set_code,
          ...(classCode?{classCode}:{}),...(shelf?{callNumber:shelf}:{}),rowRevision:digest(rowId,r.quantity,r.classification_revision),
          allocationRevision:String(r.allocation_revision)}];
      });
      const now=Date.now();
      const snapshotId=randomUUID();
      const page=c.parseStorageSnapshot({snapshotId,collectionId:id,collectionRevision:grant.revision,
        taxonomyRevision:grant.taxonomyRevision,createdAt:new Date(now).toISOString(),expiresAt:new Date(now+300000).toISOString(),
        locations:all.filter(l=>all.length<=100||rows.some(r=>r.allocations.some(a=>a.locationId===l.id)))
          .map(({id,label,revision})=>({id,label,revision})),rows,
        ...(records.length>consumed?{nextCursor:snapshotId}:{})});
      for(const [key,value] of pages) if(Date.parse(value.page.expiresAt)<=now) pages.delete(key);
      if(pages.size>=128) pages.delete(pages.keys().next().value!);
      pages.set(page.snapshotId,{user,epoch:grant.epoch,page,scope,start:offset,offset:offset+consumed});
      return page;
    }));
    app.get<{Params:{id:string}}>("/collections/:id/locations",async req=>{
      const id=c.parseCollectionId(req.params.id);
      const {owner,editor,editorIds,revision}=permission(id,req.user!.id);
      return {owner,editor,editorIds,revision,locations:locations(id)};
    });
    app.put("/editors",async req=>atomic(()=>{
      const data=fields(req.body,["collectionId","userId","editor","collectionRevision"]);
      const id=c.parseCollectionId(data.collectionId);
      const grant=permission(id,req.user!.id);
      if(!grant.owner) fail("FORBIDDEN");
      c.assertRevision(data.collectionRevision,grant.revision);
      if(typeof data.userId!=="number"||!Number.isSafeInteger(data.userId)||typeof data.editor!=="boolean") fail("INVALID_INPUT");
      if(access(db,"collection",id,data.userId)?.role!=="member") fail("NOT_FOUND");
      db.prepare(data.editor?"INSERT OR IGNORE INTO storage_editors(collection_id,user_id) VALUES(?,?)":
        "DELETE FROM storage_editors WHERE collection_id=? AND user_id=?").run(id,data.userId);
      return {revision:permission(id,req.user!.id).revision};
    }));
    app.post("/locations",async req=>atomic(()=>{
      const data=fields(req.body,["collectionId","label","kind","collectionRevision"]);
      const id=c.parseCollectionId(data.collectionId);
      const grant=permission(id,req.user!.id);
      if(!grant.editor) fail("FORBIDDEN");
      c.assertRevision(data.collectionRevision,grant.revision);
      const label=labelOf(data.label);
      if(typeof data.kind!=="string"||!["box","drawer","binder","case","other"].includes(data.kind)) fail("INVALID_INPUT");
      const locationId=randomUUID();
      if(!db.prepare("INSERT OR IGNORE INTO storage_locations(id,collection_id,label,kind) VALUES(?,?,?,?)")
        .run(locationId,id,label,data.kind).changes) fail("REVISION_CONFLICT");
      return {id:locationId,label,kind:data.kind,revision:"1"};
    }));
    app.put("/locations",async req=>atomic(()=>{
      const data=fields(req.body,["collectionId","id","revision","label","remove"]);
      const id=c.parseCollectionId(data.collectionId);
      if(!permission(id,req.user!.id).editor) fail("FORBIDDEN");
      const locationId=c.parseLocationId(data.id);
      const current=locations(id).find(l=>l.id===locationId);
      if(!current) fail("NOT_FOUND");
      c.assertRevision(data.revision,current.revision);
      if(data.remove===true && data.label===undefined){
        if(db.prepare("SELECT 1 FROM physical_library_locations WHERE collection_id=? AND label=? COLLATE NOCASE")
          .get(id,current.label)) fail("REVISION_CONFLICT");
        db.prepare("DELETE FROM storage_locations WHERE id=?").run(locationId);
        return {removed:true};
      }
      if(data.remove!==undefined) fail("INVALID_INPUT");
      const label=labelOf(data.label);
      if(!db.prepare("UPDATE OR IGNORE storage_locations SET label=?,revision=revision+1 WHERE id=?")
        .run(label,locationId).changes) fail("REVISION_CONFLICT");
      db.prepare(`UPDATE physical_library_location_revisions AS r SET revision=revision+1
        WHERE collection_id=? AND EXISTS(SELECT 1 FROM physical_library_locations l WHERE l.collection_id=r.collection_id
        AND l.card_id=r.card_id AND l.foil=r.foil AND l.condition=r.condition AND l.language=r.language
        AND l.proxy=r.proxy AND l.label=? COLLATE NOCASE)`).run(id,current.label);
      db.prepare("UPDATE physical_library_locations SET label=? WHERE collection_id=? AND label=? COLLATE NOCASE")
        .run(label,id,current.label);
      return {...current,label,revision:String(Number(current.revision)+1)};
    }));
  },{prefix:"/api/v1/storage"});
}
