import { describe, expect, it } from "vitest";
import { filamentsOf, matchFilaments, projectOfSet, setOfProject, type SolidDoc, type SolidLabel } from "./label-solids";

const doc = (kind: "label" | "divider", slot: number): SolidDoc => ({ kind, size: { w: 76, h: 100, t: 2 }, base: { slot }, symbol: { slot: 1, slot2: 2 }, div: { pattern: { kind: "slot" } }, arr: { rows: [{ items: [{ slot, depth: 3 }] }] } });
const label = (id: string, kind: "label" | "divider"): SolidLabel => ({ id, name: `Name ${id}`, design: { doc: doc(kind, 1), picture: "" } });
const palette = (...colors: string[]) => colors.map((color, at) => ({ name: `Slot ${at + 1}`, color }));

describe("3D label sets", () => {
  it("opens a set in the editor with the chosen label in front, and reads it back", () => {
    const labels = [label("a", "label"), label("b", "divider"), label("c", "label")];
    const project = { library: { settings: { palette: palette("#111111") } }, preview: { angle: 1 }, drawings: {} };
    const opened = projectOfSet({ project, labels }, "c")!;
    expect(opened.active).toBe("label");
    expect(opened.tabs).toMatchObject({ label: { pid: "c" }, divider: { pid: "b" } });
    const back = setOfProject(opened);
    expect(back.labels.map((item) => item.pid)).toEqual(["a", "c", "b"]);
    expect(back.project).toEqual(project);
    expect(projectOfSet({ project, labels: [] })).toBeNull();
  });

  it("keeps the colors of labels that move to a set with other colors", () => {
    const from = palette("#ff0000", "#00ff00"), to = palette("#00ff00", "#0000ff");
    const { colors, docs } = matchFilaments(to, from, [doc("label", 2)]);
    expect(colors.map((slot) => slot.color)).toEqual(["#00ff00", "#0000ff", "#ff0000"]);
    expect(docs[0]).toMatchObject({ base: { slot: 1 }, symbol: { slot: 3, slot2: 1 }, div: { pattern: { kind: "slot" } }, arr: { rows: [{ items: [{ slot: 1, depth: 3 }] }] } });
    expect(matchFilaments([], from, [doc("label", 2)]).colors).toEqual(from);
  });

  it("takes the closest color once there are 16", () => {
    const full = palette(...Array.from({ length: 16 }, (_, at) => `#0000${(at * 16).toString(16).padStart(2, "0")}`));
    const { colors, docs } = matchFilaments(full, palette("#000011"), [doc("label", 1)]);
    expect(colors).toHaveLength(16);
    expect(docs[0]).toMatchObject({ base: { slot: 2 } });
    expect(filamentsOf({ library: { settings: { palette: [{ name: "x", color: "red" }] } } })).toEqual([]);
  });
});
