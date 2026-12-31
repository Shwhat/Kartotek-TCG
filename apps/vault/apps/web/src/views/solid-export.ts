// ---------- one print file from the 3D print sheet: the editor builds the labels out of sight ----------
import { filamentsOf, loadSetContent, matchFilaments, type SolidDoc } from "../label-solids";
import type { SheetSolid } from "../label-store";
import { openForgeSession } from "./forge-session";

export type SolidPrint = { mode: "standard" | "project" | "zip"; plates: "packed" | "each"; bed: string };
/** The printer beds of the editor, by the id it gives them. */
export const BEDS: Array<[string, string]> = [
  ["h2d", "Bambu Lab H2D (350 x 320)"], ["x1", "Bambu Lab X1, P1, P2 (256 x 256)"], ["a1", "Bambu Lab A1 (256 x 256)"], ["a1mini", "Bambu Lab A1 mini (180 x 180)"], ["mk4", "Prusa MK4 (250 x 210)"],
];

export async function exportSolids(accountName: string, lines: SheetSolid[], print: SolidPrint, signal: AbortSignal): Promise<{ name: string; blob: Blob }> {
  const { runtime, host, library } = await openForgeSession(accountName, signal, true);
  // the slot numbers of a label belong to the colors of its set
  const sets = new Map<string, Awaited<ReturnType<typeof loadSetContent>>>();
  for (const { setId } of lines) if (!sets.has(setId)) sets.set(setId, await loadSetContent(setId));
  signal.throwIfAborted();
  let palette = filamentsOf(sets.get(lines[0]!.setId)!.project);
  const items = lines.map((line) => {
    const matched = matchFilaments(palette, filamentsOf(sets.get(line.setId)!.project), [line.design.doc]);
    palette = matched.colors;
    return { name: line.name, count: line.count, doc: matched.docs[0]! as SolidDoc };
  });
  const root = document.createElement("div");
  root.className = "forgehidden";
  root.inert = true;
  root.setAttribute("aria-hidden", "true");
  document.body.append(root);
  try {
    const editor = await runtime.mountForge({
      host, library, root, signal, designId: null, labelSet: true, theme: "light",
      navigate: () => undefined, onSave: () => undefined, onInterface: () => undefined, onShortcuts: () => undefined, onPanel: () => undefined, onChooseCard: () => undefined,
      cardPicture: () => Promise.resolve(null),
    });
    try {
      return await editor.exportLabels(items, { ...print, palette });
    } finally {
      await editor.dispose();
    }
  } finally {
    root.remove();
  }
}
