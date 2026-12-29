import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { cardExtrasStatement, cardInsertStatement, initializeDatabase } from "./database.js";
import { matchScan, NameMatcher, normalize, readInfoLine, similarity } from "./scan.js";
import { bestName, buildNameIndex } from "./scan-core.js";

const legal = JSON.stringify({ commander: "legal" });

function seed(db: DatabaseSync) {
  const database = db;
  const insert = cardInsertStatement(database);
  const extras = cardExtrasStatement(database);
  const card = (id: string, oracle: string, name: string, set: string, number: string, released: string, promo = 0) => {
    insert.run(id, oracle, name, "{R}", 1, "Instant", "", "R", "R", legal, set, set.toUpperCase(), number, "common", null, released, "Artist");
    extras.run("nonfoil,foil", promo, 0, id);
  };
  card("pc-trk", "o-plasma", "Plasma Cascade", "trk", "164", "2026-11-14");
  card("bolt-lea", "o-bolt", "Lightning Bolt", "lea", "161", "1993-08-05");
  card("bolt-m10", "o-bolt", "Lightning Bolt", "m10", "146", "2009-07-17");
  card("bolt-promo", "o-bolt", "Lightning Bolt", "pm10", "146p", "2009-07-17", 1);
  card("drone", "o-drone", "Tenacious Drone", "trk", "133", "2026-11-14");
  card("fable", "o-fable", "Fable of the Mirror-Breaker // Reflection of Kiki-Jiki", "neo", "141", "2022-02-18");
  card("titanoth-iko", "o-titanoth", "Titanoth Rex", "iko", "174", "2020-04-24");
  card("titanoth-godzilla", "o-titanoth", "Titanoth Rex", "iko", "374", "2020-04-24");
  card("titanoth-new", "o-titanoth", "Titanoth Rex", "j25", "700", "2024-11-15");
  db.prepare("UPDATE cards SET flavor_name = ? WHERE id = ?").run("Godzilla, Doom Inevitable", "titanoth-godzilla");
}

const closers: Array<() => void> = [];
afterEach(() => { for (const close of closers.splice(0)) close(); });

function database() {
  const db = new DatabaseSync(":memory:");
  initializeDatabase(db);
  seed(db);
  closers.push(() => db.close());
  return db;
}

describe("scan text helpers", () => {
  it("does not take a misread name for a card with a shorter name", () => {
    const index = buildNameIndex("test", ["Fog", "Fog Bank", "Harbor Lantern"].map((name) => ({ name, flavor_name: null })));
    expect(bestName(index, ["Fog Bamk"])).toMatchObject({ name: "Fog Bank" });
    expect(bestName(index, ["Fog"])).toMatchObject({ name: "Fog", score: 1 });
    // mana symbols read as text beside the name
    expect(bestName(index, ["Harbor Lantern 2"])!.score).toBeGreaterThan(0.9);
  });

  it("normalizes names and scores near misses", () => {
    expect(normalize("Atraxa, Praetors' Voice")).toBe("atraxa praetors voice");
    expect(similarity("lightning bo1t", "lightning bolt")).toBeGreaterThan(0.9);
    expect(similarity("shock", "lightning bolt")).toBeLessThan(0.5);
  });

  it("reads collector numbers and set codes from the info line", () => {
    expect(readInfoLine("0164 C\nTRK • EN Nathaniel Himawan")).toEqual({ numbers: ["164"], sets: ["trk"], languages: { trk: "en" } });
    expect(readInfoLine("146/249 C M10 EN")).toMatchObject({ numbers: ["146"], sets: ["m10"] });
  });

  it("reads the copyright year apart from the collector number", () => {
    expect(readInfoLine("™ & © 1993-2009 Wizards of the Coast LLC 146/249")).toMatchObject({ numbers: ["146"], year: 2009 });
    expect(readInfoLine("0187/361 C\nCLB • EN\n™ & © 2022 Wizards")).toMatchObject({ numbers: ["187"], year: 2022 });
    expect(readInfoLine("2021 R\nSLD EN").numbers).toEqual(["2021"]);
  });

  it("reads digits taken for letters and set codes in lower case or joined to the language", () => {
    expect(readInfoLine("O187/361 C").numbers).toContain("187");
    expect(readInfoLine("clb • EN").sets).toEqual(["clb"]);
    expect(readInfoLine("CLBEN").sets).toContain("clb");
  });
});

describe("matchScan", () => {
  it("finds the exact printing from the set code and collector number", () => {
    const db = database();
    const result = matchScan(db, new NameMatcher(db), ["Plasma Cascade"], "0164 C\nTRK EN");
    expect(result).toMatchObject({ by: "printing", card: { id: "pc-trk" } });
  });

  it("matches a misread name to the newest regular printing", () => {
    const db = database();
    const result = matchScan(db, new NameMatcher(db), ["~ Lightnlng Bo1t ®"], "");
    expect(result.by).toBe("name");
    expect(result.card?.id).toBe("bolt-m10");
  });

  it("picks the printing in the set read from the info line when the number is unreadable", () => {
    const db = database();
    const result = matchScan(db, new NameMatcher(db), ["Lightning Bolt"], "LEA EN");
    expect(result).toMatchObject({ by: "printing", exact: false, card: { id: "bolt-lea" } });
  });

  it("ignores a set and number that disagree with a clearly read name", () => {
    const db = database();
    const result = matchScan(db, new NameMatcher(db), ["Tenacious Drone"], "0164 C TRK EN");
    expect(result.card?.id).toBe("drone");
  });

  it("uses the collector number when there is no set code", () => {
    const db = database();
    const result = matchScan(db, new NameMatcher(db), ["Lightning Bolt"], "™ & © 1993-2009 Wizards of the Coast LLC 146/249");
    expect(result).toMatchObject({ by: "printing", sure: false, card: { id: "bolt-m10" } });
  });

  it("uses the collector number when the set code is misread", () => {
    const db = database();
    const result = matchScan(db, new NameMatcher(db), ["Lightning Bolt"], "146/249 C\nMIO EN");
    expect(result).toMatchObject({ by: "printing", card: { id: "bolt-m10" } });
    expect(result.sure).toBeUndefined();
  });

  it("lists the printings that fit the copyright year or the flavor name as likely", () => {
    const db = database();
    const matcher = new NameMatcher(db);
    expect(matchScan(db, matcher, ["Lightning Bolt"], "© 1993 Wizards of the Coast")).toMatchObject({ by: "name", likely: ["bolt-lea"], printings: 3 });
    expect(matchScan(db, matcher, ["Godzilla, Doom Inevitable"], "").likely).toEqual(["titanoth-godzilla"]);
    expect(matchScan(db, matcher, ["Lightning Bolt"], "").likely).toBeUndefined();
  });

  it("trusts the set and number over a poorly read name that is close to another card", () => {
    const db = database();
    db.prepare("UPDATE cards SET name = 'Lightning Belt' WHERE id = 'drone'").run();
    const result = matchScan(db, new NameMatcher(db), ["Lightnmg Belf"], "146/249 M10 EN");
    expect(result).toMatchObject({ by: "printing", sure: false, card: { id: "bolt-m10" } });
  });

  it("asks for a second read of a printing found without a name", () => {
    const db = database();
    const result = matchScan(db, new NameMatcher(db), [], "0164 C\nTRK EN");
    expect(result).toMatchObject({ by: "printing", sure: false, card: { id: "pc-trk" } });
    expect(result.score).toBeLessThan(0.85);
  });

  it("matches a name printed in another language and says which", () => {
    const db = database();
    const insert = cardInsertStatement(db);
    insert.run("bolt-de", "o-bolt", "Lightning Bolt", "{R}", 1, "Instant", "", "R", "R", legal, "m10", "M10", "146", "common", null, "2009-07-17", "Artist");
    db.prepare("UPDATE cards SET lang = 'de', printed_name = 'Blitzschlag der Größe' WHERE id = 'bolt-de'").run();
    const matcher = new NameMatcher(db);
    expect(matchScan(db, matcher, ["Blitzschlag der Grosse"], "146/249 C")).toMatchObject({ by: "printing", language: "de", card: { id: "bolt-de" } });
    expect(matchScan(db, matcher, ["Blitzschlag der Größe"], "")).toMatchObject({ by: "name", language: "de", printings: 3 });
    // the English name still finds the English printing
    const english = matchScan(db, matcher, ["Lightning Bolt"], "146/249 M10 EN");
    expect(english).toMatchObject({ card: { id: "bolt-m10" } });
    expect(english.language).toBeUndefined();
  });

  it("takes the language beside the set code, also for a card listed in English only", () => {
    const db = database();
    expect(matchScan(db, new NameMatcher(db), [], "0164 C\nTRK • JP Nathaniel")).toMatchObject({ card: { id: "pc-trk" }, language: "ja" });
    expect(matchScan(db, new NameMatcher(db), ["Plasma Cascade"], "0164 C\nXQZ IT").language).toBeUndefined();
  });

  it("matches the front face of a double-faced card", () => {
    const db = database();
    const result = matchScan(db, new NameMatcher(db), ["Fable of the Mirror-Breaker"], "");
    expect(result.card?.name).toBe("Fable of the Mirror-Breaker // Reflection of Kiki-Jiki");
  });

  it("matches a flavor name title to the printing that carries it", () => {
    const db = database();
    const result = matchScan(db, new NameMatcher(db), ["Godzilla, Doom Inevitable"], "");
    expect(result.card?.id).toBe("titanoth-godzilla");
    expect(matchScan(db, new NameMatcher(db), ["Titanoth Rex"], "").card?.id).toBe("titanoth-new");
  });

  it("returns no card for noise", () => {
    const db = database();
    expect(matchScan(db, new NameMatcher(db), ["xq zz", ""], "").card).toBeNull();
  });
});

describe("scan routes", () => {
  it("matches text and lists printings for signed-in users", async () => {
    const db = new DatabaseSync(":memory:");
    const app = await buildApp(db, undefined, undefined, undefined, { passwordIterations: 1000, addressAttemptLimit: 1000, allowUnprotectedBootstrap: true, signup: true });
    seed(db);
    closers.push(() => { void app.close(); });
    const guard = { "x-mana-vault": "1" };
    const signup = await app.inject({ method: "POST", url: "/api/signup", headers: guard, payload: { name: "devon", password: "correct horse" } });
    const cookie = String(signup.headers["set-cookie"]).split(";")[0]!;

    const anonymous = await app.inject({ method: "POST", url: "/api/scan/match", headers: guard, payload: { lines: ["Plasma Cascade"] } });
    expect(anonymous.statusCode).toBe(401);

    const match = await app.inject({ method: "POST", url: "/api/scan/match", headers: { ...guard, cookie }, payload: { lines: ["Plasma Cascade"], info: "" } });
    expect(match.json()).toMatchObject({ by: "name", card: { id: "pc-trk", finishes: "nonfoil,foil" } });

    const bad = await app.inject({ method: "POST", url: "/api/scan/match", headers: { ...guard, cookie }, payload: { lines: "nope" } });
    expect(bad.statusCode).toBe(400);

    const printings = await app.inject({ method: "GET", url: "/api/cards/bolt-lea/printings", headers: { cookie } });
    expect(printings.json().map((card: { id: string }) => card.id)).toEqual(["bolt-m10", "bolt-promo", "bolt-lea"]);
    const missing = await app.inject({ method: "GET", url: "/api/cards/none/printings", headers: { cookie } });
    expect(missing.statusCode).toBe(404);
  });
});
