import { portableBoosters } from "./boosters.js";
import { priceSourceOf, storeHistory } from "./mtgjson.js";
import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance } from "fastify";
import { deckCoverage } from "./precon-install.js";

export const listVersion = (cards: unknown) => createHash("sha256").update(JSON.stringify(cards)).digest("hex");

export function registerPhoneData(app: FastifyInstance, db: DatabaseSync) {
  app.get("/api/offline/summary", async () => {
    const number = (sql:string) => Number(db.prepare(sql).get()?.n ?? 0);
    const decks = deckCoverage(db);
    const cards = number("SELECT count(*) n FROM cards WHERE removed=0");
    const rules = number("SELECT length(cast(body AS blob)) n FROM magic_rules");
    const rulings = number("SELECT count(*) n FROM rulings");
    const tags = number("SELECT count(*) n FROM tags");
    const priceDate = db.prepare("SELECT max(day) day FROM store_price_history").get()?.day ?? null;
    return { cards, decks, tags, priceDate, rules, rulings,
      estimate: cards*900 + decks.bytes + rules + rulings*260 + tags*160 };
  });
  app.get<{Querystring:{after?:string}}>("/api/offline/precons", async request => {
    const after = Number(request.query.after ?? 0);
    return db.prepare(`SELECT d.rowid cursor,d.code,d.name,d.type,d.cards,s.name setName,s.released_at releasedAt
      FROM sealed_decks d LEFT JOIN sets s ON s.code=lower(d.code)
      WHERE d.issues='[]' AND d.cards IS NOT NULL AND d.rowid>? ORDER BY d.rowid LIMIT 64`).all(after).map(row => {
      const list = JSON.parse(String(row.cards));
      return {cursor:row.cursor, code:row.code,name:row.name,type:row.type,setName:row.setName ?? row.code,
        releasedAt:row.releasedAt,kept:true,verified:true,list,version:listVersion(list)};
    });
  });
  app.get("/api/offline/tags",async () => db.prepare(`SELECT kind,label,description,
    (SELECT count(*) FROM tag_links WHERE tag_id=tags.id) uses FROM tags ORDER BY uses DESC`).all());

  app.get<{Params:{code:string};Querystring:{history?:string;boosters?:string}}>("/api/offline/set/:code",async (req,reply) => {
    const code = req.params.code.toLowerCase();
    if (!/^[a-z0-9]{1,12}$/.test(code)) return reply.code(400).send({error:"Invalid set"});
    const cards = db.prepare("SELECT id,image_url,back_image_url FROM cards WHERE custom=0 AND set_code=? AND removed=0 LIMIT 5001").all(code);
    if (!cards.length || cards.length>5000) return reply.code(400).send({error:"Choose an installed set with up to 5,000 printings."});
    const history: Record<string,unknown> = {};
    if (req.query.history==="1") {
      const read = db.prepare("SELECT day,usd,usd_foil usdFoil,usd_etched usdEtched,eur,eur_foil eurFoil FROM price_history WHERE card_id=? ORDER BY day");
      for (const row of cards) {
        history["/api/cards/"+row.id+"/prices"] = read.all(String(row.id));
        history["/api/cards/"+row.id+"/store-history"] = storeHistory(db,String(row.id));
      }
    }
    const boosters = req.query.boosters==="1" ? portableBoosters(db,code,priceSourceOf(db,req.user?.id)) : [];
    return {code,history,boosters,images:cards.flatMap(c=>[c.image_url,c.back_image_url]).filter(Boolean)};
  });
}
