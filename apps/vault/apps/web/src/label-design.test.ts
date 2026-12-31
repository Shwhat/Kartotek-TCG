// Labels made by hand: what is read back from the server or a backup is always safe to draw.
import { describe, expect, it } from "vitest";
import { designLines, MAX_ITEMS, pictureItem, readDesign, shapeItem, textItem } from "./label-design";

describe("label designs", () => {
  it("reads back every part as it was saved", () => {
    const design = { width: 67, height: 100, background: "#ffffff", items: [
      shapeItem({ name: "Band", fill: "#4a2e19" }), textItem({ text: "530 Burn", bold: true, turn: 90 }),
      pictureItem({ picture: { kind: "set", id: "lea", name: "Alpha" }, tint: "#1c1712", on: false }),
    ] };
    expect(readDesign(JSON.parse(JSON.stringify(design)))).toEqual(design);
  });

  it("puts values that make no sense back within their limits", () => {
    const read = readDesign({ width: 9000, height: "tall", background: "url(x)", items: [
      { type: "text", id: "a", text: 5, size: -3, font: "nope", x: 1e9 }, { type: "script", id: "b" }, null, ...Array.from({ length: 200 }, (_, id) => ({ type: "shape", id: `s${id}` })),
    ] });
    expect(read.width).toBeLessThanOrEqual(500);
    expect(Number.isFinite(read.height)).toBe(true);
    expect(read.background).toMatch(/^#[0-9a-f]{6}$/);
    expect(read.items.length).toBeLessThanOrEqual(MAX_ITEMS);
    expect(read.items.every((item) => ["text", "picture", "shape"].includes(item.type) && [item.x, item.y, item.width, item.height].every(Number.isFinite))).toBe(true);
  });

  it("sends the texts that are on to a 3D print, without saying the same twice", () => {
    expect(designLines({ width: 67, height: 100, background: "#ffffff", items: [textItem({ text: "530 Burn" }), textItem({ text: "530" }), textItem({ text: "Box A" }), textItem({ text: "Hidden", on: false })] })).toEqual(["530 Burn", "Box A"]);
  });
});
