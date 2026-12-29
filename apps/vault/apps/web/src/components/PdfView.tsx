// ---------- a PDF inside the Wiki: its pages one under the other, drawn as they come into view ----------
import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { fetchFile } from "../api";
import { keptValue, setKept, useKept } from "../kept";
import { OfflineError } from "../android/errors";
import { openPdf, pdfLibrary } from "../pdf";
import { documentUrl } from "../notes-state";

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
/** The most pixels a drawn page may have; phones refuse larger ones. */
const PIXELS = 12_000_000;

/** Where the search found its words: the page is shown and the words are marked. */
export type PdfPlace = { page: number; words: string[] };
export const pdfPlaceKey = (id: string) => `wiki:pdfplace:${id}`;

function PdfPage({ pdf, number, scale, size, near, words }: { pdf: PDFDocumentProxy; number: number; scale: number; size: { width: number; height: number }; near: boolean; words: string[] }) {
  const sheet = useRef<HTMLDivElement>(null);
  const [own, setOwn] = useState(size);
  const marked = words.join("\n");
  useEffect(() => {
    const element = sheet.current;
    if (!near || !element) return;
    let live = true;
    let task: RenderTask | null = null;
    const canvas = document.createElement("canvas");
    const text = document.createElement("div");
    text.className = "pdftext";
    void (async () => {
      const [pdfjs, page] = await Promise.all([pdfLibrary(), pdf.getPage(number)]);
      if (!live) return;
      const base = page.getViewport({ scale: 1 });
      setOwn((before) => (before.width === base.width && before.height === base.height ? before : { width: base.width, height: base.height }));
      const viewport = page.getViewport({ scale });
      const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(PIXELS / (viewport.width * viewport.height)));
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      task = page.render({ canvas, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] });
      await task.promise;
      if (!live) return;
      element.replaceChildren(canvas, text);
      const layer = new pdfjs.TextLayer({ textContentSource: await page.getTextContent(), container: text, viewport });
      await layer.render();
      const wanted = marked ? marked.split("\n") : [];
      if (live && wanted.length) for (const span of layer.textDivs) if (wanted.some((word) => span.textContent?.toLowerCase().includes(word))) span.classList.add("found");
    })().catch((reason: unknown) => { if (live) console.error("The page could not be drawn", reason); });
    return () => {
      live = false;
      task?.cancel();
      element.replaceChildren();
    };
  }, [pdf, number, scale, near, marked]);
  return (
    <div ref={sheet} className="pdfpage" data-number={number} role="group" aria-label={`Page ${number}`}
      style={{ width: own.width * scale, height: own.height * scale, ["--total-scale-factor" as string]: scale }} />
  );
}

export function PdfView({ id }: { id: string }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [size, setSize] = useState({ width: 612, height: 792 });
  const [zoom, setZoom] = useKept<number | "fit">("wiki:pdfzoom", "fit");
  const [place] = useKept<PdfPlace | null>(pdfPlaceKey(id), null);
  const [width, setWidth] = useState(0);
  const [near, setNear] = useState<ReadonlySet<number>>(new Set());
  const [page, setPage] = useState(() => place?.page ?? (keptValue(`wiki:pdfpage:${id}`) as number | undefined) ?? 1);
  const [typed, setTyped] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const shown = useRef(page);

  useEffect(() => {
    let live = true;
    let opened: PDFDocumentProxy | null = null;
    void (async () => {
      const response = await fetchFile(documentUrl(id));
      if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "The document could not be loaded.");
      const document = await openPdf(new Uint8Array(await response.arrayBuffer()));
      opened = document;
      if (!live) return void document.loadingTask.destroy();
      const first = (await document.getPage(1)).getViewport({ scale: 1 });
      if (!live) return;
      setSize({ width: first.width, height: first.height });
      setPdf(document);
    })().catch((reason: unknown) => {
      if (!live) return;
      const name = reason instanceof Error ? reason.name : "";
      setFailed(name === "PasswordException" ? "This PDF is protected with a password. Download it to open it." : name === "InvalidPDFException" ? "This PDF is damaged. Download it to try another program."
        : reason instanceof OfflineError ? "Documents need a connection to the server." : reason instanceof Error ? reason.message : "The document could not be opened.");
    });
    return () => { live = false; void opened?.loadingTask.destroy(); };
  }, [id]);

  // the width to fit, followed as the window changes
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const measure = () => setWidth((before) => (Math.abs(before - element.clientWidth) < 2 ? before : element.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [pdf]);
  const fit = Math.max(0.1, (width - 24) / size.width);
  // a wide window does not blow a page up without end
  const scale = zoom === "fit" ? Math.min(fit, 2) : zoom;

  const go = useCallback((number: number) => {
    const element = scroller.current;
    const target = element?.querySelector<HTMLElement>(`[data-number="${number}"]`);
    if (!element || !target) return;
    element.scrollTop = target.offsetTop - 8;
    shown.current = number;
    setPage(number);
  }, []);

  // pages near the view are drawn, the others are left empty so a long book does not fill the memory
  useEffect(() => {
    const element = scroller.current;
    if (!pdf || !element || !width) return;
    const observer = new IntersectionObserver((entries) => setNear((before) => {
      const next = new Set(before);
      for (const entry of entries) {
        const number = Number((entry.target as HTMLElement).dataset.number);
        if (entry.isIntersecting) next.add(number); else next.delete(number);
      }
      return next;
    }), { root: element, rootMargin: "600px 0px" });
    for (const sheet of element.querySelectorAll(".pdfpage")) observer.observe(sheet);
    return () => observer.disconnect();
  }, [pdf, width > 0]);

  // the page stays the same when the size of the pages changes
  useEffect(() => { if (pdf && width) go(Math.min(shown.current, pdf.numPages)); }, [pdf, scale, width > 0, go]);
  useEffect(() => { if (pdf && place) go(Math.min(place.page, pdf.numPages)); }, [pdf, place, go]);

  const scrolled = () => {
    const element = scroller.current;
    if (!element) return;
    const middle = element.scrollTop + element.clientHeight / 3;
    let number = shown.current;
    for (const sheet of element.querySelectorAll<HTMLElement>(".pdfpage")) {
      if (sheet.offsetTop > middle) break;
      number = Number(sheet.dataset.number);
    }
    if (number === shown.current) return;
    shown.current = number;
    setPage(number);
    setKept(`wiki:pdfpage:${id}`, number);
  };

  const count = pdf?.numPages ?? 0;
  const step = (by: 1 | -1) => setZoom(by > 0 ? ZOOMS.find((value) => value > scale + 0.01) ?? 3 : [...ZOOMS].reverse().find((value) => value < scale - 0.01) ?? 0.5);
  if (failed) return <div className="empty"><b>{failed}</b></div>;
  return (
    <div className="pdfview">
      <div className="pdfbar" role="toolbar" aria-label="PDF pages">
        <button type="button" className="btn small" disabled={page <= 1} onClick={() => go(page - 1)}>Previous</button>
        <label>Page <input className="pdfnumber" inputMode="numeric" aria-label="Page number" value={typed ?? String(page)} disabled={!pdf} onFocus={(event) => event.target.select()}
          onChange={(event) => setTyped(event.target.value.replace(/\D/g, ""))} onBlur={() => setTyped(null)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            if (Number(typed) >= 1) go(Math.min(Number(typed), count));
            setTyped(null);
          }} /> of {count || "..."}</label>
        <button type="button" className="btn small" disabled={!count || page >= count} onClick={() => go(page + 1)}>Next</button>
        <span className="pdfzoom">
          <button type="button" className="btn small" disabled={!pdf || scale <= 0.5} onClick={() => step(-1)}>Smaller</button>
          <span>{Math.round(scale * 100)}%</span>
          <button type="button" className="btn small" disabled={!pdf || scale >= 3} onClick={() => step(1)}>Larger</button>
          <button type="button" className={zoom === "fit" ? "btn small on" : "btn small"} aria-pressed={zoom === "fit"} onClick={() => setZoom("fit")}>Fit width</button>
        </span>
      </div>
      <div className="pdfscroll" ref={scroller} tabIndex={0} aria-label="PDF" onScroll={scrolled}>
        {!pdf && <p className="note pad">Loading the PDF</p>}
        {pdf && width > 0 && Array.from({ length: count }, (_, index) => (
          <PdfPage key={index} pdf={pdf} number={index + 1} scale={scale} size={size} near={near.has(index + 1)} words={place?.page === index + 1 ? place.words : []} />
        ))}
      </div>
    </div>
  );
}
