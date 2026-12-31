import { describe, it, expect } from "vitest";
import { inventory, plan, replacement, type Owned } from "./benchmark";
import { validateReport, type Session } from "./benchmark-store";

const card = (id: string, extras: Partial<Owned> = {}): Owned => ({
  id,
  name: "Test",
  oracle_id: "one",
  language: "en",
  quantity: 1,
  foil: 0,
  image_url: null,
  art_ids: "same",
  set_code: id,
  collector_number: "001",
  type_line: "Creature",
  collection_name: "Binder",
  collection_id: "c",
  library: { locations: [] },
  ...extras,
});
const pool = (...entries: Owned[]) => inventory(entries, new Set(["b"]));

describe("collection benchmark", () => {
  it("excludes unavailable cards and keeps finishes and languages distinct", () => {
    const p = pool(
      card("a"),
      card("a", { quantity: 3, collection_name: "Box" }),
      card("a", { foil: 1 }),
      card("a", { language: "de" }),
      card("b", { proxy: true }),
      card("c", { custom: true }),
      card("d", { removed: true }),
      card("e", { quantity: 0 }),
    );
    expect(p.rows).toHaveLength(3);
    expect(p.rows[0]?.quantity).toBe(4);
    expect(p.rows[0]?.places).toEqual(["Binder", "Box"]);
    expect(p.rows[2]?.tags).toContain("Non-English");
  });
  it("keeps shared-art printings together without inventing artwork", () => {
    const p = pool(card("a"), card("z"), card("x", { art_ids: null, oracle_id: "unrelated" }));
    expect(
      plan(p, "challenge", 2, 42)
        .map((c) => c.id)
        .sort(),
    ).toEqual(["a", "z"]);
    expect(p.rows[2]?.tags).not.toContain("Same art, different sets");
  });
  it("uses corrections and print metadata, including alternative art", () => {
    const p = pool(card("a"), card("b", { art_ids: "other", foil: 2, frame_effects: "showcase", double_faced: 1 }));
    expect(p.rows[1]?.tags).toEqual(
      expect.arrayContaining(["Etched", "Previous error", "Double-faced", "Showcase", "Different art, same card"]),
    );
  });
  it("samples reproducibly and caps oversize requests", () => {
    const p = pool(...Array.from({ length: 40 }, (_, i) => card(String(i))));
    expect(plan(p, "representative", 25, 9)).toEqual(plan(p, "representative", 25, 9));
    expect(new Set(plan(p, "challenge", 500, 9))).toHaveLength(40);
    expect(plan(p, "representative", 0, 9)).toEqual([]);
  });
  it("respects previous replacements", () => {
    const p = pool(card("a"), card("b"), card("c"));
    const list = p.rows.slice(0, 1);
    expect(replacement(list, 0, p.rows, [p.rows[1]!.key])?.id).toBe("c");
    expect(
      replacement(
        list,
        0,
        p.rows,
        p.rows.map((c) => c.key),
      ),
    ).toBeUndefined();
  });
  it("rejects mismatched and incomplete benchmark results", () => {
    const run = { id: "set", done: [true, true, true], reports: [] } as unknown as Session;
    const report = {
      dataset: "set",
      name: "trial",
      engine: "float32",
      digest: "a".repeat(64),
      scores: { full: { ranks: [1, 2, 0], exact: [true, false, false], ms: [10, 11, 12], bytes: 100 } },
    };
    expect(() => validateReport(report, run)).not.toThrow();
    expect(() => validateReport({ ...report, dataset: "different" }, run)).toThrow();
    run.reports.push(report);
    expect(() => validateReport(report, run)).toThrow();
    expect(() => validateReport({ ...report, digest: "b".repeat(64) }, run)).not.toThrow();
    report.scores.full.ms.pop();
    expect(() => validateReport(report, run)).toThrow();
  });
});
