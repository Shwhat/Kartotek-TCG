import type { BoosterConfig, Priced, Layout } from "./boosters.js";

const pickWeighted = <T>(items: Array<[T, number]>, random: () => number): T | undefined => {
  const total = items.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = random() * total;
  for (const [item, weight] of items) {
    roll -= weight;
    if (roll < 0) return item;
  }
  return items[items.length - 1]?.[0];
};

export function drawPacks(config:BoosterConfig,prices:Map<string,Priced>,count:number,random:()=>number) {
  const layouts = (config.boosters ?? []).map((layout): [Layout, number] => [layout, layout.weight ?? 0]);
  const packs = [];
  for (let index = 0; index < count; index += 1) {
    const layout = pickWeighted(layouts, random);
    const cards: Array<{ cardId: string; foil: boolean; price: number | null }> = [];
    for (const [sheetName, take] of Object.entries(layout?.contents ?? {})) {
      const sheet = config.sheets?.[sheetName];
      if (!sheet) continue;
      const pool = Object.entries(sheet.cards ?? {}).filter(([uuid]) => prices.has(uuid));
      const drawn = new Set<string>();
      for (let pick = 0; pick < take && pool.length; pick += 1) {
        const choices = sheet.allowDuplicates ? pool : pool.filter(([uuid]) => !drawn.has(uuid));
        const uuid = pickWeighted(choices.length ? choices : pool, random);
        if (!uuid) break;
        drawn.add(uuid);
        const card = prices.get(uuid)!;
        const price = sheet.foil ? (card.f ?? card.e) : card.n;
        cards.push({ cardId: card.cardId, foil: !!sheet.foil, price: price ?? null });
      }
    }
    packs.push({ cards, total: Math.round(cards.reduce((sum, card) => sum + (card.price ?? 0), 0) * 100) / 100 });
  }
  return packs;
}

