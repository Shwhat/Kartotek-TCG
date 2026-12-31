import { sample, useVisualScanner } from "../visual-scanner";
import { decide, type VisualHit } from "../visual-index";
import { APP_NAME } from "../brand.js";
// ---------- card scanner: live camera, continuous recognition, and the scanned list ----------
import { currentOpening, packLabel, useActiveOpening } from "../purchase-state";
import { goNextPack } from "../live";
import { choices, Picker } from "./Picker";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { APP_VERSION, downloadBlob, request } from "../api";
import { isApp, native, saveBlobAs } from "../android/platform";
import { Icon } from "../icons";
import { clearWinner, compareArt, fetchAhead, grayView, likenessOf, type Likeness, looksDifferent, rankPrintings, type Thumb, tiltedCard, viewThumb } from "../art-match";
import { type Box, guideBox, guideInVideo, loadRecognizer, readCard, type ReadText } from "../recognize";
import { clearMisses, keepMiss, listMisses, missesFile, missOf, type ReadTime, type ScanEvidence, type ScanMiss, type ScanTime } from "../scan-misses";
import { drawPart, type Quad, quadOf } from "../straighten";
import { finishCode, finishFor, hasFinish, matchText, scanCount, type ScanCard, type ScanDestination, type ScanItem, type ScanMatch, type ScanRow } from "../scan-state";
import { holdCard, likeness, newTracker, releaseCard, SAME_VIEW, SwapWatch, track } from "../scan-tracker";
import { type Store, useApp } from "../store";
import { CONDITIONS, type CardDetail, LANGUAGES, money, priceOf, type SetInfo } from "../types";
import { closeDialog, confirmDialog, customDialog, dialog, isDialogOpen } from "./Dialog";
import { Suggest } from "./Suggest";
import { SetIcon } from "./CardMarks";
import { deliverPurchaseScan, finishPurchaseScan, scanningForPurchase } from "./PurchaseDialogs";
import { changeCollectionDialog } from "./PurchaseDialogs";
import { PURCHASES_CHANGED } from "../live";

type Capabilities = MediaTrackCapabilities & { torch?: boolean; focusMode?: string[]; pointsOfInterest?: unknown };
const advanced = (value: Record<string, unknown>) => ({ advanced: [value] }) as unknown as MediaTrackConstraints;
const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
const message = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

export function timeAgo(at: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 60) return "A moment ago";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  return new Date(at).toLocaleDateString();
}

const printingLabel = (card: Pick<ScanCard, "set_code" | "collector_number">) => `${card.set_code.toUpperCase()} #${card.collector_number}`;

const TORCH_CAMERA = "mana-vault.torchCamera";
const savedCamera = () => { try { return window.localStorage.getItem(TORCH_CAMERA); } catch { return null; } };
const saveCamera = (id: string) => { try { window.localStorage.setItem(TORCH_CAMERA, id); } catch { /* kept for this visit only */ } };

/**
 * Live camera with continuous autofocus, tap to focus and the light. Phones with several back cameras often give the
 * browser one without a light, so the back cameras are tried until one with a light is found; that camera is remembered.
 */
function useCamera(facing: "environment" | "user") {
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const [status, setStatus] = useState("Starting camera");
  const [note, setNote] = useState("");
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const noteTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    setReady(false);
    setTorch(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus(`Camera access is unavailable. Open ${APP_NAME} over HTTPS (or localhost), or add cards by name.`);
      return;
    }
    setStatus("Starting camera");
    // the small print at the bottom of a card needs sharp video, but every read takes longer with a larger one: at this
    // size its letters are about 17 pixels tall, and text recognition needs 16
    const sharp = { width: { ideal: 2560 }, height: { ideal: 1440 } };
    const plain = { width: { ideal: 1920 }, height: { ideal: 1080 } };
    const get = (size: typeof sharp, deviceId?: string | null) => navigator.mediaDevices.getUserMedia({
      video: deviceId ? { deviceId: { exact: deviceId }, ...size } : { facingMode: { ideal: facing }, ...size }, audio: false,
    });
    const open = async (deviceId?: string | null) => {
      if (facing !== "environment") return get(plain, deviceId);
      try {
        return await get(sharp, deviceId);
      } catch (reason) {
        // a camera that cannot start at this size gets the usual one
        if (reason instanceof DOMException && ["NotAllowedError", "NotFoundError"].includes(reason.name)) throw reason;
        return get(plain, deviceId);
      }
    };
    const hasTorch = (camera: MediaStream) => !!((camera.getVideoTracks()[0]?.getCapabilities?.() ?? {}) as Capabilities).torch;
    (async () => {
      let camera: MediaStream;
      const remembered = facing === "environment" ? savedCamera() : null;
      try {
        camera = await open(remembered);
      } catch (reason) {
        if (!remembered) throw reason;
        camera = await open();
      }
      // look for a back camera with a light
      if (facing === "environment" && !hasTorch(camera) && navigator.mediaDevices.enumerateDevices) {
        const current = camera.getVideoTracks()[0]?.getSettings?.().deviceId;
        const devices = (await navigator.mediaDevices.enumerateDevices())
          .filter((device) => device.kind === "videoinput" && device.deviceId && device.deviceId !== current && !/front|user|facetime/i.test(device.label));
        for (const device of devices) {
          if (!active) break;
          camera.getTracks().forEach((item) => item.stop());
          try {
            const other = await open(device.deviceId);
            if (hasTorch(other)) {
              camera = other;
              saveCamera(device.deviceId);
              break;
            }
            other.getTracks().forEach((item) => item.stop());
          } catch {
            // that camera cannot be opened; try the next
          }
          camera = await open(current);
        }
      }
      return camera;
    })().then(async (camera) => {
      if (!active) {
        camera.getTracks().forEach((item) => item.stop());
        return;
      }
      stream = camera;
      const first = camera.getVideoTracks()[0] ?? null;
      track.current = first;
      if (video.current) {
        video.current.srcObject = camera;
        await video.current.play().catch(() => undefined);
      }
      const caps = (first?.getCapabilities?.() ?? {}) as Capabilities;
      if (caps.focusMode?.includes("continuous")) await first?.applyConstraints(advanced({ focusMode: "continuous" })).catch(() => undefined);
      if (!active) return;
      setStatus("");
      setReady(true);
    }).catch((reason: unknown) => {
      if (!active) return;
      if (reason instanceof DOMException && reason.name === "NotAllowedError") {
        setStatus("Camera permission was denied. Allow camera access in your browser settings, or add cards by name.");
      } else if (reason instanceof DOMException && reason.name === "NotFoundError") {
        setStatus("No camera was found. Add cards by name instead.");
      } else {
        setStatus(`Could not start camera: ${message(reason)}`);
      }
    });
    return () => {
      active = false;
      stream?.getTracks().forEach((item) => item.stop());
      track.current = null;
      if (video.current) video.current.srcObject = null;
      if (isApp() && torchOnRef.current) void native().setTorch?.({ on: false }).catch(() => undefined);
    };
  }, [facing]);

  const torchOnRef = useRef(false);
  torchOnRef.current = torch;

  const showNote = useCallback((text: string) => {
    window.clearTimeout(noteTimer.current);
    setNote(text);
    noteTimer.current = window.setTimeout(() => setNote(""), 4000);
  }, []);

  /** The light: through the camera when it offers one, otherwise through the Android app. */
  const toggleTorch = useCallback(async () => {
    const next = !torch;
    const current = track.current;
    if (current) {
      try {
        await current.applyConstraints(advanced({ torch: next }));
        const settings = current.getSettings?.() as MediaTrackSettings & { torch?: boolean };
        const caps = (current.getCapabilities?.() ?? {}) as Capabilities;
        if (caps.torch || settings?.torch === next) {
          setTorch(next);
          return;
        }
      } catch {
        // this camera has no light of its own; the app may still reach one
      }
    }
    if (isApp() && native().setTorch) {
      const result = await native().setTorch!({ on: next }).catch(() => ({ ok: false, reason: "busy" }));
      if (result.ok) {
        setTorch(next);
        return;
      }
      showNote(result.reason === "none" ? "This camera has no light" : "The light could not be turned on while the camera is in use");
      return;
    }
    showNote("This camera has no light");
  }, [torch, showNote]);

  /** Focuses on a point of the preview (0 to 1 across and down) where the camera allows it, then returns to continuous focus. */
  const focusAt = useCallback(async (x: number, y: number) => {
    const current = track.current;
    if (!current) return;
    const caps = (current.getCapabilities?.() ?? {}) as Capabilities;
    const modes = caps.focusMode ?? [];
    try {
      if (caps.pointsOfInterest) await current.applyConstraints(advanced({ pointsOfInterest: [{ x, y }], focusMode: modes.includes("single-shot") ? "single-shot" : "continuous" }));
      else if (modes.includes("single-shot")) await current.applyConstraints(advanced({ focusMode: "single-shot" }));
      if (modes.includes("continuous")) {
        await sleep(1500);
        await current.applyConstraints(advanced({ focusMode: "continuous" }));
      }
    } catch {
      // some cameras refuse focus changes; continuous focus stays on
    }
  }, []);

  return { video, status, note, ready, torch, toggleTorch, focusAt };
}

/** doubtful: no picture looks like the card in view, so the name itself may be wrong. */
type Picker = { name: string; options: ScanCard[]; match: ScanMatch; seen: Seen | null; doubtful?: boolean };

/** A short tone when a card is added. */
function beep() {
  try {
    const AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof window.AudioContext }).webkitAudioContext;
    if (!AudioContext) return;
    const context = new AudioContext();
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = 880;
    volume.gain.setValueAtTime(0.08, context.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.15);
    tone.connect(volume).connect(context.destination);
    tone.start();
    tone.stop(context.currentTime + 0.16);
    tone.onended = () => void context.close();
  } catch {
    // no sound is fine
  }
}

/** One row for each set and collector number, in the wanted language when the card list has it. */
export function oneLanguage(options: ScanCard[], language: string): ScanCard[] {
  const chosen = new Map<string, ScanCard>();
  for (const card of options) {
    const key = `${card.set_code}:${card.collector_number}`;
    const other = chosen.get(key);
    if (!other || ((other.lang || "en") !== language && (card.lang || "en") === language)) chosen.set(key, card);
  }
  return [...chosen.values()];
}

/** What the camera saw and what was read when a card was accepted. */
type Seen = Still & { tilted: Quad | null; text: ReadText; time: ReadTime };
/** A picture of the outline and some room around it, and where the outline is in it and in the video. */
type Still = { still: HTMLCanvasElement | null; outline: Box; card: Box };
/** A card put in the list as soon as its name was read, while its printing is still being settled. */
type Guess = { oracle: string; row: ScanRow; match: ScanMatch; seen: Seen | null; before: LastScan | null };
/** How long the latest scans took, for the file with wrong scans. */
const times: ScanTime[] = [];
type LastScan = { card: ScanCard; evidence: Omit<ScanEvidence, "picture">; seen: Seen | null };

/** What is kept of a scan for correcting it. */
const scanOf = (card: ScanCard, match: ScanMatch, seen: Seen | null, likeness: Likeness | null): LastScan => ({
  card, seen,
  evidence: { lines: seen?.text.lines ?? [], info: seen?.text.info ?? "", by: match.by, score: match.score, likeness, straightened: !!seen?.tilted, foil: seen?.text.foil ?? null, time: seen?.time ?? null },
});

const STILL_ROOM = 0.2;
/** Taken from the video once for each read; what else is needed of the card's picture is worked out from it later. */
function lookAt(source: HTMLVideoElement, card: Box): Still {
  const still = drawPart(source, quadOf(card), { x: -STILL_ROOM, y: -STILL_ROOM, width: 1 + 2 * STILL_ROOM, height: 1 + 2 * STILL_ROOM }, 800);
  const scale = still.width / (card.width * (1 + 2 * STILL_ROOM));
  return { still, card, outline: { x: STILL_ROOM * card.width * scale, y: STILL_ROOM * card.height * scale, width: card.width * scale, height: card.height * scale } };
}

/** The card's corners in the video when it is tilted or away from the outline. */
function cornersOf({ still, outline, card }: Still): Quad | null {
  const corners = still && tiltedCard(still, outline);
  const scale = outline.width / card.width;
  return corners && corners.map((point) => ({ x: card.x + (point.x - outline.x) / scale, y: card.y + (point.y - outline.y) / scale })) as Quad;
}

/** The card in view as it is compared with the pictures of printings. */
const thumbOf = ({ still, outline }: Still): Thumb | null => still && viewThumb(still, outline, tiltedCard(still, outline));

/** Whether the name, the set code and the collector number were all read well and belong together: no picture can add to that. */
const isCertain = (match: ScanMatch) => match.by === "printing" && match.exact !== false && match.sure !== false && match.score >= 0.9;

const printingsOf = (card: ScanCard) => request<ScanCard[]>(`/api/cards/${encodeURIComponent(card.id)}/printings`);

/** The printings a scan may become under the scanner's set and promo filters, newest first. */
export function allowedPrintings(options: ScanCard[], sets: string[], ignorePromos: boolean, language?: string): ScanCard[] {
  return options.filter((card) => (!sets.length || sets.includes(card.set_code)) && (!ignorePromos || !card.promo) &&
    (!sets.length || !language || (card.lang || "en") === language));
}

export default function CardScanner({ phone = false, onClose }: { phone?: boolean; onClose: () => void }) {
  const store = useApp();
  const { prefs } = store;
  // a scanner opened from a purchase window gives the purchase window back when it closes
  useEffect(() => () => finishPurchaseScan(), []);
  const camera = useCamera(prefs.scanCamera);
  const { scanEngine } = prefs;
  const { query, status: indexStatus } = useVisualScanner(store.user.id, scanEngine !== "legacy");
  const textReady = useRef(false);
  const frame = useRef<HTMLDivElement>(null);
  const [hint, setHint] = useState("Loading text recognition");
  const [engine, setEngine] = useState<"loading" | "ready" | "failed">("loading");
  const [listOpen, setListOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [warning, setWarning] = useState("");
  const [guide, setGuide] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [focus, setFocus] = useState<{ x: number; y: number; id: number } | null>(null);
  const tracker = useRef(newTracker());
  // the outline as it was in the last read, for comparing with the pictures of the printings
  const view = useRef<Seen | null>(null);
  // the card added last with what was seen, for "Wrong card?"
  const lastScan = useRef<LastScan | null>(null);
  // the card whose picture last did not look like the card in view
  const doubted = useRef<string | null>(null);
  const [fixing, setFixing] = useState<ScanItem | null>(null);
  // the printings of a card known by name, fetched with their pictures while the scanner still looks for its set and number
  const ahead = useRef<{ id: string; options: Promise<ScanCard[]>; stop: () => void; ready: ScanCard[] | null } | null>(null);
  const guess = useRef<Guess | null>(null);
  // the reads since the card in view was first found
  const trace = useRef<{ from: number; added: number; reads: ReadTime[] } | null>(null);
  // whether the next read looks for the card's edges first; the outline alone is quicker and fits most cards
  const straighten = useRef(false);
  // reading rests while an accepted card's printing is looked up
  const resolving = useRef(false);
  // when the counted card was last seen being swapped; reads begun before that still show the old card
  const swapped = useRef(0);
  const live = useRef({ store, listOpen, settingsOpen, picker, fixing });
  live.current = { store, listOpen, settingsOpen, picker, fixing };
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      ahead.current?.stop();
    };
  }, []);
  const isPaused = useCallback(() => {
    const { listOpen: list, settingsOpen: settings, picker: choosing, fixing: wrong, store: current } = live.current;
    return document.hidden || isDialogOpen() || list || settings || !!choosing || !!wrong || !!current.cardPage || resolving.current;
  }, []);

  // the outline drawn over the preview, kept in step with the preview size
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const measure = () => setGuide(guideBox(element.clientWidth, element.clientHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    textReady.current = false;
    if (scanEngine !== "legacy") {
      setEngine("ready");
      setHint("Point the camera at a card and fill the outline");
    } else setEngine("loading");
    if (scanEngine === "visual") return;
    loadRecognizer().then(() => {
      if (!active) return;
      textReady.current = true;
      setEngine("ready");
      setHint("Point the camera at a card and fill the outline");
    }).catch((reason: unknown) => {
      if (!active) return;
      if (scanEngine === "legacy") setEngine("failed");
      setHint(`Text recognition could not start: ${message(reason)}`);
    });
    return () => { active = false; };
  }, [scanEngine]);

  /** Tells that a card was added. */
  const signal = useCallback(() => {
    const { scanVibrate, scanSounds } = live.current.store.prefs;
    if (scanVibrate) navigator.vibrate?.(60);
    if (scanSounds) beep();
  }, []);

  /** A card with the copy details read from it, or chosen in the strip and settings. */
  const rowFor = useCallback((card: ScanCard, match: ScanMatch, seen: Seen | null): ScanRow => {
    const { scanFoil, scanCondition, scanLanguage, scanProxy } = live.current.store.prefs;
    return { card, foil: finishFor(card, scanFoil || seen?.text.foil === true), condition: scanCondition, language: match.language ?? scanLanguage, proxy: scanProxy };
  }, []);

  /** The card was taken away before its printing was settled: its pictures decide, or the row says that it needs a look. */
  const leaveGuess = useCallback(() => {
    const left = guess.current;
    guess.current = null;
    if (!left || left.match.printings === 1) return;
    const { match, seen, row } = left;
    void (async () => {
      const { scanIgnorePromos, scanLanguage, scanQuick } = live.current.store.prefs;
      const language = match.language ?? scanLanguage;
      let best: ScanCard | null = null;
      try {
        const cards = rankPrintings(oneLanguage(allowedPrintings(await printingsOf(row.card), [], scanIgnorePromos), language), match.likely);
        const scores = await compareArt(seen && thumbOf(seen), cards);
        const ranked = rankPrintings(cards, match.likely, scores);
        best = clearWinner(ranked, scores) ?? (scanQuick || cards.length === 1 ? ranked[0] ?? null : null);
      } catch {
        // without a connection the printing stays a guess
      }
      const { replaceScanned } = live.current.store;
      replaceScanned(row, best ? rowFor(best, match, seen) : { ...row, open: false, check: true });
    })();
  }, [rowFor]);

  /** Takes a card back out that was put in the list by its name. */
  const dropGuess = useCallback(() => {
    if (guess.current) {
      live.current.store.replaceScanned(guess.current.row, null);
      lastScan.current = guess.current.before;
    }
    guess.current = null;
  }, []);

  /** Puts a card in the list by its name, so that the next one can follow; its printing is settled while it stays in view. */
  const guessCard = useCallback((match: ScanMatch) => {
    const card = match.card!;
    const seen = view.current;
    if (guess.current?.oracle === card.oracle_id) {
      guess.current = { ...guess.current, match, seen };
      return;
    }
    // a set filter may leave this card out, which only its printing tells
    if (live.current.store.prefs.scanSets.length || doubted.current === card.oracle_id) return;
    leaveGuess();
    const row = { ...rowFor(card, match, seen), open: true };
    guess.current = { oracle: card.oracle_id, row, match, seen, before: lastScan.current };
    lastScan.current = scanOf(card, match, seen, null);
    if (trace.current) trace.current.added = performance.now();
    live.current.store.addScanned(card, row.foil, 1, row);
    signal();
    setWarning("");
    setHint(`Added ${card.name}. Reading its set and number`);
  }, [leaveGuess, rowFor, signal]);

  /** Adds a printing to the scanned list with the copy details read from the card, or chosen in the strip and settings. */
  const accept = useCallback((card: ScanCard, match: ScanMatch, seen: Seen | null, likeness: Likeness | null = null, how = "") => {
    // the last scan is being corrected by hand
    if (live.current.fixing) return;
    ahead.current?.stop();
    ahead.current = null;
    const current = live.current.store;
    const { prefs: settings } = current;
    const row = rowFor(card, match, seen);
    const { foil } = row;
    const early = guess.current?.oracle === card.oracle_id ? guess.current : null;
    if (early) current.replaceScanned(early.row, row);
    else {
      leaveGuess();
      current.addScanned(card, foil, 1, row);
    }
    guess.current = null;
    const now = performance.now();
    const took = trace.current;
    if (took) times.push({ card: `${card.name} ${printingLabel(card)}`, by: match.by, added: Math.round((took.added || now) - took.from), settled: Math.round(now - took.from), foil: seen?.text.foil ?? null, reads: took.reads });
    if (times.length > 40) times.shift();
    trace.current = null;
    lastScan.current = scanOf(card, match, seen, likeness);
    doubted.current = null;
    if (!early) signal();
    setWarning("");
    setHint(`Added ${card.name}${foil && !settings.scanFoil ? " (foil)" : ""}${how}`);
  }, [leaveGuess, rowFor, signal]);

  /**
   * The picture is another card's: the first time the card is read again, and when the same card comes out once more the
   * person decides. Returns true when the card is to be read again.
   */
  const doubt = useCallback((card: ScanCard) => {
    if (doubted.current === card.oracle_id) return false;
    doubted.current = card.oracle_id;
    dropGuess();
    releaseCard(tracker.current);
    setHint(`This does not look like ${card.name}. Reading again`);
    return true;
  }, [dropGuess]);

  /** A card was read: check it against the set filter and its picture, then add it, or ask which printing when more than one fits. */
  const resolve = useCallback(async (match: ScanMatch) => {
    const card = match.card!;
    const { scanSets: sets, scanIgnorePromos: ignorePromos, scanQuick: quick, scanLanguage } = live.current.store.prefs;
    const language = match.language ?? scanLanguage;
    const seen = view.current;
    /** Adds the only printing that fits, unless its picture is clearly another card's. */
    const addChecked = async (only: ScanCard) => {
      const likeness = isCertain(match) || !seen ? null : await likenessOf(thumbOf(seen), only);
      if (!mounted.current) return;
      if (!looksDifferent(likeness)) {
        accept(only, match, seen, likeness);
        return;
      }
      if (doubt(only)) return;
      setHint(`Is this ${only.name}?`);
      setPicker({ name: only.name, options: [only], match, seen, doubtful: true });
    };
    if (match.by === "printing" && match.exact !== false) {
      if (sets.length && !sets.includes(card.set_code)) {
        setWarning(`Not in set: ${card.name} (${card.set_code.toUpperCase()})`);
        return;
      }
      if (!sets.length || (card.lang || "en") === language) {
        await addChecked(card);
        return;
      }
    }
    let options: ScanCard[];
    try {
      options = await ((ahead.current?.id === card.id && ahead.current.options) || printingsOf(card));
    } catch (reason) {
      leaveGuess();
      setWarning(`Could not load printings: ${message(reason)}`);
      return;
    }
    if (match.by === "printing") {
      options = options.filter((option) => option.set_code === card.set_code && (match.exact === false || option.collector_number === card.collector_number));
    }
    const allowed = oneLanguage(allowedPrintings(options, sets, ignorePromos, language), language);
    if (!allowed.length) {
      dropGuess();
      const inSet = allowedPrintings(options, sets, ignorePromos);
      setWarning(inSet.length && sets.length ? `No ${language.toUpperCase()} printing in selected set: ${card.name}` : `Not in set: ${card.name}`);
      return;
    }
    if (allowed.length === 1) {
      await addChecked(allowed[0]!);
      return;
    }
    // the likeliest printing goes first: those that fit the text read, then those that look most like the card
    const first = rankPrintings(allowed, match.likely);
    setHint(`Comparing pictures of ${card.name}`);
    const scores = await compareArt(seen && thumbOf(seen), first);
    const ranked = rankPrintings(first, match.likely, scores);
    if (!mounted.current) return;
    const best = scores.get(ranked[0]!.id) ?? null;
    // no printing of this card looks like the card in view: the name was probably misread
    const strange = scores.size === ranked.length && [...scores.values()].every(looksDifferent);
    if (strange && doubt(card)) return;
    const clear = clearWinner(ranked, scores);
    if (!strange && (quick || clear)) {
      accept(ranked[0]!, match, seen, best, clear ? `, ${ranked[0]!.set_code.toUpperCase()} by its picture` : "");
      return;
    }
    setHint(`Choose the printing of ${card.name}`);
    setPicker({ name: card.name, options: ranked, match, seen, doubtful: strange });
  }, [accept, doubt, dropGuess, leaveGuess]);

  /** Keeps what the scanner saw of a scan on this device. */
  const keepScan = useCallback(async (scan: LastScan, added: ScanCard, right: ScanCard | null, foil?: boolean) => {
    const blob = scan.seen?.still ? await new Promise<Blob | null>((done) => scan.seen!.still!.toBlob(done, "image/jpeg", 0.85)) : null;
    const miss = missOf(live.current.store.user.id, { ...scan.evidence, picture: blob && await blob.arrayBuffer() }, added, right, foil);
    // storage can be full or blocked; the correction itself is done, and the scan can still be saved as a file
    await keepMiss(miss).catch(() => undefined);
    return miss;
  }, []);

  /** Puts the right card in place of one copy of a wrong scan (or takes that copy out), and keeps what the scanner saw. */
  const correct = useCallback(async (item: ScanItem, card: ScanCard | null, foil = item.foil) => {
    setFixing(null);
    setWarning("");
    const { store: current } = live.current;
    const scan = lastScan.current?.card.id === item.card.id ? lastScan.current : null;
    // a printing without the row's finish gets the one it has
    const right = card && finishFor(card, foil);
    current.replaceScanned(item, card && { card, foil: right!, condition: item.condition, language: item.language, proxy: item.proxy });
    setHint(card ? `Changed to ${card.name} (${printingLabel(card)}${right ? ", foil" : ""})` : `Removed ${item.card.name}`);
    if (!scan || (card?.id === item.card.id && right === item.foil)) return;
    lastScan.current = null;
    await keepScan(scan, item.card, card, right ?? undefined);
  }, [keepScan]);

  /** Saves the scan being corrected, with the others kept, as a file. */
  const saveScan = useCallback(async (item: ScanItem) => {
    const { store: current } = live.current;
    try {
      const scan = lastScan.current?.card.id === item.card.id ? lastScan.current : null;
      const miss = scan && await keepScan(scan, item.card, null);
      setWarning("");
      setHint(await saveScans(current, miss) ? "Scan saved" : "The scan was not saved: no place was chosen");
    } catch (reason) {
      setWarning(`Could not save the scan: ${message(reason)}`);
    }
  }, [keepScan]);

  /** Asks for the printings of a card and their pictures, before it is certain that they are needed. */
  const lookAhead = useCallback((card: ScanCard) => {
    if (ahead.current?.id === card.id) return;
    ahead.current?.stop();
    const options = printingsOf(card);
    let stopped = false;
    let stopPictures = () => {};
    const entry: NonNullable<typeof ahead.current> = { id: card.id, options, stop: () => { stopped = true; stopPictures(); }, ready: null };
    ahead.current = entry;
    options.then((all) => {
      const { scanSets, scanIgnorePromos, scanLanguage } = live.current.store.prefs;
      if (stopped) return undefined;
      const cards = oneLanguage(allowedPrintings(all, scanSets, scanIgnorePromos, scanLanguage), scanLanguage);
      const pictures = fetchAhead(cards);
      stopPictures = pictures.stop;
      return pictures.ready.then((ready) => { if (ready) entry.ready = cards; });
    }).catch(() => {
      // asked for again when the card is accepted
      if (ahead.current === entry) ahead.current = null;
    });
  }, []);

  /** A card known by name needs no further reads for its set and number when one of its pictures already clearly wins. */
  const decideByPicture = useCallback(async (match: ScanMatch) => {
    const seen = view.current;
    const entry = ahead.current;
    const cards = entry?.id === match.card!.id && !match.language ? entry.ready : null;
    if (!seen || !cards || cards.length < 2 || tracker.current.evidence?.printings.size) return;
    const scores = await compareArt(thumbOf(seen), cards);
    const winner = clearWinner(rankPrintings(cards, [], scores), scores);
    if (!winner || !mounted.current) return;
    holdCard(tracker.current, match.card!.oracle_id);
    accept(winner, match, seen, scores.get(winner.id), `, ${winner.set_code.toUpperCase()} by its picture`);
  }, [accept]);

  const handle = useCallback((match: ScanMatch | null) => {
    const step = track(tracker.current, match, performance.now());
    if (step.kind === "searching") {
      leaveGuess();
      setHint("Point the camera at a card and fill the outline");
    } else if (step.kind === "reading") {
      // a name read without a single mistake is enough, any other needs a second read
      if (match?.card && (match.score === 1 || (step.waiting && match.score >= 0.85))) guessCard(match);
      if (!guess.current) setHint(step.waiting ? `Reading the set and number of ${step.name}` : `Reading ${step.name}`);
      if (match?.card && match.by === "name" && match.score >= 0.85) {
        lookAhead(match.card);
        if (step.waiting) {
          resolving.current = true;
          void decideByPicture(match).finally(() => { resolving.current = false; });
        }
      }
      // a printing that needs a second read is checked against its picture after it
      else if (match?.card && match.by === "printing" && match.exact !== false) fetchAhead([match.card]);
    }
    else if (step.kind === "accept") {
      resolving.current = true;
      void resolve(step.match).finally(() => { resolving.current = false; });
    }
  }, [decideByPicture, guessCard, leaveGuess, lookAhead, resolve]);

  // the scanning loop: about twice a second while the camera and text recognition are ready, and without rests while a card is being read
  useEffect(() => {
    if (engine !== "ready") return;
    let stopped = false;
    let lastHit: string | undefined;
    let lastHitAt = 0;
    let cached: { id: string; options: ScanCard[] } | undefined;
    let lastSight: Float32Array | null = null;
    void (async () => {
      while (!stopped) {
        const started = performance.now();
        const element = camera.video.current;
        const box = frame.current;
        const paused = isPaused();
        const testing = !!window.__manaVaultScanText;
        if (!paused && box && element && (testing || (camera.ready && element.videoWidth))) {
          try {
            const card = guideInVideo(element.videoWidth || 1, element.videoHeight || 1, box.clientWidth || 1, box.clientHeight || 1);
            // after a read that finds no card, the next read tries wider areas, then a smaller card in the middle
            const modes = ["card", "wide", "small"] as const;
            const look = element.videoWidth ? lookAt(element, card) : { still: null, outline: card, card };
            // a card that was just put down is read from the outline first, wherever the search on the empty table was
            const sight = tracker.current.misses && look.still ? grayView(look.still, look.outline) : null;
            if (sight && lastSight && likeness(sight, lastSight) < SAME_VIEW) {
              tracker.current.mode = 0;
              straighten.current = false;
            }
            lastSight = sight;
            const mode = modes[tracker.current.mode]!;
            const tilted = straighten.current ? cornersOf(look) : null;
            const prepared = performance.now();
            const visual = scanEngine !== "legacy" && !testing && query.current;
            if (scanEngine === "visual" && !visual) {
              await sleep(300);
              continue;
            }
            // Sample once, then let the worker search while OCR reads the same presentation.
            let pending: Promise<VisualHit | null> = Promise.resolve(null);
            if (visual && look.still) {
              try {
                pending = visual(sample(look.still, tiltedCard(look.still, look.outline) ?? quadOf(look.outline)));
              } catch { /* Hybrid still has text. */ }
            }
            let text: ReadText | null = null;
            let match: ScanMatch | null = null;
            let read = prepared;
            try {
              if (scanEngine !== "visual" && textReady.current) {
                text = await readCard(element, card, tilted ? "card" : mode, tilted);
                read = performance.now();
                if (text && (text.lines.length || text.info.trim())) match = await matchText(text.lines, text.info);
              }
            } catch (error) {
              if (!visual) throw error;
            }
            const hit = await pending;
            if (stopped || started <= swapped.current || isPaused()) {
              lastHit = undefined;
              await sleep(80);
              continue;
            }
            const choice = decide(hit, match?.card ? { oracle: match.card.oracle_id, id: match.card.id, exact: isCertain(match), score: match.score } : null);
            const repeated = hit && lastHit === hit.id && started - lastHitAt < 1800 && lastHitAt > swapped.current;
            lastHitAt = started;
            lastHit = hit?.id;
            if (choice === "retry") {
              lastHit = undefined;
              handle(null);
              setHint("Picture and text disagree. Hold the card steady.");
              await sleep(180);
              continue;
            }
            if (hit && choice !== "legacy") {
              const state = tracker.current;
              if (state.held === hit.oracle) {
                state.misses = 0;
                await sleep(180);
                continue;
              }
              if (!repeated) {
                setHint("Checking the card picture");
                await sleep(80);
                continue;
              }
              if (cached?.id !== hit.id) {
                const options = await request<ScanCard[]>("/api/cards/" + hit.id + "/printings").catch(() => []);
                cached = options.length ? { id: hit.id, options } : undefined;
              }
              if (stopped || started <= swapped.current || isPaused()) {
                lastHit = undefined;
                await sleep(80);
                continue;
              }
              const before = look.still && grayView(look.still, look.outline);
              const after = grayView(element, card);
              if (before && after && likeness(before, after) < SAME_VIEW) {
                lastHit = undefined;
                await sleep(80);
                continue;
              }
              const settings = live.current.store.prefs;
              const options = allowedPrintings(cached?.options ?? [], settings.scanSets, settings.scanIgnorePromos, settings.scanLanguage)
                .filter(c => c.oracle_id === hit.oracle && (c.lang || "en") === settings.scanLanguage);
              const winner = options.find(c => c.id === hit.id);
              if (winner) {
                match = { card: winner, score: hit.score, by: "printing", read: text?.lines.join(" ") ?? "",
                  exact: true, sure: true, language: winner.lang };
                text ??= { lines: [], info: "" };
                if (choice === "review") {
                  const seen = { ...look, tilted, text, time: { picture: Math.round(performance.now() - started), text: 0, match: 0 } };
                  holdCard(state, hit.oracle);
                  setHint("Confirm the printing of " + winner.name);
                  setPicker({ name: winner.name, match, seen, options: [winner, ...options.filter(c => c !== winner)] });
                  await sleep(180);
                  continue;
                }
              } else if (scanEngine === "visual") {
                handle(null);
                setHint("Check the card catalog, language and set filters.");
                await sleep(250);
                continue;
              }
            }
            if (!stopped && started > swapped.current) {
              const picture = text?.pictureTime ?? 0;
              const time = { picture: Math.round(prepared - started) + picture, text: Math.round(read - prepared) - picture, match: Math.round(performance.now() - read) };
              if (match?.card && text) {
                view.current = { ...look, tilted, text, time };
                if (tracker.current.held !== match.card.oracle_id) trace.current ??= { from: started, added: 0, reads: [] };
              }
              trace.current?.reads.push(time);
              if (tracker.current.misses > 1) trace.current = null;
              handle(match);
              // a card found stays with the way it was found; otherwise the edges are looked for in every second read
              if (!match?.card || (match.by !== "printing" && !tracker.current.held)) straighten.current = !straighten.current;
            }
          } catch (reason) {
            if (!stopped) setHint(`Scanning stopped for a moment: ${message(reason)}`);
          }
        }
        await sleep(tracker.current.evidence ? 30 : Math.max(100, 400 - (performance.now() - started)));
      }
    })();
    return () => { stopped = true; };
  }, [engine, camera.ready, camera.video, handle, isPaused, query, scanEngine]);

  // while a counted card stays in view, a few times a second: a hand or another card in the way means that it is being
  // swapped, so that the next copy of the same card counts without first showing an empty table
  useEffect(() => {
    if (engine !== "ready" || !camera.ready) return;
    const watch = new SwapWatch();
    let held: string | null = null;
    const timer = window.setInterval(() => {
      const element = camera.video.current;
      const box = frame.current;
      const state = tracker.current;
      if (state.held !== held || isPaused()) {
        // after a pause the camera may point elsewhere, so the counted card's picture is taken again
        watch.reset();
        held = state.held;
      }
      if (!held || isPaused() || !element?.videoWidth || !box) return;
      const sample = grayView(element, guideInVideo(element.videoWidth, element.videoHeight, box.clientWidth || 1, box.clientHeight || 1));
      if (sample && watch.sample(sample)) {
        releaseCard(state);
        swapped.current = performance.now();
        held = null;
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [engine, camera.ready, camera.video, isPaused]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || isDialogOpen()) return;
      if (live.current.fixing) setFixing(null);
      else if (live.current.picker) setPicker(null);
      else if (live.current.settingsOpen) setSettingsOpen(false);
      else if (!phone && !live.current.store.contextMenu) onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [phone, onClose]);

  const tapFocus = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button, .scanpicker, .scansettings")) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    setFocus({ x, y, id: Date.now() });
    void camera.focusAt(x / rect.width, y / rect.height);
  };

  const filters = prefs.scanSets.length + (prefs.scanIgnorePromos ? 1 : 0);
  // the active opening (0.18.0): scanned cards added to its collection are tied to it
  const opening = useActiveOpening();
  const status = camera.status || camera.note || warning || (scanEngine === "visual" && !query.current ? indexStatus : hint);
  const count = scanCount(store.scanItems);
  const last = store.scanItems[0] ?? null;
  const total = useMemo(() => store.scanItems.reduce((sum, item) => sum + (item.proxy ? 0 : (priceOf({
    price_usd: item.card.price_usd ?? null, price_usd_foil: item.card.price_usd_foil ?? null, price_usd_etched: item.card.price_usd_etched ?? null,
  }, finishCode(item), prefs.currency) ?? 0) * item.quantity), 0), [store.scanItems, prefs.currency]);

  const camview = (
    <div className="scancam" ref={frame} onPointerUp={tapFocus}>
      <video ref={camera.video} autoPlay playsInline muted aria-label="Live camera preview" />
      {guide && <div className="scanguide" aria-hidden="true" style={{ left: guide.x, top: guide.y, width: guide.width, height: guide.height }}><i /><i /><i /><i /></div>}
      {focus && <div className="scanfocus" key={focus.id} style={{ left: focus.x - 30, top: focus.y - 30 }} aria-hidden="true" />}
      <p className={warning && !camera.status ? "scanstatus warn" : "scanstatus"} role="status">{status}</p>
      {prefs.scanShowTotal && <p className="scantotal">{money(total, prefs.currency)}</p>}
      {opening && (
        <p className="scanopening" role="note">Scanning into: {opening.name}{packLabel(opening) ? ` (${packLabel(opening)})` : ""}
          {opening.hasNext && <button type="button" className="btn small" onClick={(event) => { event.stopPropagation(); void goNextPack(store); }}>Next pack</button>}
          <button type="button" className="btn small" onClick={(event) => { event.stopPropagation(); changeCollectionDialog(store, opening, () => window.dispatchEvent(new Event(PURCHASES_CHANGED))); }}>Change collection...</button></p>
      )}
      <div className="scanrail">
        <div className="scantools">
          {phone && (
            <button type="button" className="scantool" aria-label="Scanned list" title="Scanned list" onClick={() => setListOpen(true)}>
              <Icon name="listin" />{count > 0 && <span className="cbadge">{count}</span>}
            </button>
          )}
          <button type="button" className={camera.torch ? "scantool on" : "scantool"} aria-label="Flashlight" title="Flashlight"
            aria-pressed={camera.torch} disabled={!camera.ready} onClick={() => void camera.toggleTorch()}>
            <Icon name="torch" />
          </button>
          <button type="button" className="scantool" aria-label="Scanner settings" title="Scanner settings" onClick={() => setSettingsOpen(true)}>
            <Icon name="gear" />{filters > 0 && <span className="cbadge">{filters}</span>}
          </button>
        </div>
        {prefs.scanSets.map((code) => (
          <button key={code} type="button" className="scanlock" title={`Only cards from ${code.toUpperCase()}`} onClick={() => setSettingsOpen(true)}>
            {code.toUpperCase()} <span aria-hidden="true">🔒</span>
          </button>
        ))}
        {prefs.scanProxy && <span className="scanlock proxy">PROXY</span>}
      </div>
      {picker && <PrintingPicker picker={picker} onPick={(card) => { setPicker(null); accept(card, picker.match, picker.seen); }} onClose={() => { setPicker(null); dropGuess(); doubted.current = null; setHint("Point the camera at a card and fill the outline"); }} />}
      {fixing && <WrongCard item={fixing} seen={lastScan.current?.card.id === fixing.card.id ? lastScan.current.seen : null}
        onPick={(card, foil) => void correct(fixing, card, foil)} onSave={() => void saveScan(fixing)} onClose={() => setFixing(null)} />}
      {settingsOpen && <ScanSettings onClose={() => setSettingsOpen(false)} />}
    </div>
  );

  const strip = (
    <>
      {last && <LastCard item={last} onWrong={() => {
        // what is still being settled is now decided by hand
        if (guess.current) {
          holdCard(tracker.current, guess.current.oracle);
          store.replaceScanned(guess.current.row, { ...guess.current.row, open: false, check: true });
        }
        guess.current = null;
        setPicker(null); setSettingsOpen(false); setFixing(last.open ? { ...last, open: false, check: true } : last); }} />}
      <NextStrip />
    </>
  );

  if (phone) {
    return (
      <div className="scanphone">
        {camview}
        {strip}
        {listOpen && (
          <div className="sheetwrap" onMouseDown={(event) => { if (event.target === event.currentTarget) setListOpen(false); }}>
            <section className="sheet scansheet" role="dialog" aria-modal="true" aria-label="Scanned list">
              <ScanList onClose={() => setListOpen(false)} />
            </section>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="scanner-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="scanwin" role="dialog" aria-modal="true" aria-labelledby="scanner-title">
        <div className="dlghead scanhead"><span id="scanner-title">Scan cards</span><button type="button" className="btn small" onClick={onClose}>Close</button></div>
        <div className="scanbody">
          <div className="scanleft">{camview}{strip}</div>
          <div className="scanright"><ScanList /></div>
        </div>
      </section>
    </div>
  );
}

/** Which printing a scan is: a row of card pictures over the lower half of the camera. */
function PrintingPicker({ picker, onPick, onClose }: { picker: Picker; onPick: (card: ScanCard) => void; onClose: () => void }) {
  const [filter, setFilter] = useState("");
  const words = filter.trim().toLowerCase();
  const shown = picker.options.filter((card) => !words || `${card.set_name} ${card.set_code}`.toLowerCase().includes(words));
  return (
    <div className="scanpicker" role="dialog" aria-label={`Choose the printing of ${picker.name}`}>
      {picker.doubtful && <p className="note scandoubt">The card in view does not look like {picker.name}. Choose <b>Skip</b> if it is another card.</p>}
      <div className="scanpickhead">
        <input className="search" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Filter sets" aria-label="Filter sets" />
        <button type="button" className="btn small" onClick={onClose} aria-label="Skip this card">Skip</button>
      </div>
      <PrintingRow cards={shown} onPick={onPick} empty="No set matches" />
    </div>
  );
}

function PrintingRow({ cards, onPick, empty, current }: { cards: ScanCard[]; onPick: (card: ScanCard) => void; empty: string; current?: string }) {
  return (
    <div className="scanpickrow">
      {cards.map((card) => (
        <button key={card.id} type="button" className={card.id === current ? "scanpick on" : "scanpick"} onClick={() => onPick(card)} aria-label={`${card.set_name} ${card.set_code.toUpperCase()} ${card.collector_number}`}>
          {card.image_url ? <img src={card.image_url} alt="" /> : <span className="scanpickname">{card.name}</span>}
          <span className="scanpicklabel">{card.id === current ? "Added: " : ""}{card.set_name} ({card.set_code.toUpperCase()}) #{card.collector_number}</span>
        </button>
      ))}
      {!cards.length && <p className="note">{empty}</p>}
    </div>
  );
}

/** Corrects the last scan: another printing of the card, another card by name, or no card at all. */
function WrongCard({ item, seen, onPick, onSave, onClose }: {
  item: ScanItem; seen: Seen | null; onPick: (card: ScanCard | null, foil?: boolean) => void; onSave: () => void; onClose: () => void;
}) {
  const store = useApp();
  const [name, setName] = useState(item.card.name);
  const [cards, setCards] = useState<ScanCard[] | null>(null);
  const [failed, setFailed] = useState("");
  const [photo] = useState(() => seen?.still?.toDataURL("image/jpeg", 0.7) ?? null);
  const [thumb] = useState(() => seen && thumbOf(seen));
  const language = item.language ?? store.prefs.scanLanguage;
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const same = name.trim() === item.card.name;
        const card = same ? item.card : name.trim().length >= 2 ? (await matchText([name.trim()], "")).card : null;
        const all = card ? await printingsOf(card) : [];
        if (!active) return;
        setFailed("");
        const options = oneLanguage(all, language);
        setCards(options);
        const scores = await compareArt(thumb, options);
        if (active && scores.size) setCards(rankPrintings(options, [], scores));
      } catch (reason) {
        if (!active) return;
        setCards([]);
        setFailed(`Could not load printings: ${message(reason)}`);
      }
    }, name === item.card.name ? 0 : 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [name, item, thumb, language]);
  return (
    <div className="scanpicker" role="dialog" aria-label="Wrong card">
      <div className="scanpickhead">
        {photo && <img className="scanphoto" src={photo} alt="The card as the camera saw it" />}
        <Suggest className="search" mode="name" value={name} onValue={setName} placeholder="Name of the card" aria-label="Name of the card" maxLength={120} />
        <button type="button" className="btn small" onClick={onClose}>Cancel</button>
      </div>
      {cards ? <PrintingRow cards={cards} onPick={onPick} empty={failed || "No card name is close to this"} current={item.card.id} /> : <p className="note scandoubt">Loading printings</p>}
      <div className="scanpickfoot">
        <button type="button" className="btn small" onClick={onSave}>Save scan as file</button>
        {hasFinish(item.card, !item.foil) && <button type="button" className="btn small" onClick={() => onPick(item.card, !item.foil)}>{item.foil ? "Change to regular" : "Change to foil"}</button>}
        <button type="button" className="btn small" onClick={() => onPick(null)}>Remove this scan</button>
      </div>
    </div>
  );
}

/** Saves the wrong scans kept on this device as one file. The app asks where to put it. */
async function saveScans(store: Store, latest: ScanMiss | null = null): Promise<boolean> {
  const kept = await listMisses(store.user.id).catch((): ScanMiss[] => []);
  // the latest one is saved also when this device could not keep it
  if (latest && !kept.some((miss) => miss.at === latest.at)) kept.push(latest);
  const file = await missesFile(kept, APP_VERSION, times);
  const name = `kartotek-wrong-scans-${new Date().toISOString().slice(0, 10)}.zip`;
  if (isApp()) return saveBlobAs(name, file);
  downloadBlob(name, file);
  return true;
}

/** The wrong scans kept on this device: how many, saving them as one file, and deleting them. */
function WrongScans() {
  const store = useApp();
  const user = store.user.id;
  const [misses, setMisses] = useState<ScanMiss[]>([]);
  const [saved, setSaved] = useState("");
  useEffect(() => { listMisses(user).then(setMisses).catch(() => undefined); }, [user]);
  const save = async () => {
    try {
      setSaved(await saveScans(store) ? "Saved." : "Not saved: no place was chosen.");
    } catch (reason) {
      setSaved(`Could not save the file: ${message(reason)}`);
    }
  };
  const remove = async () => {
    try {
      await clearMisses(user);
      setMisses([]);
    } catch (reason) {
      store.fail(reason, "Could not delete the wrong scans.");
    }
  };
  return (
    <>
      <h4>Wrong scans</h4>
      <p className="note scanmisses">{misses.length ? `${misses.length} kept on this device, with the camera pictures.` : "None kept. Scans you correct with Wrong card? are kept on this device."}</p>
      <div className="scanmissrow">
        <button type="button" className="btn small" disabled={!misses.length && !times.length} onClick={() => void save()}>Save as file</button>
        <button type="button" className="btn small" disabled={!misses.length} onClick={() => void remove()}>Delete</button>
      </div>
      {saved && <p className="note" role="status">{saved}</p>}
    </>
  );
}

/** Scanner settings: how scans are matched, what is added, and what the camera screen shows. */
function ScanSettingRows() {
  const store = useApp();
  const { prefs } = store;
  const [query, setQuery] = useState("");
  const [sets, setSets] = useState<SetInfo[]>([]);
  useEffect(() => {
    if (!query.trim()) {
      setSets([]);
      return;
    }
    const timer = window.setTimeout(() => {
      request<SetInfo[]>(`/api/sets?q=${encodeURIComponent(query.trim())}`).then(setSets).catch(() => setSets([]));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);
  const check = (key: "scanQuick" | "scanSounds" | "scanVibrate" | "scanProxy" | "scanIgnorePromos" | "scanFoil" | "scanShowTotal" | "scanShowOwned", label: string) => (
    <label className="scancheck"><input type="checkbox" checked={prefs[key]} onChange={(event) => store.setPrefs({ [key]: event.target.checked })} /><span>{label}</span></label>
  );
  return (
    <>
      {check("scanQuick", "Quick mode (picks the most likely printing)")}
      {check("scanSounds", "Play sounds")}
      {check("scanVibrate", "Vibrate")}
      {check("scanProxy", "Mark as proxy")}
      <label className="scanselect">Camera
        <Picker label="Camera" value={prefs.scanCamera} onChange={(value) => store.setPrefs({ scanCamera: value === "user" ? "user" : "environment" })}
          options={choices([["environment", "Back camera"], ["user", "Front camera"]])} />
      </label>
      <h4>Filters</h4>
      <input className="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Set" aria-label="Find a set" />
      {sets.length > 0 && (
        <div className="scansetlist">
          {sets.slice(0, 30).map((set) => (
            <button key={set.code} type="button" className="pmrow" onClick={() => {
              if (!prefs.scanSets.includes(set.code)) store.setPrefs({ scanSets: [...prefs.scanSets, set.code] });
              setQuery("");
            }}><SetIcon code={set.code} />{set.name} <span className="badge">{set.code.toUpperCase()}</span></button>
          ))}
        </div>
      )}
      <div className="chips">
        {prefs.scanSets.map((code) => (
          <span className="chip" key={code}>{code.toUpperCase()}
            <button type="button" aria-label={`Remove ${code.toUpperCase()}`} onClick={() => store.setPrefs({ scanSets: prefs.scanSets.filter((item) => item !== code) })}>×</button></span>
        ))}
      </div>
      {check("scanIgnorePromos", "Ignore promos")}
      {check("scanFoil", "Prefer foil if possible")}
      <h4>On screen</h4>
      {check("scanShowTotal", "Display total value")}
      {check("scanShowOwned", "Display copies in collection")}
    </>
  );
}

function ScanSettings({ onClose }: { onClose: () => void }) {
  return (
    <div className="scansettings" role="dialog" aria-label="Scanner settings">
      <div className="scanpickhead"><b>Settings</b><button type="button" className="btn small" onClick={onClose}>Done</button></div>
      <div className="scansetbody">
        <ScanSettingRows />
        <WrongScans />
      </div>
    </div>
  );
}

/** The finish, condition and language the next scans get, and +1 for the last card. */
function NextStrip() {
  const store = useApp();
  const { prefs } = store;
  const last = store.scanItems[0] ?? null;
  return (
    <div className="scanstrip" role="group" aria-label="Next scans">
      <button type="button" className={prefs.scanFoil ? "on" : ""} aria-pressed={prefs.scanFoil} title="Regular or foil for the next scans"
        onClick={() => store.setPrefs({ scanFoil: !prefs.scanFoil })}>{prefs.scanFoil ? "Foil" : "Regular"}</button>
      <Picker label="Condition for the next scans" value={prefs.scanCondition} onChange={(value) => store.setPrefs({ scanCondition: value })}
        options={CONDITIONS.map(([code, name]) => ({ value: code, label: code, detail: name }))} />
      <Picker label="Language for the next scans" value={prefs.scanLanguage} onChange={(value) => store.setPrefs({ scanLanguage: value })}
        options={LANGUAGES.map(([code, name]) => ({ value: code, label: code.toUpperCase(), detail: name }))} />
      <button type="button" disabled={!last} title="Add another copy of the last card" onClick={() => last && store.updateScanItem(last.key, { quantity: last.quantity + 1 })}>+1</button>
    </div>
  );
}

/** Opens the edit dialog for a scanned row: quantity, finish, printing, condition, language and proxy. */
async function editItem(store: Store, item: ScanItem) {
  let printings: ScanCard[] = [item.card];
  try {
    printings = await request<ScanCard[]>(`/api/cards/${encodeURIComponent(item.card.id)}/printings`);
  } catch (reason) {
    store.fail(reason, "Could not load the printings of this card.");
  }
  dialog(`Edit ${item.card.name}`, [
    ["quantity", "Quantity", String(item.quantity), "number"],
    ["finish", "Finish", item.foil ? "foil" : "regular", "select", [["regular", "Regular"], ["foil", "Foil"]]],
    ["printing", "Printing", item.card.id, "select", printings.map((card): [string, string] => [card.id, `${card.set_name} (${printingLabel(card)})${card.released_at ? `, ${card.released_at.slice(0, 4)}` : ""}`])],
    ["condition", "Condition", item.condition ?? "NM", "select", CONDITIONS],
    ["language", "Language", item.language ?? "en", "select", LANGUAGES],
    ["proxy", "Proxy", !!item.proxy, "check"],
  ], (values) => {
    const quantity = Number(values.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
      store.flash("Enter a quantity from 1 to 999", "err");
      return false;
    }
    const card = printings.find((option) => option.id === values.printing) ?? item.card;
    const foil = values.finish === "foil";
    if (!hasFinish(card, foil)) {
      store.flash(`${printingLabel(card)} is not printed in ${foil ? "foil" : "a regular finish"}`, "err");
      return false;
    }
    store.updateScanItem(item.key, { quantity, card, foil, condition: String(values.condition), language: String(values.language), proxy: values.proxy === true, check: false, open: false });
  }, "Save");
}

function LastCard({ item, onWrong }: { item: ScanItem; onWrong: () => void }) {
  const store = useApp();
  const [owned, setOwned] = useState<number | null>(null);
  const show = store.prefs.scanShowOwned;
  useEffect(() => {
    if (!show) return;
    let active = true;
    request<CardDetail>(`/api/cards/${encodeURIComponent(item.card.id)}`).then((detail) => { if (active) setOwned(detail.owned.allPrintings); }).catch(() => setOwned(null));
    return () => { active = false; };
  }, [show, item.card.id, store.collections]);
  return (
    <div className="scanlast">
      <button type="button" className="scanlastcard" onClick={() => store.setCardPage(item.card.id)} aria-label={`Open ${item.card.name}`}>
        {item.card.image_url ? <img className="thumb-img" src={item.card.image_url} alt="" /> : <span className="thumb-img none">No image</span>}
        <span className="scanlastname"><b>{item.quantity}x {item.card.name}</b><span>{item.card.set_name} {printingLabel(item.card)}
          {item.foil ? " Foil" : ""}{item.language && item.language !== "en" ? ` ${item.language.toUpperCase()}` : ""}{item.proxy ? " Proxy" : ""}{item.check ? " Check printing" : ""}{show && owned !== null ? `, ${owned} in collection` : ""}</span></span>
      </button>
      <button type="button" className="btn small scanedit" onClick={onWrong}>Wrong card?</button>
      <button type="button" className="btn small scanedit" aria-label={`Edit ${item.card.name}`} title="Edit" onClick={() => void editItem(store, item)}><Icon name="rename" /></button>
    </div>
  );
}

function ScanList({ onClose }: { onClose?: () => void }) {
  const store = useApp();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  const items = store.scanItems;
  const count = scanCount(items);

  // keeps the "minutes ago" times current
  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const addByName = async (event: FormEvent) => {
    event.preventDefault();
    const text = name.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      const match = await matchText([text], "");
      if (!match.card) {
        store.flash(`No card name is close to "${text}"`, "err");
        return;
      }
      store.addScanned(match.card, finishFor(match.card, store.prefs.scanFoil), 1,
        { condition: store.prefs.scanCondition, language: store.prefs.scanLanguage, proxy: store.prefs.scanProxy });
      store.flash(`${match.card.name} added to the scanned list`);
      setName("");
    } catch (reason) {
      store.fail(reason, "Could not look up that name.");
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    if (!items.length) return;
    if (await confirmDialog("Clear scanned list", `Remove all ${count} scanned card${count === 1 ? "" : "s"} from the list?`, "Clear")) {
      store.clearScanItems();
      store.flash("Scanned list cleared");
    }
  };

  return (
    <div className="scanlist">
      <div className="scanlisthead">
        <b>{count} card{count === 1 ? "" : "s"} scanned</b>
        {onClose && <button type="button" className="btn" onClick={onClose}>Close</button>}
      </div>
      <form className="scanadd" onSubmit={(event) => void addByName(event)}>
        <Suggest className="search" mode="name" value={name} onValue={setName} placeholder="Add a card by name" aria-label="Add a card by name" maxLength={120} />
        <button type="submit" className="btn" aria-label="Add by name" title="Add by name" disabled={busy || !name.trim()}><b>+</b></button>
      </form>
      <div className="scanrows">
        {!items.length && <p className="note scanempty">No cards scanned</p>}
        {items.map((item) => (
          <div className="row scanrow" key={item.key} data-key={item.key} onClick={() => store.setCardPage(item.card.id)}>
            {item.card.image_url ? <img className="thumb-img" src={item.card.image_url} alt="" /> : <span className="thumb-img none">No image</span>}
            <div className="scanrowtext">
              <b>{item.quantity}x {item.card.name}</b>
              <span>{item.card.set_name} {printingLabel(item.card)} {item.foil ? <span className="badge foil">Foil</span> : <span className="badge">Regular</span>}
                {item.check && <span className="badge" title="Its set and number could not be read">Check printing</span>}
                {item.condition && item.condition !== "NM" && <span className="badge">{item.condition}</span>}
                {item.language && item.language !== "en" && <span className="badge">{item.language.toUpperCase()}</span>}
                {item.proxy && <span className="badge proxy">PROXY</span>}</span>
              <span className="muted">{timeAgo(item.at)}</span>
            </div>
            <button type="button" className="btn small" aria-label={`Edit ${item.card.name}`} title="Edit" onClick={(event) => { event.stopPropagation(); void editItem(store, item); }}><Icon name="rename" /></button>
            <button type="button" className="btn small" aria-label={`Remove ${item.card.name}`} title="Remove" onClick={(event) => { event.stopPropagation(); store.removeScanItem(item.key); }}><Icon name="del" /></button>
          </div>
        ))}
      </div>
      <div className="scanlistfoot">
        <button type="button" className="btn" onClick={() => void clear()} disabled={!items.length}><Icon name="clear" /> Clear</button>
        <button type="button" className="btn primary" onClick={() => addToWindow(store, items, onClose)} disabled={!items.length}>Add to...</button>
      </div>
    </div>
  );
}

const NEW_COLLECTION = "new-collection";
const PURCHASE = "purchase:this";
const NEW_DECK = "new-deck";
const DECK_COLLECTION = "deck-collection";

/**
 * Where the scanned cards go: a collection or a deck, or a new one of either. A deck also asks which collection
 * receives the copies, filled in with the one used for that deck last time.
 */
function AddToWindow({ items, done }: { items: ScanItem[]; done: () => void }) {
  const store = useApp();
  const collections = (store.collections ?? []).filter((item) => item.kind === "collection" || items.every((scan) => !scan.proxy));
  const owned = collections.filter((item) => item.kind === "collection");
  // an active opening (0.18.0) fills in its collection, so scanned pulls are tied to it
  const opening = currentOpening();
  const openingCollection = opening?.collectionId && collections.some((item) => item.id === opening.collectionId) ? opening.collectionId : null;
  const preferred = openingCollection ?? collections.find((item) => item.id === store.prefs.targetCollection)?.id ?? collections[0]?.id ?? NEW_COLLECTION;
  // the collection or deck selected last is filled in
  const forPurchase = scanningForPurchase();
  const [target, setTarget] = useState(forPurchase ? PURCHASE : openingCollection ? `collection:${openingCollection}` : store.prefs.addTo === "deck" && store.deck ? `deck:${store.deck.id}` : `collection:${preferred}`);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [kind, id] = target.split(":") as ["collection" | "deck", string];
  const deck = kind === "deck" ? store.decks.find((item) => item.id === id) ?? null : null;
  const deckName = deck?.name ?? name.trim();
  const remembered = deck?.collection_id && owned.some((item) => item.id === deck.collection_id) ? deck.collection_id : null;
  const [receiver, setReceiver] = useState<string>(remembered ?? DECK_COLLECTION);
  useEffect(() => { setReceiver(remembered ?? DECK_COLLECTION); }, [remembered, target]);
  const count = scanCount(items);

  const run = async () => {
    if (busy) return;
    if (target === PURCHASE) {
      closeDialog();
      deliverPurchaseScan(store, items);
      done();
      return;
    }
    setBusy(true);
    try {
      let destination: ScanDestination;
      if (kind === "collection") {
        let collectionId = id;
        if (id === NEW_COLLECTION) {
          if (!name.trim()) return store.flash("Enter a name for the new collection", "err");
          collectionId = (await store.createCollection({ name: name.trim(), description: "", completion: "none", finish: "any", kind: "collection", sets: [] })).id;
        }
        destination = { kind: "collection", id: collectionId, name: store.collectionName(collectionId) === "the collection" ? name.trim() : store.collectionName(collectionId) };
      } else {
        let deckId = id;
        if (id === NEW_DECK) {
          if (!name.trim()) return store.flash("Enter a name for the new deck", "err");
          deckId = (await store.createDeck(name.trim(), "casual", false)).id;
        }
        let collectionId = receiver;
        if (receiver === DECK_COLLECTION) {
          collectionId = (await store.createCollection({ name: deckName, description: "", completion: "none", finish: "any", kind: "collection", sets: [] })).id;
        }
        if (collectionId !== remembered) {
          await request(`/api/decks/${encodeURIComponent(deckId)}`, { method: "PATCH", body: JSON.stringify({ collectionId }) }).catch(() => undefined);
          await store.reloadDecks();
        }
        destination = { kind: "deck", id: deckId, name: deckName, collectionId, collectionName: store.collectionName(collectionId) };
      }
      if (await store.addScannedTo(destination, items)) {
        closeDialog();
        done();
      }
    } catch (reason) {
      store.fail(reason, "Could not add the scanned cards.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="iowin">
      <div className="prow"><label htmlFor="add-target">Add {count} to</label>
        <Picker id="add-target" label={`Add ${count} to`} value={target} onChange={setTarget} options={[
          ...(forPurchase ? [{ value: PURCHASE, label: "This purchase", group: "Purchase" }] : []),
          ...collections.map((item) => ({ value: `collection:${item.id}`, label: item.id === openingCollection ? `${item.name} (Opening: ${opening!.name})` : item.kind === "wishlist" ? `Wishlist: ${item.name}` : item.name, group: "Collections" })),
          { value: `collection:${NEW_COLLECTION}`, label: "New collection...", group: "Collections" },
          ...store.decks.map((item) => ({ value: `deck:${item.id}`, label: item.name, group: "Decks" })),
          { value: `deck:${NEW_DECK}`, label: "New deck...", group: "Decks" },
        ]} />
      </div>
      {(id === NEW_COLLECTION || id === NEW_DECK) && (
        <div className="prow"><label htmlFor="add-name">Name</label><input id="add-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} /></div>
      )}
      {kind === "deck" && (
        <div className="prow"><label htmlFor="add-receiver">Copies go into</label>
          <Picker id="add-receiver" label="Copies go into" value={receiver} onChange={setReceiver}
            options={[{ value: DECK_COLLECTION, label: `New collection: ${deckName || "named after the deck"}` }, ...owned.map((item) => ({ value: item.id, label: item.name }))]} />
        </div>
      )}
      <div className="btnrow end"><button type="button" className="btn primary" disabled={busy} onClick={() => void run()}>Add</button></div>
    </div>
  );
}

function addToWindow(store: Store, items: ScanItem[], onClose?: () => void) {
  customDialog("Add scanned cards", () => <AddToWindow items={items} done={() => onClose?.()} />, 480, "Cancel");
  void store;
}
