import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { initializeDatabase, knownLanguages } from "./database.js";
import { importBulkFile } from "./import-bulk.js";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

async function writeBulkData(value: unknown): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "mana-vault-test-"));
  temporaryDirectories.push(directory);
  const path = join(directory, "cards.json");
  await writeFile(path, JSON.stringify(value), "utf8");
  return path;
}

async function writeBulkText(content: string): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "mana-vault-test-"));
  temporaryDirectories.push(directory);
  const path = join(directory, "cards.jsonl");
  await writeFile(path, content, "utf8");
  return path;
}

describe("Scryfall bulk importer", () => {
  it("streams printing records into the local card table", async () => {
    const dataPath = await writeBulkData([
      {
        id: "printing-1",
        oracle_id: "oracle-1",
        name: "Lightning Bolt",
        mana_cost: "{R}",
        cmc: 1,
        type_line: "Instant",
        oracle_text: "Lightning Bolt deals 3 damage to any target.",
        colors: ["R"],
        color_identity: ["R"],
        legalities: { modern: "legal" },
        set: "lea",
        set_name: "Limited Edition Alpha",
        collector_number: "161",
        rarity: "common",
        released_at: "1993-08-05",
        card_faces: [{ image_uris: { normal: "https://example.test/bolt.jpg" } }],
      },
      {
        id: "token-1",
        name: "Goblin",
        type_line: "Token Creature \u2014 Goblin",
        set: "tlea",
        set_name: "Limited Edition Alpha Tokens",
        collector_number: "1",
        rarity: "common",
      },
    ]);
    const database = new DatabaseSync(":memory:");
    initializeDatabase(database);
    try {
      expect(await importBulkFile(dataPath, database)).toBe(1);
      const card = database.prepare(
        "SELECT name, image_url, colors, mana_value, color_identity, legalities FROM cards WHERE id = ?",
      ).get("printing-1");
      expect(card).toEqual({
        name: "Lightning Bolt",
        image_url: "https://example.test/bolt.jpg",
        colors: "R",
        mana_value: 1,
        color_identity: "R",
        legalities: '{"modern":"legal"}',
      });
      expect(database.prepare("SELECT value FROM catalog_metadata WHERE key = 'updated_at'").get()?.value).toBeTruthy();
    } finally {
      database.close();
    }
  });

  it("skips a malformed record and imports the rest", async () => {
    const dataPath = await writeBulkData([
      {
        id: "printing-1",
        oracle_id: "oracle-1",
        name: "Lightning Bolt",
        type_line: "Instant",
        set: "lea",
        set_name: "Limited Edition Alpha",
        collector_number: "161",
        rarity: "common",
      },
      { id: "broken-record" },
    ]);
    const database = new DatabaseSync(":memory:");
    initializeDatabase(database);
    try {
      expect(await importBulkFile(dataPath, database)).toBe(1);
      expect(database.prepare("SELECT value FROM catalog_metadata WHERE key = 'last_skipped_names'").get()?.value).toBe('["broken-record"]');
    } finally {
      database.close();
    }
  });

  it("streams JSONL cards and ignores blank lines", async () => {
    const dataPath = await writeBulkText([
      JSON.stringify({
        id: "printing-1",
        oracle_id: "oracle-1",
        name: "Lightning Bolt",
        type_line: "Instant",
        set: "lea",
        set_name: "Limited Edition Alpha",
        collector_number: "161",
        rarity: "common",
      }),
      "",
      JSON.stringify({
        id: "printing-2",
        oracle_id: "oracle-2",
        name: "Ancestral Recall",
        type_line: "Instant",
        set: "lea",
        set_name: "Limited Edition Alpha",
        collector_number: "49",
        rarity: "rare",
      }),
    ].join("\n"));
    const database = new DatabaseSync(":memory:");
    initializeDatabase(database);
    try {
      expect(await importBulkFile(dataPath, database)).toBe(2);
      expect(database.prepare("SELECT COUNT(*) AS count FROM cards").get()?.count).toBe(2);
    } finally {
      database.close();
    }
  });

  it("imports cards without a top-level type line using face data or an empty type line", async () => {
    const dataPath = await writeBulkText([
      JSON.stringify({
        id: "printing-face",
        oracle_id: "oracle-face",
        name: "Front // Back",
        type_line: null,
        card_faces: [{ type_line: "Creature \u2014 Human" }, { type_line: "Creature \u2014 Werewolf" }],
        set: "tst",
        set_name: "Test Set",
        collector_number: "1",
        rarity: "rare",
      }),
      JSON.stringify({
        id: "printing-no-type",
        oracle_id: "oracle-no-type",
        name: "Unknown Type Card",
        set: "tst",
        set_name: "Test Set",
        collector_number: "2",
        rarity: "common",
      }),
    ].join("\n"));
    const database = new DatabaseSync(":memory:");
    initializeDatabase(database);
    try {
      expect(await importBulkFile(dataPath, database)).toBe(2);
      expect(database.prepare("SELECT type_line FROM cards WHERE id = 'printing-face'").get()?.type_line)
        .toBe("Creature \u2014 Human // Creature \u2014 Werewolf");
      expect(database.prepare("SELECT type_line FROM cards WHERE id = 'printing-no-type'").get()?.type_line).toBe("");
    } finally {
      database.close();
    }
  });

  it("skips a record with a malformed type line, and fails when nothing valid is left", async () => {
    const dataPath = await writeBulkText(JSON.stringify({
      id: "printing-invalid",
      oracle_id: "oracle-invalid",
      name: "Invalid Type Card",
      type_line: 42,
      set: "tst",
      set_name: "Test Set",
      collector_number: "3",
      rarity: "common",
    }));
    const database = new DatabaseSync(":memory:");
    initializeDatabase(database);
    try {
      await expect(importBulkFile(dataPath, database)).rejects.toThrow("did not contain any valid card printings");
      expect(database.prepare("SELECT COUNT(*) AS count FROM cards").get()?.count).toBe(0);
    } finally {
      database.close();
    }
  });

  it("skips malformed JSONL lines and records them, keeping the good cards", async () => {
    const dataPath = await writeBulkText([
      JSON.stringify({
        id: "printing-1",
        oracle_id: "oracle-1",
        name: "Lightning Bolt",
        type_line: "Instant",
        set: "lea",
        set_name: "Limited Edition Alpha",
        collector_number: "161",
        rarity: "common",
      }),
      "{invalid json",
    ].join("\n"));
    const database = new DatabaseSync(":memory:");
    initializeDatabase(database);
    try {
      expect(await importBulkFile(dataPath, database)).toBe(1);
      expect(database.prepare("SELECT COUNT(*) AS count FROM cards").get()?.count).toBe(1);
      expect(database.prepare("SELECT value FROM catalog_metadata WHERE key = 'last_skipped_count'").get()?.value).toBe("1");
      expect(JSON.parse(String(database.prepare("SELECT value FROM catalog_metadata WHERE key = 'last_skipped_names'").get()?.value))).toEqual(["line 2"]);
    } finally {
      database.close();
    }
  });

  it("refreshes printings without discarding collection quantities or decks", async () => {
    const dataPath = await writeBulkData([{
      id: "printing-1",
      oracle_id: "oracle-1",
      name: "Lightning Bolt",
      type_line: "Instant",
      set: "lea",
      set_name: "Limited Edition Alpha",
      collector_number: "161",
      rarity: "common",
    }]);
    const database = new DatabaseSync(":memory:");
    initializeDatabase(database);
    try {
      await importBulkFile(dataPath, database);
      database.prepare("INSERT INTO collections (id, name) VALUES ('col-1', 'Binder')").run();
      database.prepare("INSERT INTO collection_cards (collection_id, card_id, quantity) VALUES ('col-1', 'printing-1', 4)").run();
      database.prepare("INSERT INTO decks (id, name, format, mode) VALUES ('deck-1', 'Saved', 'casual', 'normal')").run();
      database.prepare(
        "INSERT INTO deck_cards (deck_id, oracle_id, quantity, zone) VALUES ('deck-1', 'oracle-1', 2, 'main')",
      ).run();
      await importBulkFile(dataPath, database);
      expect(database.prepare("SELECT quantity FROM collection_cards WHERE card_id = 'printing-1'").get()?.quantity).toBe(4);
      expect(database.prepare("SELECT COUNT(*) AS count FROM decks").get()?.count).toBe(1);
      expect(database.prepare("SELECT quantity FROM deck_cards WHERE deck_id = 'deck-1'").get()?.quantity).toBe(2);
    } finally {
      database.close();
    }
  });

  it("dates new printings, but not a first download of the cards or of a language", async () => {
    const database = new DatabaseSync(":memory:");
    initializeDatabase(database);
    const printing = (id: string, lang = "en") => ({ id, oracle_id: `o-${id}`, name: id, type_line: "Instant", set: "tst", set_name: "Test", collector_number: "1", rarity: "common", lang });
    const added = () => Object.fromEntries(database.prepare("SELECT id, added_on FROM cards ORDER BY id").all().map((row) => [String(row.id), row.added_on]));
    const main = async (...cards: unknown[]) => importBulkFile(await writeBulkData(cards), database);
    const other = async (keep: string[], ...cards: unknown[]) => importBulkFile(await writeBulkData(cards), database, undefined, { keep: (lang) => keep.includes(lang), metadata: false });
    const today = new Date().toISOString().slice(0, 10);

    await main(printing("a"), printing("j1", "ja"));
    await other(["ja"], printing("j1", "ja"), printing("j2", "ja"));
    expect(added()).toEqual({ a: null, j1: null, j2: null });

    await main(printing("a"), printing("b"));
    await other(["ja", "ko"], printing("j2", "ja"), printing("j3", "ja"), printing("k1", "ko"));
    expect(added()).toEqual({ a: null, b: today, j1: null, j2: null, j3: today, k1: null });

    // a later update keeps the day a printing first arrived
    database.exec("UPDATE cards SET added_on = '2026-01-01' WHERE id = 'b'");
    await main(printing("a"), printing("b"));
    expect(added().b).toBe("2026-01-01");
    database.close();
  });

  it("knows the languages of a card database from before days were kept", () => {
    const database = new DatabaseSync(":memory:");
    initializeDatabase(database);
    database.exec(`INSERT INTO catalog_metadata (key, value) VALUES ('updated_at', '2026-01-01');
      INSERT INTO cards (id, oracle_id, name, type_line, set_code, set_name, collector_number, rarity, lang) VALUES ('q', 'q', 'q', '', 'q', 'q', '1', 'common', 'qya');
      ALTER TABLE cards DROP COLUMN added_on`);
    initializeDatabase(database);
    expect([...knownLanguages(database)]).toEqual(["en", "other"]);
    database.close();
  });
});
