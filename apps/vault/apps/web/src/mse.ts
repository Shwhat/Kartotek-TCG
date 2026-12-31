import type { FaceDesign } from "./card-render";

export type StyleEntry = {
  package: string; name: string; group: string; deprecated: boolean; version?: string;
  width?: string; height?: string; dependencies: string[];
};

export function readCatalog(text: string) {
  const index = JSON.parse(text);
  if (index?.format !== "kartotek-mse-index" || !Array.isArray(index.sources)) throw new Error("Choose mse-index.json.");
  const styles: StyleEntry[] = [];
  const fonts: string[] = [];
  for (const source of index.sources) {
    if (!Array.isArray(source?.styles) || !Array.isArray(source.fonts)) throw new Error("Incomplete catalog.");
    for (const row of source.styles) {
      if (typeof row?.name !== "string" || typeof row.package !== "string" || typeof row.group !== "string" ||
          !Array.isArray(row.dependencies) || !row.dependencies.every((v: unknown) => typeof v === "string")) {
        throw new Error("Invalid template entry.");
      }
      styles.push({ name: row.name, package: row.package, group: row.group, deprecated: !!row.deprecated,
        width: String(row.width ?? ""), height: String(row.height ?? ""), version: String(row.version ?? ""), dependencies: row.dependencies });
    }
    for (const font of source.fonts) if (typeof font?.path === "string") fonts.push(font.path);
  }
  if (!styles.length) throw new Error("No Magic styles in this catalog.");
  return { styles, fonts };
}

/** A suggested native starting point only. Never interpret MSE script expressions. */
export function suggestLayout(entry: StyleEntry): Partial<FaceDesign> {
  const name = (entry.package + " " + entry.name).toLowerCase();
  const kind = /planeswalker|walker/.test(name) ? "planeswalker" : /saga/.test(name) ? "saga" :
    /token/.test(name) ? "token" : /split/.test(name) ? "split" : undefined;
  const style = /borderless/.test(name) ? "borderless" : /full[ -]?art/.test(name) ? "fullart" :
    /showcase/.test(name) ? "showcase" : /godzilla|nickname/.test(name) ? "nickname" : "classic";
  return kind ? { style, kind } : { style };
}

type Row = Record<string, unknown>;
function field(row: Row, key: string) {
  const value = row[key];
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function readFace(row: Row, suffix: string) {
  const get = (key: string) => field(row, key + suffix);
  const name = get("card_name"), typeLine = get("type").replace(/ -- /g, " — ");
  if (!name || !typeLine) throw new Error("Missing name or type on " + (name || field(row, "card_name") || "a card") + ".");
  const [power = "", toughness = ""] = get("pt").split("/");
  const kind: FaceDesign["kind"] = /planeswalker/i.test(typeLine) ? "planeswalker" : /saga/i.test(typeLine) ? "saga" :
    /token/i.test(typeLine) ? "token" : /creature/i.test(typeLine) ? "creature" : "normal";
  return { name, typeLine, manaCost: get("cost"), rulesText: get("rules_text") || get("special_text"),
    flavorText: get("flavor_text"), power, toughness, loyalty: get("loyalty"), nickname: get("alias"), kind };
}

/** Egg's All-in-One Exporter uses position for filenames and number for collector numbers. */
export function readEgg(text: string, files: File[]) {
  const data = JSON.parse(text.replace(/^\uFEFF/, ""));
  if (!Array.isArray(data?.cards) || !data.cards.length || data.cards.length > 2000) {
    throw new Error("Choose an Egg export with 1 to 2,000 cards.");
  }
  const images = new Map<string, File>();
  for (const file of files) {
    const key = file.name.toLowerCase().replace(/\.jpe?g$/, ".png");
    if (!/^(?:icon|\d+(?:_front|_back)?)\.png$/.test(key)) continue;
    if (images.has(key)) throw new Error("Duplicate picture for " + file.name);
    images.set(key, file);
  }
  const seen = new Set<string>(), positions = new Set<string>();
  const cards = (data.cards as Row[]).map((row, i) => {
    if (!row || typeof row !== "object") throw new Error("Invalid card entry.");
    const position = field(row, "position");
    const number = field(row, "number") || String(i + 1);
    if (!/^\d+$/.test(position) || positions.has(position)) throw new Error("Missing or repeated image position for card " + (i + 1));
    if (!/^[a-z0-9-]{1,10}$/i.test(number) || seen.has(number.toLowerCase())) throw new Error("Invalid or repeated collector number " + number);
    seen.add(number.toLowerCase());
    positions.add(position);
    const front = readFace(row, "");
    const second = field(row, "card_name2") ? readFace(row, "2") : null;
    const double = /double|transform|modal|dfc/i.test(field(row, "shape")) || images.has(position + "_front.png");
    const picture = images.get(position + (double ? "_front.png" : ".png"));
    const backPicture = double ? images.get(position + "_back.png") : undefined;
    if (!picture || (double && (!backPicture || !second))) throw new Error("Missing picture or face for " + front.name + " at position " + position + ".");
    const rarity = field(row, "rarity").toLowerCase().replace("mythic rare", "mythic");
    const split = !double && second;
    return { collectorNumber: number, artist: field(row, "artist"), picture, backPicture,
      rarity: ["common", "uncommon", "rare", "mythic"].includes(rarity) ? rarity : "special",
      front: split ? { ...front, kind: "split" as const, split: second } : front, back: double ? second : null,
      identity: [...new Set(field(row, "color_identity").toUpperCase().match(/[WUBRG]/g) ?? [])] };
  });
  return { name: String(data.name ?? "").slice(0, 100), code: field(data.cards[0], "set").toLowerCase(), cards, icon: images.get("icon.png") };
}
