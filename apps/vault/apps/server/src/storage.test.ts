import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { buildApp } from "./app.js";
import { cardInsertStatement } from "./database.js";
import { defaultTaxonomy } from "./physical-library-model.js";

it("isolates snapshots, preserves occupied locations and rechecks grants",async()=>{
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
    expect((await snap("")).statusCode).toBe(401);
    expect((await snap(b.cookie)).statusCode).toBe(404);
    const first=await snap();
    expect(first.statusCode,first.body).toBe(200);
    expect(first.headers["cache-control"]).toBe("no-store");
    const page=first.json();
    expect(page.rows[0]).toMatchObject({quantity:12,unassigned:12,finish:"regular",classCode:"320",callNumber:"320 SAG TST 1"});
    const read=root+"/snapshots/"+page.snapshotId;
    expect((await request(b.cookie,read)).statusCode).toBe(404);
    expect((await request(a.cookie,read)).json()).toEqual(page);
    db.exec("UPDATE cards SET price_usd=1.30,tcg_r=1.25 WHERE id='sage'");
    expect((await request(b.cookie,read+"/quotes")).statusCode).toBe(404);
    const prices=await request(a.cookie,read+"/quotes");
    expect(prices.statusCode,prices.body).toBe(200);
    expect(prices.json()[page.rows[0].rowId]).toMatchObject({minor:125,source:"tcgplayer",finish:"regular"});
    const create={collectionId,kind:"box",label:"Old",collectionRevision:page.collectionRevision};
    const location=(await request(a.cookie,root+"/locations",create)).json();
    expect(location.label).toBe("Old");
    expect((await request(a.cookie,read)).statusCode).toBe(409);
    db.prepare("INSERT INTO physical_library_locations VALUES(?,?,0,'NM','en',0,'Old',4)").run(collectionId,"sage");
    const change={collectionId,id:location.id,revision:location.revision};
    expect((await request(a.cookie,root+"/locations",{...change,remove:true},"PUT")).statusCode).toBe(409);
    expect((await request(a.cookie,root+"/locations",{...change,label:"New"},"PUT")).statusCode).toBe(200);
    const updated=(await snap()).json();
    expect(updated.rows[0]).toMatchObject({unassigned:8,allocated:4,allocations:[{locationId:location.id,quantity:4}]});
    expect(updated.locations[0]).toMatchObject({id:location.id,label:"New",revision:"2"});
    db.prepare("INSERT INTO members(kind,item_id,user_id) VALUES('collection',?,?)").run(collectionId,b.id);
    expect((await snap(b.cookie)).statusCode).toBe(404);
    await request(a.cookie,"/api/collections/"+collectionId+"/library/settings",{revision:0,shared:true,taxonomy:defaultTaxonomy()},"PUT");
    const member=(await snap(b.cookie)).json();
    expect(member.rows.length).toBe(1);
    expect((await request(b.cookie,root+"/locations",create)).statusCode).toBe(403);
    const original="/api/collections/"+collectionId+"/library/locations";
    const key={cardId:"sage",foil:0,language:"en",condition:"NM",proxy:false};
    expect((await request(b.cookie,original,{...key,revision:0,locations:[]},"PUT")).statusCode).toBe(403);
    const grant={collectionId,userId:b.id,editor:true,collectionRevision:(await list()).revision};
    expect((await request(a.cookie,root+"/editors",grant,"PUT")).statusCode).toBe(200);
    expect((await request(b.cookie,root+"/locations",{...create,label:"Drawer",collectionRevision:(await list()).revision})).statusCode).toBe(200);
    db.prepare("DELETE FROM members WHERE user_id=?").run(b.id);
    expect((await request(b.cookie,root+"/snapshots/"+member.snapshotId)).statusCode).toBe(404);
    expect(db.prepare("SELECT * FROM storage_editors").all()).toHaveLength(0);
    db.prepare("INSERT INTO members(kind,item_id,user_id) VALUES('collection',?,?)").run(collectionId,b.id);
    const viewer=(await snap(b.cookie)).json();
    db.prepare("DELETE FROM members WHERE user_id=?").run(b.id);
    db.prepare("INSERT INTO members(kind,item_id,user_id) VALUES('collection',?,?)").run(collectionId,b.id);
    expect((await request(b.cookie,root+"/snapshots/"+viewer.snapshotId)).statusCode).toBe(409);
    // Existing per-copy location lists may span more than 100 unique locations.
    db.exec("UPDATE collection_cards SET quantity=60");
    db.prepare("INSERT INTO collection_cards(collection_id,card_id,foil,condition,language,proxy,quantity) VALUES(?,?,1,'NM','en',0,60)").run(collectionId,"sage");
    const allocate=db.prepare("INSERT INTO physical_library_locations VALUES(?,?,?,'NM','en',0,?,1)");
    for(let i=0;i<98;i++) allocate.run(collectionId,"sage",i<49?0:1,"Legacy-"+i);
    const hundred=await list();
    expect(hundred.locations).toHaveLength(100);
    const extra=await request(a.cookie,root+"/locations",{...create,label:"Box 101",collectionRevision:hundred.revision});
    expect(extra.statusCode,extra.body).toBe(200);
    expect((await list()).locations).toHaveLength(101);
    allocate.run(collectionId,"sage",1,"Legacy-98");
    allocate.run(collectionId,"sage",1,"Legacy-99");
    const split=(await snap()).json();
    expect(split.rows).toHaveLength(1);
    const second=(await request(a.cookie,root+"/snapshots",{collectionId,cursor:split.nextCursor})).json();
    expect(second.rows[0].finish).toBe("foil");
    expect(second.rows[0].allocated).toBe(51);
    expect(second.nextCursor).toBeUndefined();
    expect((await request(a.cookie,root+"/snapshots",{collectionId,resume:second.snapshotId})).json().rows).toEqual(second.rows);
    db.exec("DELETE FROM physical_library_locations WHERE label LIKE 'Legacy-%'");
    db.exec("DELETE FROM collection_cards WHERE foil=1");
    const insert=db.prepare("INSERT INTO collection_cards(collection_id,card_id,foil,condition,language,proxy,quantity) VALUES(?,?,0,'NM',?,0,1)");
    for(let i=0;i<100;i++) insert.run(collectionId,'sage','en-x'+i);
    const batch=(await snap()).json();
    expect(batch.rows).toHaveLength(100);
    const more={collectionId,cursor:batch.nextCursor};
    expect((await request(a.cookie,root+"/snapshots",more)).json().rows).toHaveLength(1);
    expect((await request(a.cookie,root+"/snapshots",{...more,classCode:"530"})).statusCode).toBe(400);
    db.prepare("UPDATE collection_cards SET quantity=quantity+1 WHERE language='en'").run();
    expect((await request(a.cookie,root+"/snapshots",more)).statusCode).toBe(409);
    db.prepare("UPDATE collections SET kind='wishlist' WHERE id=?").run(collectionId);
    expect((await snap()).statusCode).toBe(404);
  } finally {await app.close();db.close();}
});
