// Operator-only transfer of public printing facts and verified lists. No SQL,
// filenames, URLs, pictures, rules text or owner-defined fields in the format.
import { createHash } from "node:crypto";
import { closeSync, openSync, readSync, statSync, writeFileSync, statfsSync, fsyncSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { openDatabase } from "./database.js";
import type { ListedCard } from "./precon-install.js";

const format = "kartotek-printings-1";
const source = "Scryfall+MTGJSON";
const limit = 512 * 1024 * 1024;
const maxLine = 512 * 1024;
const invalid = (): never => { throw new Error("Invalid reference pack"); };
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const zones = new Set(["commander","main","sideboard","schemes","planes","displayCommander"]);
function space(folder: string, needed: number) {
  const fs = statfsSync(folder);
  if (fs.bavail * fs.bsize < needed) throw new Error("Not enough space for reference pack");
}
const columns = "id,oracle_id,name,type_line,set_code,set_name,collector_number,rarity,finishes,lang";
export function exportFacts(db: DatabaseSync, file: string) {
  space(dirname(file),limit);
  const fd = openSync(file,"wx",0o600);
  const hash = createHash("sha256");
  let bytes = 0;
  function write(row: unknown[]) {
    const data = Buffer.from(JSON.stringify(row)+"\n");
    bytes += data.length;
    if (bytes > limit - 256 || data.length > maxLine) invalid();
    hash.update(data);
    writeFileSync(fd,data);
  }
  try {
    write([format,source]);
    for (const row of db.prepare("SELECT "+columns+" FROM cards WHERE custom=0 AND removed=0 ORDER BY id").iterate()) {
      if (uuid.test(String(row.id)) && uuid.test(String(row.oracle_id))) write(["printing",...columns.split(",").map(k => row[k])]);
    }
    for (const row of db.prepare("SELECT code,name,file_name,type,cards FROM sealed_decks WHERE issues='[]' AND cards IS NOT NULL ORDER BY code,name").iterate()) {
      const cards = JSON.parse(String(row.cards)) as ListedCard[];
      write(["deck",row.code,row.name,row.file_name,row.type,cards.map(c => [c.uuid,c.scryfallId,c.count,c.foil,c.etched ?? false,c.zone])]);
    }
    writeFileSync(fd,JSON.stringify(["end",bytes,hash.digest("hex")])+"\n");
    fsyncSync(fd);
  } finally { closeSync(fd); }
}

function* lines(fd: number) {
  const chunk = Buffer.alloc(65536);
  let pending = Buffer.alloc(0);
  let total = 0;
  for (;;) {
    const n = readSync(fd,chunk);
    if (!n) break;
    total += n;
    if (total > limit) invalid();
    pending = Buffer.concat([pending,chunk.subarray(0,n)]);
    let start = 0, end: number;
    while ((end = pending.indexOf(10,start)) >= 0) {
      if (end-start > maxLine) invalid();
      yield pending.subarray(start,end+1);
      start = end+1;
    }
    pending = pending.subarray(start);
    if (pending.length > maxLine) invalid();
  }
  if (pending.length) invalid();
}

export function importFacts(db: DatabaseSync, file: string) {
  const info = statSync(file);
  if (!info.isFile() || info.size > limit) invalid();
  const path = String(db.prepare("PRAGMA database_list").get()?.file ?? "");
  if (path) space(dirname(path),info.size * 6 + 64 * 1024 * 1024);
  const insert = db.prepare("INSERT INTO cards("+columns+") VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING");
  const find = db.prepare("SELECT set_code,collector_number,finishes,oracle_id FROM cards WHERE custom=0 AND id=?");
  const put = db.prepare(`INSERT INTO sealed_decks(code,name,file_name,type,cards,issues) VALUES(?,?,?,?,?,'[]')
    ON CONFLICT(code,name) DO UPDATE SET cards=excluded.cards,issues='[]',pending_list=NULL
    WHERE sealed_decks.file_name=excluded.file_name AND sealed_decks.cards IS NULL`);
  const hash = createHash("sha256");
  let bytes = 0, count = 0, done = false, decks = 0;
  const fd = openSync(file,"r");
  try {
    db.exec("BEGIN IMMEDIATE");
    for (const data of lines(fd)) {
      if (done) invalid();
      const row = JSON.parse(data.toString("utf8"));
      if (!Array.isArray(row)) invalid();
      if (!bytes) {
        if (JSON.stringify(row) !== JSON.stringify([format,source])) invalid();
      } else if (row[0] === "end") {
        if (!count || row.length !== 3 || row[1] !== bytes || row[2] !== hash.digest("hex")) invalid();
        done = true;
        continue;
      } else if (row[0] === "printing") {
        const fields = row.slice(1);
        if (decks || fields.length !== 10 || fields.some((v:unknown) => typeof v !== "string" || v.length > 512) ||
          !uuid.test(fields[0]) || !uuid.test(fields[1]) || !/^[a-z0-9]{1,16}$/i.test(fields[4]) ||
          !/^(foil|nonfoil|etched)(,(foil|nonfoil|etched))*$/.test(fields[8])) invalid();
        insert.run(...fields);
        if (find.get(fields[0])?.oracle_id !== fields[1]) invalid();
        count++;
      } else if (row[0] === "deck") {
        const [,code,name,filename,type,items] = row;
        if (row.length !== 6 || [code,name,filename,type].some(v => typeof v !== "string" || v.length > 512) ||
            !/^[A-Z0-9]{1,16}$/.test(code) || !name || !filename || /[\\/]/.test(filename) ||
            !Array.isArray(items) || !items.length || items.length > 4096) invalid();
        const list: ListedCard[] = [];
        for (const item of items) {
          if (!Array.isArray(item) || item.length !== 6) invalid();
          const [uid,id,n,foil,etched,zone] = item;
          if (!uuid.test(uid) || !uuid.test(id) || !Number.isSafeInteger(n) || n<1 || n>10000 ||
              typeof foil !== "boolean" || typeof etched !== "boolean" || !zones.has(zone)) invalid();
          const card = find.get(id) ?? invalid();
          if (!String(card.finishes).split(",").includes(etched ? "etched" : foil ? "foil" : "nonfoil")) invalid();
          list.push({uuid:uid,scryfallId:id,count:n,foil,etched,zone,setCode:String(card.set_code),number:String(card.collector_number)});
        }
        if (!list.some(c => c.zone === "main" || c.zone === "commander")) invalid();
        put.run(code,name,filename,type,JSON.stringify(list));
        decks++;
      } else invalid();
      hash.update(data);
      bytes += data.length;
    }
    if (!done) invalid();
    db.exec("COMMIT");
    return { count,decks };
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  } finally { closeSync(fd); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [, , action, file] = process.argv;
  if (!file || !["import","export"].includes(action ?? "") || !process.env.DATABASE_PATH)
    throw new Error("Set DATABASE_PATH and specify import or export and a local pack file.");
  const db = openDatabase(process.env.DATABASE_PATH);
  try {
    if (action === "export") exportFacts(db,file);
    else console.log(importFacts(db,file));
  } finally { db.close(); }
}
