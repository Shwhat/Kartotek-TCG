import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { buildApp } from "./app.js";
import { cardInsertStatement } from "./database.js";
import { defaultTaxonomy } from "./physical-library-model.js";

it("P5-T04 through T08 and T12: assignments are explicit, atomic and replay-safe",async()=>{
  const db=new DatabaseSync(":memory:");
  const app=await buildApp(db,undefined,undefined,undefined,{passwordIterations:1000,allowUnprotectedBootstrap:true,
    signup:true,pictureDownloads:false,mtgjsonSchedule:false});
  try {
    const root="/api/v1/storage";
    const request=(cookie:string,url:string,payload?:object,method:"POST"|"GET"|"PUT"=payload?"POST":"GET")=>
      app.inject({method,url,headers:{cookie,"x-mana-vault":"1"},payload});
    async function signup(name:string){
      const res=await request("","/api/signup",{name,password:"correct horse"});
      return {cookie:String(res.headers["set-cookie"]).split(";")[0]!,id:res.json().id};
    }
    const a=await signup("alice"),b=await signup("bobby");
    const collectionId=(await request(a.cookie,"/api/collections",{name:"Binder"})).json().id;
    cardInsertStatement(db).run("sage","oracle","Sage","{G}",1,"Creature","Destroy target artifact.",
      "G","G","{}","tst","Test Set","1","uncommon",null,"2024-01-01",null);
    db.prepare("INSERT INTO collection_cards(collection_id,card_id,foil,condition,language,proxy,quantity) VALUES(?,?,0,'NM','en',0,12)").run(collectionId,"sage");
    const snap=(cookie=a.cookie)=>request(cookie,root+"/snapshots",{collectionId});
    const list=async()=> (await request(a.cookie,root+"/collections/"+collectionId+"/locations")).json();
    const post=(payload:object,cookie=a.cookie)=>request(cookie,root+"/assignments/confirm",payload);
    const preview=(payload:object,cookie=a.cookie)=>request(cookie,root+"/assignment-previews",payload);
    const read=async()=> (await snap()).json();
    const create=async(label:string)=>{
      const collectionRevision=(await list()).revision;
      const res=await request(a.cookie,root+"/locations",{collectionId,collectionRevision,label,kind:"box"});
      const {id,revision}=res.json();
      return {id,revision};
    };
    const old=await create("Old"),slot=await create("Drawer A");
    db.prepare("INSERT INTO collection_cards(collection_id,card_id,foil,condition,language,proxy,quantity) VALUES(?,?,1,'NM','en',0,6)").run(collectionId,"sage");
    db.prepare("INSERT INTO physical_library_locations VALUES(?,?,0,'NM','en',0,'Old',4)").run(collectionId,"sage");
    const page=await read();
    const moves=page.rows.map((r:{rowId:string,rowRevision:string,allocationRevision:string},i:number)=>({
      rowId:r.rowId,rowRevision:r.rowRevision,allocationRevision:r.allocationRevision,
      source:null,destination:slot,quantity:i?4:8
    }));
    const draft={collectionId,collectionRevision:page.collectionRevision,moves};
    const cmd={...draft,confirmed:true,idempotencyKey:"first"};
    expect((await post(draft)).statusCode).toBe(400);
    expect((await post(cmd,b.cookie)).statusCode).toBe(404);
    expect((await preview(draft)).json().rows.map((r:{unassigned:number})=>r.unassigned)).toEqual([0,2]);
    expect((await read()).rows).toEqual(page.rows);
    expect((await post({...cmd,moves:[moves[0],{...moves[1],quantity:7}]})).json().code).toBe("INSUFFICIENT_STOCK");
    expect((await post({...cmd,moves:[moves[0],{...moves[0],destination:old,quantity:1}]})).statusCode).toBe(409);
    expect((await post({...cmd,moves:[{...moves[0],destination:{...slot,revision:"9"}}]})).statusCode).toBe(409);
    expect((await post({...cmd,moves:[{...moves[0],rowRevision:"9"}]})).statusCode).toBe(409);
    expect((await post({...cmd,snapshotId:page.snapshotId,taxonomyRevision:"99"})).statusCode).toBe(409);
    db.exec("CREATE TRIGGER fail_receipt BEFORE INSERT ON storage_receipts BEGIN SELECT RAISE(ABORT,'fault'); END");
    expect((await post(cmd)).statusCode).toBe(500);
    db.exec("DROP TRIGGER fail_receipt");
    expect((await read()).rows).toEqual(page.rows);
    expect(db.prepare("SELECT * FROM storage_audit").all()).toHaveLength(0);
    const linked={...cmd,snapshotId:page.snapshotId,taxonomyRevision:page.taxonomyRevision};
    const result=await post(linked);
    expect(result.statusCode,result.body).toBe(200);
    const replayed=await post(linked);
    expect(replayed.json()).toEqual(result.json());
    expect(replayed.headers["idempotency-replayed"]).toBe("true");
    expect((await post({...cmd,idempotencyKey:"stale"})).statusCode).toBe(409);
    expect((await post({...cmd,moves:[moves[0]]})).json().code).toBe("IDEMPOTENCY_CONFLICT");
    expect(db.prepare("SELECT * FROM storage_audit").all()).toHaveLength(1);
    expect((await read()).rows.map((r:{unassigned:number})=>r.unassigned)).toEqual([0,2]);
    expect(()=>db.exec("UPDATE collection_cards SET quantity=1 WHERE foil=0")).toThrow();

    db.prepare("INSERT INTO members(kind,item_id,user_id) VALUES('collection',?,?)").run(collectionId,b.id);
    await request(a.cookie,"/api/collections/"+collectionId+"/library/settings",{revision:0,shared:true,taxonomy:defaultTaxonomy()},"PUT");
    expect((await post(cmd,b.cookie)).statusCode).toBe(403);
    const viewerPage=await read();
    const viewerDraft={collectionId,collectionRevision:viewerPage.collectionRevision,
      moves:[{...moves[0],source:old,destination:slot,quantity:2,allocationRevision:"1"}]};
    expect((await preview(viewerDraft,b.cookie)).statusCode).toBe(200);
    expect((await post({...viewerDraft,confirmed:true,idempotencyKey:"viewer"},b.cookie)).statusCode).toBe(403);
    const grant={collectionId,userId:b.id,editor:true,collectionRevision:(await list()).revision};
    expect((await request(a.cookie,root+"/editors",grant,"PUT")).statusCode).toBe(200);
    const current=await read();
    const undo={...cmd,collectionRevision:current.collectionRevision,idempotencyKey:"undo",
      moves:[{...moves[0],source:slot,destination:null,allocationRevision:"1"}]};
    expect((await post(undo,b.cookie)).statusCode).toBe(200);
    const race={...undo,idempotencyKey:"race",moves:[{...moves[0],quantity:6,allocationRevision:"2"}]};
    const responses=await Promise.all([post(race),post(race,b.cookie)]);
    expect(responses.map(r=>r.statusCode).sort()).toEqual([200,409]);
    const independent={...race,idempotencyKey:"other",moves:[{...moves[1],quantity:1,allocationRevision:"1"}]};
    expect((await post(independent)).statusCode).toBe(200);
    expect((await read()).rows.map((r:{unassigned:number})=>r.unassigned)).toEqual([2,1]);
    db.prepare("DELETE FROM members WHERE user_id=?").run(b.id);
    expect((await post(undo,b.cookie)).statusCode).toBe(404);
    const dir=mkdtempSync(join(tmpdir(),"kartotek-assignment-"));
    try {
      const path=join(dir,"backup.sqlite");
      db.prepare("VACUUM INTO ?").run(path);
      const restored=new DatabaseSync(path);
      try {
        for(const table of ["storage_receipts","storage_audit","physical_library_locations",
          "physical_library_location_revisions","storage_editors","storage_locations","collection_cards"]){
          const sql="SELECT * FROM "+table+" ORDER BY rowid";
          expect(restored.prepare(sql).all()).toEqual(db.prepare(sql).all());
        }
        expect(restored.prepare("PRAGMA foreign_key_check").all()).toHaveLength(0);
        const reopened=await buildApp(restored,undefined,undefined,undefined,{
          databasePath:path,passwordIterations:1000,pictureDownloads:false,mtgjsonSchedule:false,
        });
        try {
          const retry=(cookie:string)=>reopened.inject({method:"POST",url:root+"/assignments/confirm",
            headers:{cookie,"x-mana-vault":"1"},payload:linked});
          const replay=await retry(a.cookie);
          expect(replay.statusCode,replay.body).toBe(200);
          expect(replay.json()).toEqual(result.json());
          expect((await retry(b.cookie)).statusCode).toBe(404);
          expect(restored.prepare("SELECT * FROM storage_audit").all()).toHaveLength(4);
          const sql="SELECT * FROM physical_library_locations ORDER BY card_id,foil,label";
          expect(restored.prepare(sql).all()).toEqual(db.prepare(sql).all());
        } finally {await reopened.close();}
      } finally {restored.close();}
    } finally {rmSync(dir,{recursive:true,force:true});}
    db.exec("UPDATE storage_receipts SET created_at=0");
    expect((await post(linked)).json().code).toBe("IDEMPOTENCY_CONFLICT");
  } finally {await app.close();db.close();}
});
