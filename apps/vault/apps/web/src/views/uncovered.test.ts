import { describe, expect, it } from "vitest";
import { type Rect, uncovered } from "./uncovered";

const area = (rects: Rect[]) => rects.reduce((sum, { width, height }) => sum + width * height, 0);

describe("uncovered", () => {
  const rect = { left: 0, top: 0, width: 100, height: 100 };

  it("keeps a rectangle nothing lies over", () => {
    expect(uncovered(rect, [{ left: 100, top: 0, width: 50, height: 50 }])).toEqual([rect]);
  });

  it("cuts out overlapping covers once", () => {
    const covers = [{ left: 40, top: 40, width: 20, height: 20 }, { left: 50, top: 50, width: 20, height: 20 }];
    const parts = uncovered(rect, covers);
    expect(area(parts)).toBe(10000 - 700);
    for (const cover of covers) expect(area(uncovered(cover, parts))).toBe(400);
  });

  it("leaves nothing under a cover that hides it all", () => {
    expect(uncovered(rect, [{ left: -5, top: -5, width: 200, height: 200 }])).toEqual([]);
  });
});
