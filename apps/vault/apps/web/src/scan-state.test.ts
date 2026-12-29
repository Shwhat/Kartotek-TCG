import { describe, expect, it } from "vitest";
import { changeRow, type ScanCard, type ScanItem, type ScanRow } from "./scan-state";

const card = (id: string) => ({ id, name: id }) as ScanCard;
const row = (id: string, more: Partial<ScanRow> = {}): ScanRow => ({ card: card(id), foil: false, ...more });
const item = (id: string, quantity = 1, more: Partial<ScanItem> = {}): ScanItem => ({ ...row(id), key: id, quantity, at: 0, ...more });
const shown = (items: ScanItem[]) => items.map(({ card, quantity, foil, open, check }) => `${quantity} ${card.id}${foil ? " foil" : ""}${open ? " open" : ""}${check ? " check" : ""}`);

describe("changeRow", () => {
  it("puts another card in place of one copy", () => {
    expect(shown(changeRow([item("a", 2), item("b")], row("a"), row("b")))).toEqual(["2 b", "1 a"]);
    expect(shown(changeRow([item("a")], row("a"), row("a", { foil: true })))).toEqual(["1 a foil"]);
    expect(shown(changeRow([item("a"), item("b")], row("a"), null))).toEqual(["1 b"]);
  });

  it("leaves the settled copies of a card alone while another copy is settled", () => {
    const items = [item("a", 1, { key: "new", open: true }), item("b"), item("a", 3)];
    expect(shown(changeRow(items, row("a", { open: true }), null))).toEqual(["1 b", "3 a"]);
    expect(shown(changeRow(items, row("a", { open: true }), row("a")))).toEqual(["4 a", "1 b"]);
    expect(shown(changeRow(items, row("a", { open: true }), row("a", { check: true })))).toEqual(["1 a check", "1 b", "3 a"]);
  });

  it("does nothing when the row was removed meanwhile", () => {
    expect(shown(changeRow([item("b")], row("a", { open: true }), row("a")))).toEqual(["1 b"]);
  });
});
