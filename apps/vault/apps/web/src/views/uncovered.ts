export type Rect = { left: number; top: number; width: number; height: number };

/** The parts of a rectangle that no cover lies over, as rectangles that do not overlap. */
export function uncovered(rect: Rect, covers: Rect[]): Rect[] {
  let left = rect.width > 0 && rect.height > 0 ? [rect] : [];
  for (const cover of covers) {
    left = left.flatMap((piece) => {
      const x1 = Math.max(piece.left, cover.left), x2 = Math.min(piece.left + piece.width, cover.left + cover.width);
      const y1 = Math.max(piece.top, cover.top), y2 = Math.min(piece.top + piece.height, cover.top + cover.height);
      if (x1 >= x2 || y1 >= y2) return [piece];
      return [
        { ...piece, height: y1 - piece.top },
        { ...piece, top: y2, height: piece.top + piece.height - y2 },
        { left: piece.left, top: y1, width: x1 - piece.left, height: y2 - y1 },
        { left: x2, top: y1, width: piece.left + piece.width - x2, height: y2 - y1 },
      ].filter((part) => part.width > 0 && part.height > 0);
    });
  }
  return left;
}
