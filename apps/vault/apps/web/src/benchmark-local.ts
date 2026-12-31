import { fetchFile } from "./api";
import { cropFor, type Session, type Result } from "./benchmark-store";

// Fixed aligned crops. This small comparison is restricted to the pulled deck.
async function describe(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 45;
  const ctx = canvas.getContext("2d")!;
  try {
    ctx.drawImage(bitmap, 0, 0, 32, 45);
  } finally {
    bitmap.close();
  }
  function region(x: number, y: number, w: number, h: number) {
    const data = ctx.getImageData(x, y, w, h).data;
    const vector = new Float32Array(w * h * 3);
    for (let channel = 0; channel < 3; channel++) {
      let mean = 0,
        norm = 0;
      for (let i = channel; i < data.length; i += 4) mean += data[i]!;
      mean /= w * h;
      for (let i = 0; i < w * h; i++) {
        const value = data[4 * i + channel]! - mean;
        vector[3 * i + channel] = value;
        norm += value * value;
      }
      const scale = 1 / Math.sqrt(norm || 1);
      for (let i = channel; i < vector.length; i += 3) vector[i] = vector[i]! * scale;
    }
    return vector;
  }
  return { full: region(0, 0, 32, 45), art: region(3, 6, 26, 18) };
}

function dot(a: Float32Array, b: Float32Array) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum / 3;
}

export async function localRun(owner: string, run: Session, progress: (s: string) => void): Promise<Result> {
  const cards = [...new Map(run.cards.map((c) => [c.id, c])).values()].sort((a, b) => a.id.localeCompare(b.id));
  if (new Set(cards.map((c) => c.oracle)).size < 2)
    throw new Error("Use at least two different cards for a pull-list comparison.");
  const references = [];
  for (const card of cards) {
    progress("Loading reference " + (references.length + 1) + " of " + cards.length);
    const response = await fetchFile("/api/card-images/" + encodeURIComponent(card.id) + "?size=small");
    if (!response.ok) throw new Error("Missing reference for " + card.name + ". Check the card database.");
    references.push({ card, image: await describe(await response.blob()) });
  }
  const scores: Result["scores"] = {};
  const first = references[0]!.image;
  for (const key of ["whole", "artwork", "combined"] as const) {
    const bytes =
      cards.length * ((key === "whole" ? 0 : first.art.byteLength) + (key === "artwork" ? 0 : first.full.byteLength));
    scores[key] = { ranks: [], exact: [], ms: [], bytes };
  }
  for (let index = 0; index < run.done.length; index++) {
    progress("Checking photo " + (index + 1) + " of " + run.done.length);
    const query = await describe(await cropFor(owner, run.id, index));
    const expected = run.cards[Math.floor(index / 3)]!;
    const start = performance.now();
    const matches = references.map(({ card, image }) => {
      const whole = dot(query.full, image.full),
        artwork = dot(query.art, image.art);
      return { card, whole, artwork, combined: (whole + artwork) / 2 };
    });
    const shared = performance.now() - start;
    for (const key of ["whole", "artwork", "combined"] as const) {
      const begin = performance.now();
      const ranked = matches.slice().sort((a, b) => b[key] - a[key]);
      const identities = [...new Set(ranked.map((m) => m.card.oracle))];
      const rank = identities.indexOf(expected.oracle) + 1;
      const s = scores[key]!;
      s.ranks.push(rank <= 25 ? rank : 0);
      s.exact.push(ranked[0]!.card.id === expected.id);
      s.ms.push(shared + performance.now() - begin);
    }
  }
  return {
    dataset: run.id,
    name: new Date().toLocaleString(),
    engine: "Pull list",
    scores,
    digest: Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) => v.toString(16).padStart(2, "0")).join(""),
  };
}
