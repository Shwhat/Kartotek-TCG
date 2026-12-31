import { decide, describe as describePixels, search, stride } from "./visual-index";
import { describe, expect, it } from "vitest";
import type { ScanMatch } from "./scan-state";
import { holdCard, INFO_WAIT_MS, likeness, newTracker, releaseCard, SwapWatch, track } from "./scan-tracker";

const card = (id: string, oracle = "o-bolt") => ({ id, oracle_id: oracle, name: oracle, set_code: id }) as unknown as ScanMatch["card"];
const byName = (more: Partial<ScanMatch> = {}): ScanMatch => ({ card: card("newest"), score: 1, by: "name", read: "", printings: 4, ...more });
const byPrinting = (id = "m10", more: Partial<ScanMatch> = {}): ScanMatch => ({ card: card(id), score: 1, by: "printing", read: "", ...more });

describe("track", () => {
  it("accepts a set code and collector number at once", () => {
    expect(track(newTracker(), byPrinting(), 0)).toMatchObject({ kind: "accept", match: { card: { id: "m10" } } });
  });

  it("waits for the set and number before accepting a name, and takes them when they come", () => {
    const state = newTracker();
    expect(track(state, byName(), 0)).toMatchObject({ kind: "reading", waiting: false });
    expect(track(state, byName(), 450)).toMatchObject({ kind: "reading", waiting: true });
    expect(track(state, byPrinting(), 900)).toMatchObject({ kind: "accept", match: { by: "printing", card: { id: "m10" } } });
  });

  it("accepts the name when the wait is over, or at once after two reads when there is one printing", () => {
    const state = newTracker();
    track(state, byName(), 0);
    track(state, byName(), 450);
    expect(track(state, byName(), INFO_WAIT_MS)).toMatchObject({ kind: "accept", match: { by: "name" } });
    const single = newTracker();
    track(single, byName({ printings: 1 }), 0);
    expect(track(single, byName({ printings: 1 }), 100)).toMatchObject({ kind: "accept" });
  });

  it("confirms an unsure printing with a second read, and otherwise only puts it first", () => {
    const state = newTracker();
    expect(track(state, byPrinting("m10", { sure: false }), 0).kind).toBe("reading");
    expect(track(state, byPrinting("m10", { sure: false }), 450).kind).toBe("accept");
    const other = newTracker();
    track(other, byPrinting("m10", { sure: false }), 0);
    track(other, byName({ likely: ["m11"] }), 450);
    track(other, byName({ likely: ["m11"] }), 900);
    expect(track(other, byName({ likely: ["m11"] }), 2000)).toMatchObject({ kind: "accept", match: { by: "name", likely: ["m10", "m11"] } });
  });

  it("keeps what was read through one failed read but not through two", () => {
    const state = newTracker();
    track(state, byName(), 0);
    expect(track(state, null, 450).kind).toBe("missed");
    track(state, byName(), 900);
    expect(track(state, byName(), 1600).kind).toBe("accept");
    expect(track(state, byName(), 2000).kind).toBe("held");
    track(state, null, 2450);
    expect(track(state, null, 2900).kind).toBe("searching");
    expect(track(state, byPrinting(), 3300).kind).toBe("accept");
  });

  it("looks in other areas for the set and number, and returns to where the name was found", () => {
    const state = newTracker();
    track(state, byName(), 0);
    expect(state.mode).toBe(1);
    track(state, null, 450);
    expect(state.mode).toBe(0);
    track(state, byName(), 900);
    expect(state.mode).toBe(2);
    expect(track(state, byPrinting(), 1350).kind).toBe("accept");
    expect(state.mode).toBe(2);
  });

  it("gives a printing its second read when slow reads find it after the wait", () => {
    const state = newTracker();
    track(state, byName(), 0);
    track(state, null, 1500);
    expect(track(state, byPrinting("m10", { sure: false }), 3000).kind).toBe("reading");
    expect(track(state, byPrinting("m10", { sure: false }), 4500)).toMatchObject({ kind: "accept", match: { by: "printing", card: { id: "m10" } } });
    // when it is not read again, the name counts and the printing goes first
    const other = newTracker();
    track(other, byName(), 0);
    track(other, byPrinting("m10", { sure: false }), 1500);
    track(other, byName(), 3000);
    expect(track(other, byName(), 4500)).toMatchObject({ kind: "accept", match: { by: "name", likely: ["m10"] } });
  });

  it("tries every area for the set and number before the name counts, however slow the reads are", () => {
    for (const start of [0, 1, 2]) {
      const state = { ...newTracker(), mode: start };
      const areas = [state.mode];
      expect(track(state, byName(), 0).kind).toBe("reading");
      areas.push(state.mode);
      expect(track(state, byName(), 2000).kind).toBe("reading");
      areas.push(state.mode);
      expect(new Set(areas).size).toBe(3);
      expect(track(state, byName(), 4000).kind).toBe("accept");
    }
  });

  it("starts over for another card", () => {
    const state = newTracker();
    track(state, byName(), 0);
    expect(track(state, byName({ card: card("x", "o-other") }), 1600)).toMatchObject({ kind: "reading", waiting: false });
  });

  it("does not count a card again that was decided by its picture", () => {
    const state = newTracker();
    track(state, byName(), 0);
    holdCard(state, "o-bolt");
    expect(track(state, byPrinting(), 450).kind).toBe("held");
    expect(track(state, byPrinting("x", { card: card("x", "o-other") }), 900).kind).toBe("accept");
  });

  it("counts the same card again once it was swapped", () => {
    const state = newTracker();
    track(state, byPrinting(), 0);
    expect(track(state, byPrinting(), 450).kind).toBe("held");
    releaseCard(state);
    expect(track(state, byPrinting(), 900).kind).toBe("accept");
  });
});

describe("SwapWatch", () => {
  const view = Array.from({ length: 352 }, (_, index) => (index * 37) % 200);
  const hand = Array.from({ length: 352 }, (_, index) => (index % 16) * 12);

  it("ignores changes in light and one odd frame", () => {
    const watch = new SwapWatch();
    expect(watch.sample(view)).toBe(false);
    expect(likeness(view, view.map((value) => value * 0.5 + 30))).toBeCloseTo(1);
    for (const next of [view.map((value) => value * 0.5 + 30), hand, view, hand]) expect(watch.sample(next)).toBe(false);
  });

  it("notices a hand in the way", () => {
    const watch = new SwapWatch();
    watch.sample(view);
    watch.sample(hand);
    expect(watch.sample(hand)).toBe(true);
    // the next sample becomes the new card's picture
    expect(watch.sample(hand)).toBe(false);
  });
});

describe("visual search", () => {
  const hit = { id: "a", oracle: "shared", score: .96, certain: true };
  it("falls back on a miss and defers conflicts and edition ties", () => {
    expect(decide(null, null)).toBe("legacy");
    expect(decide(hit, null)).toBe("picture");
    expect(decide(hit, { oracle: "other", score: 1, exact: true })).toBe("retry");
    expect(decide(hit, { oracle: "shared", score: 1, exact: true })).toBe("legacy");
    expect(decide(hit, { oracle: "shared", id: "reprint", score: 1, exact: true })).toBe("review");
    expect(decide({ ...hit, certain: false }, null)).toBe("review");
  });
  it("rejects blank frames and separates identical art from a different identity", () => {
    const pixels = new Uint8ClampedArray(8192);
    expect(describePixels(pixels)).toBeNull();
    for (let i = 0; i < pixels.length; i++) pixels[i] = (i * 13 + (i >> 7) * 7) % 251;
    const q = describePixels(pixels)!;
    const bytes = new Uint8Array(stride * 2), weights = new Float32Array(4);
    for (let i = 0; i < 2; i++) {
      bytes[i * stride] = i + 1;
      for (let part = 0; part < 2; part++) {
        const v = new Int8Array(bytes.buffer, i * stride + 49 + part * 256, 256);
        const input = q.slice(part * 256, part * 256 + 256);
        const scale = 127 / Math.max(...input.map(Math.abs));
        v.set(input.map(x => Math.round(x * scale)));
        weights[i * 2 + part] = 1 / Math.hypot(...v);
      }
    }
    const index = { bytes, weights, scores: new Float32Array(2) };
    expect(search(index, pixels)?.certain).toBe(false);
    bytes[stride + 16] = 1;
    expect(search(index, pixels)).toBeNull();
  });
});
