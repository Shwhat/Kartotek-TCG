// ---------- scan tracking: turns a stream of reads into one accepted card, without camera or page code ----------
import type { ScanMatch } from "./scan-state";

/** How long a card known only by name waits for its set code and collector number to be read. Slow reads wait longer, until every area was tried. */
export const INFO_WAIT_MS = 900;
/** Reads after which the wait ends, however quickly they came. */
export const INFO_WAIT_READS = 6;

type Evidence = {
  oracle: string;
  reads: number;
  since: number;
  /** Printings read, with the number of times each was read. */
  printings: Map<string, { match: ScanMatch; count: number }>;
  /** The latest read by name or by set alone. */
  partial: ScanMatch | null;
  /** The areas that found the name last, and all that were tried for the set and number. */
  foundIn: number;
  tried: Set<number>;
};
export type Tracker = {
  evidence: Evidence | null;
  misses: number;
  /** The card already counted and still in view. */
  held: string | null;
  /** Which areas the next read uses; it stays while reads find the printing and moves on after a miss. */
  mode: number;
};
export type TrackerStep = { kind: "searching" | "missed" | "held" } | { kind: "reading"; name: string; waiting: boolean } | { kind: "accept"; match: ScanMatch };

export const newTracker = (): Tracker => ({ evidence: null, misses: 0, held: null, mode: 0 });

/** The card in view was swapped or covered: the next read starts fresh, and the same card can be counted again. */
export function releaseCard(state: Tracker) {
  state.evidence = null;
  state.held = null;
}

/** The card was decided by its picture while its text was still being read: it is not counted again while it stays in view. */
export function holdCard(state: Tracker, oracle: string) {
  state.evidence = null;
  state.held = oracle;
}

/** Whether a match names one printing (not just a set that holds several). */
const isPrinting = (match: ScanMatch) => match.by === "printing" && match.exact !== false;

/** The best answer the reads so far allow. */
function settle(evidence: Evidence, last: ScanMatch): ScanMatch {
  const partial = evidence.partial ?? last;
  const seen = [...evidence.printings.values()].sort((a, b) => b.count - a.count).map((item) => item.match.card!.id);
  // printings read only once are not certain, but are the likeliest
  if (partial.by !== "name" || !seen.length) return partial;
  return { ...partial, likely: [...seen, ...(partial.likely ?? []).filter((id) => !seen.includes(id))] };
}

/** Takes the result of one read. */
export function track(state: Tracker, match: ScanMatch | null, now: number): TrackerStep {
  const card = match?.card;
  if (!match || !card) {
    state.misses++;
    state.evidence?.tried.add(state.mode);
    // looking elsewhere for the set and number lost the name: go back to where it was found
    state.mode = state.evidence ? state.evidence.foundIn : (state.mode + 1) % 3;
    if (state.misses < 2) return { kind: "missed" };
    // the card has left the outline: the same card can be counted again
    releaseCard(state);
    return { kind: "searching" };
  }
  state.misses = 0;
  if (state.held === card.oracle_id) {
    state.evidence = null;
    return { kind: "held" };
  }
  if (state.evidence?.oracle !== card.oracle_id) state.evidence = { oracle: card.oracle_id, reads: 0, since: now, printings: new Map(), partial: null, foundIn: state.mode, tried: new Set() };
  const evidence = state.evidence;
  evidence.reads++;
  evidence.tried.add(state.mode);
  const accept = (found: ScanMatch): TrackerStep => {
    state.held = card.oracle_id;
    state.evidence = null;
    return { kind: "accept", match: found };
  };

  if (isPrinting(match)) {
    const seen = evidence.printings.get(card.id);
    const count = (seen?.count ?? 0) + 1;
    evidence.printings.set(card.id, { match, count });
    if (count >= 2 || (match.sure !== false && match.score >= 0.85)) return accept(match);
  } else {
    evidence.partial = match;
    // the name was found but not the set and number: the card may be held larger or smaller than these areas expect
    evidence.foundIn = state.mode;
    const others = [(state.mode + 1) % 3, (state.mode + 2) % 3];
    state.mode = others.find((mode) => !evidence.tried.has(mode)) ?? others[evidence.reads % 2]!;
  }
  // a name read poorly needs one more read
  const enough = evidence.reads >= (match.score >= 0.85 ? 2 : 3);
  const waited = match.printings === 1 || (now - evidence.since >= INFO_WAIT_MS && evidence.tried.size === 3) || evidence.reads >= INFO_WAIT_READS;
  // a printing read just now gets its second read before the name counts
  const confirming = isPrinting(match) && evidence.reads < INFO_WAIT_READS;
  if (enough && waited && evidence.partial && !confirming) return accept(settle(evidence, match));
  return { kind: "reading", name: card.name, waiting: enough };
}

// ---------- noticing that the card in view was swapped ----------

/** Two samples of the view this unlike the counted card mean that a hand or another card is in the way. */
export const SAME_VIEW = 0.5;

/** How alike two gray pictures of the same size are, from -1 to 1, whatever their brightness and contrast. */
export function likeness(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const count = Math.min(a.length, b.length);
  let sumA = 0, sumB = 0, squareA = 0, squareB = 0, cross = 0;
  for (let index = 0; index < count; index++) {
    const x = a[index]!, y = b[index]!;
    sumA += x; sumB += y; squareA += x * x; squareB += y * y; cross += x * y;
  }
  const spread = (squareA - (sumA * sumA) / count) * (squareB - (sumB * sumB) / count);
  return spread > 1e-6 ? (cross - (sumA * sumB) / count) / Math.sqrt(spread) : 0;
}

/** Watches small pictures of the outline while a counted card is in view. */
export class SwapWatch {
  private counted: ArrayLike<number> | null = null;
  private unlike = 0;

  /** Forgets the counted card; the next sample is taken as its picture. */
  reset() {
    this.counted = null;
    this.unlike = 0;
  }

  /** True once the view has stopped looking like the counted card. */
  sample(view: ArrayLike<number>): boolean {
    if (!this.counted) {
      this.counted = view;
      return false;
    }
    this.unlike = likeness(this.counted, view) < SAME_VIEW ? this.unlike + 1 : 0;
    if (this.unlike < 2) return false;
    this.reset();
    return true;
  }
}
