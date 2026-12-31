// Matches the signed full-card and artwork RGB/gradient grids produced by Kartotek-Data.
export const stride = 561;
export type IndexManifest = {
  schema: number; game: string; precision: string; dimensions: number[]; metric: string;
  model: string; preprocessing: string; modelDigest: string; preprocessingDigest: string;
  layout: string; calibration: string; rows: number; bytes: number; stride: number;
  catalog: string; images: string; sha256: string;
};
export type VisualHit = { id: string; oracle: string; score: number; certain: boolean };
export function compatible(m: IndexManifest) {
  return m.schema === 1 && m.game === "mtg" && m.precision === "int8" && m.metric === "cosine" &&
    m.model === "fixed-rgb-and-edge-grid-1" && m.preprocessing === "rgb-box32-full-art10-13-90-54-v1" &&
    m.modelDigest === "65b33d347d904628efb340637c212f7c0087990108b910d9fc20e34342bdf4da" &&
    m.preprocessingDigest === "7a46e886cd0b0493c0820b8886a18c090af2d9ea20d3fea296c23109a6dd9b65" &&
    m.layout === "uuid-oracle-face-source-full-art" && m.calibration === "pilot-1" &&
    m.dimensions.join(",") === "256,256" && m.stride === stride && Number.isSafeInteger(m.rows) &&
    m.rows >= 2 && m.rows <= 300000 && m.bytes === m.rows * stride &&
    [m.catalog, m.images, m.sha256].every(s => /^[a-f0-9]{64}$/.test(s));
}

const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
const uuid = (bytes: Uint8Array) => hex(bytes).replace(/^(.{8})(.{4})(.{4})(.{4})(.+)$/, "$1-$2-$3-$4-$5");
export type VisualIndex = { bytes: Uint8Array; weights: Float32Array; scores: Float32Array };
export async function verify(manifest: IndexManifest, buffer: ArrayBuffer): Promise<VisualIndex> {
  if (!compatible(manifest) || buffer.byteLength !== manifest.bytes ||
      hex(new Uint8Array(await crypto.subtle.digest("SHA-256", buffer))) !== manifest.sha256)
    throw new Error("Invalid scanner index");
  const bytes = new Uint8Array(buffer), vectors = new Int8Array(buffer);
  const weights = new Float32Array(manifest.rows * 2);
  for (let i = 0, row = 0; i < bytes.length; i += stride, row++) {
    // The builder sorts by printing, oracle and face. Reject duplicates and conflicting identities.
    if (bytes[i + 32]! > 1) throw new Error("Invalid face");
    if (i) {
      let j = 0;
      while (j < 32 && bytes[i+j] === bytes[i+j-stride]) j++;
      if ((j >= 16 && j < 32) || bytes[i+j]! <= bytes[i+j-stride]!) throw new Error("Invalid index order");
    }
    for (let part = 0; part < 2; part++) {
      let norm = 0;
      const start = i + 49 + part * 256;
      for (let j = start; j < start + 256; j++) norm += vectors[j]! ** 2;
      weights[row * 2 + part] = norm ? 1 / Math.sqrt(norm) : 0;
    }
  }
  return { bytes, weights, scores: new Float32Array(manifest.rows) };
}

// Input is two adjoining 32x32 RGBA samples, full then art.
export function describe(pixels: Uint8ClampedArray) {
  const query = new Float32Array(512);
  for (let part = 0; part < 2; part++) {
    const gray = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const p = part * 4096 + i * 4;
      gray[i] = (pixels[p]! + pixels[p+1]! + pixels[p+2]!) / 3;
    }
    const mean = [0, 0, 0, 0];
    const offset = part * 256;
    for (let i = 0; i < 1024; i++) {
      const x = i % 32, y = i >> 5;
      const dx = (gray[x === 31 ? i : i+1]! - gray[x ? i-1 : i]!) / (x && x < 31 ? 2 : 1);
      const dy = (gray[y === 31 ? i : i+32]! - gray[y ? i-32 : i]!) / (y && y < 31 ? 2 : 1);
      const cell = offset + ((y >> 2) * 8 + (x >> 2)) * 4;
      for (let c = 0; c < 4; c++) {
        const v = c === 3 ? Math.hypot(dx, dy) : pixels[part * 4096 + i * 4 + c]!;
        query[cell+c] = query[cell+c]! + v / 16;
        mean[c] = mean[c]! + v / 1024;
      }
    }
    let norm = 0;
    for (let j = offset; j < offset + 256; j++) {
      query[j] = query[j]! - mean[j % 4]!;
      norm += query[j]! ** 2;
    }
    if (norm < 4096) return null;
    for (let j = offset; j < offset + 256; j++) query[j] = query[j]! / Math.sqrt(norm);
  }
  return query;
}

export function search(index: VisualIndex, pixels: Uint8ClampedArray): VisualHit | null {
  const q = describe(pixels);
  if (!q) return null;
  const { bytes, weights, scores } = index, vectors = new Int8Array(bytes.buffer);
  let best = -1, top = 0;
  for (let row = 0; row < scores.length; row++) {
    const start = row * stride + 49;
    let full = 0, art = 0;
    for (let j = 0; j < 256; j++) {
      full += q[j]! * vectors[start+j]!;
      art += q[j+256]! * vectors[start+256+j]!;
    }
    full *= weights[2*row]!;
    art *= weights[2*row+1]!;
    const score = full >= .72 && art >= .72 ? .55 * full + .45 * art : 0;
    scores[row] = score;
    if (score > top) { top = score; best = row * stride; }
  }
  if (top < .86) return null;
  function same(i: number, offset: number) {
    for (let j = offset; j < offset + 16; j++) if (bytes[i+j] !== bytes[best+j]) return false;
    return true;
  }
  let certain = top >= .94;
  for (let row = 0; row < scores.length; row++) {
    const gap = top - scores[row]!;
    if (gap >= .06 || same(row * stride, 0)) continue;
    if (!same(row * stride, 16) && gap < .045) return null;
    certain = false;
  }
  return { id: uuid(bytes.subarray(best, best+16)), oracle: uuid(bytes.subarray(best+16, best+32)), score: top, certain };
}

// A disagreement between two confident sources is safer to re-read than to auto-add.
export function decide(hit: VisualHit | null, text: { oracle: string; id?: string; exact: boolean; score: number } | null) {
  if (!hit) return "legacy";
  if (text && text.oracle !== hit.oracle && text.score >= .85) return "retry";
  if (text?.oracle === hit.oracle && text.exact) {
    if (hit.certain && text.id && text.id !== hit.id) return "review";
    return "legacy";
  }
  return hit.certain ? "picture" : "review";
}
