// ---------- reading PDFs: pdf.js, loaded the first time a PDF is added or opened ----------
import type { PDFDocumentProxy } from "pdfjs-dist";

type PdfJs = typeof import("pdfjs-dist");
let library: Promise<PdfJs> | null = null;

/** The build for older browsers, as the Android app can run in an old web view. */
export function pdfLibrary(): Promise<PdfJs> {
  library ??= Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs") as Promise<PdfJs>,
    import("pdfjs-dist/legacy/build/pdf.worker.mjs?worker"),
  ]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerPort = new worker.default();
    return pdfjs;
  }).catch((reason: unknown) => { library = null; throw reason; });
  return library;
}

/** Opens a PDF. Fonts, character maps and picture decoders come from this server, so no internet is needed. */
export async function openPdf(data: Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await pdfLibrary();
  const base = `${window.location.origin}/pdf/`;
  return pdfjs.getDocument({ data, cMapUrl: `${base}cmaps/`, standardFontDataUrl: `${base}standard_fonts/`, wasmUrl: `${base}wasm/`, iccUrl: `${base}iccs/` }).promise;
}

export const isPdf = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF-");

/** The words on each page, for the search. A scanned page has none. */
export async function pdfPages(data: Uint8Array, progress: (page: number, of: number) => void): Promise<string[]> {
  const pdf = await openPdf(data);
  try {
    const pages: string[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      progress(number, pdf.numPages);
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? " " : "") : "")).join("").replace(/\s+/g, " ").trim());
      page.cleanup();
    }
    return pages;
  } finally {
    await pdf.loadingTask.destroy();
  }
}
