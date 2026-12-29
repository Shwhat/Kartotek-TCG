// ---------- documents in the Wiki: adding files, and the file kept with a page ----------
import type { ReactNode } from "react";
import { downloadBlob, fetchFile } from "../api";
import { syncStatus } from "../android/offline";
import { isApp } from "../android/platform";
import { readWord } from "../docx";
import { markdownFromHtml } from "../notes-html";
import { createPage, deletePage, documentUrl, type DocumentInfo, notesTree, type NoteKind, type PageDetail, restorePages, saveDocument, saveDocumentText, uploadPicture } from "../notes-state";
import { isPdf, pdfPages } from "../pdf";
import type { Store } from "../store";

export type DocumentPlace = { parentId?: string | null; kind?: NoteKind | null; itemId?: string | null };
const LIMIT = 100 * 1024 * 1024;
const BODY_LIMIT = 500_000;

export const PDF = "application/pdf";
/** The short mark beside a document in the tree: PDF, DOCX and so on. */
export function documentMark(document: DocumentInfo): string {
  if (document.type === PDF) return "PDF";
  const ending = /\.([a-z0-9]{1,5})$/i.exec(document.name)?.[1];
  return ending ? ending.toUpperCase() : "File";
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export async function downloadDocument(store: Store, id: string, document: DocumentInfo) {
  try {
    const response = await fetchFile(documentUrl(id));
    if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "The document could not be downloaded.");
    downloadBlob(document.name, new Blob([await response.arrayBuffer()], { type: document.type }));
  } catch (reason) {
    store.fail(reason, "Could not download the document.");
  }
}

/** A Word file as the text of a page, with its pictures kept on the server. */
async function wordText(bytes: Uint8Array): Promise<string> {
  const word = readWord(bytes);
  let text = markdownFromHtml(word.html);
  if (text.length > BODY_LIMIT) throw new Error("The text is too long for a page.");
  for (const picture of word.pictures) {
    if (!text.includes(`](${picture.path})`)) continue;
    const url = await uploadPicture(new Blob([picture.bytes as BlobPart], { type: picture.type }), "picture", null);
    text = text.split(`](${picture.path})`).join(`](${url})`);
  }
  return text;
}

/** Adds each file as a page of its own. A Word file also becomes the page's text; the words of a PDF go to the search. */
export async function addDocuments(store: Store, files: File[], where: DocumentPlace, opened: (page: PageDetail) => void) {
  if (!files.length) return;
  if (isApp() && syncStatus().state === "offline") return store.flash("Documents need a connection to the server", "err");
  const made: PageDetail[] = [];
  const problems: string[] = [];
  for (const file of files) {
    if (!file.size) { problems.push(`${file.name} is empty`); continue; }
    if (file.size > LIMIT) { problems.push(`${file.name} is larger than 100 MB`); continue; }
    let page: PageDetail | null = null;
    try {
      store.flash(`Adding ${file.name}`);
      const bytes = new Uint8Array(await file.arrayBuffer());
      let body = "";
      let words: string[] | null = null;
      if (isPdf(bytes)) {
        // a PDF that cannot be read here (one with a password) is still kept
        words = await pdfPages(bytes.slice(), (number, of) => { if (number % 25 === 0) store.flash(`Reading ${file.name}: page ${number} of ${of}`); }).catch(() => null);
      } else if (/\.docx$/i.test(file.name)) {
        body = await wordText(bytes).catch(() => {
          problems.push(`${file.name} was added without its text, which could not be read`);
          return "";
        });
      }
      const title = file.name.replace(/\.[^.]{1,10}$/, "").trim().slice(0, 200) || file.name.slice(0, 200);
      page = await createPage({ title, body, ...where });
      const document = await saveDocument(page.id, file);
      if (words?.some(Boolean)) await saveDocumentText(page.id, words).catch(() => problems.push(`The words in ${file.name} could not be added to the search`));
      made.push({ ...page, document });
    } catch (reason) {
      if (page) await deletePage(page.id, "delete").catch(() => undefined);
      problems.push(`${file.name}: ${reason instanceof Error ? reason.message : "could not be added"}`);
    }
  }
  if (made.length) {
    let undo: Awaited<ReturnType<typeof deletePage>>[] = [];
    store.pushUndo({
      label: made.length === 1 ? `Upload ${made[0]!.title}` : `Upload ${made.length} documents`,
      undo: async () => { undo = []; for (const page of made) if (notesTree()?.pages.some((item) => item.id === page.id)) undo.push(await deletePage(page.id, "lift")); },
      redo: async () => { for (const step of undo) await restorePages(step); },
    });
    opened(made[made.length - 1]!);
  }
  if (problems.length) store.flash(problems.join(". "), "err");
  else store.flash(made.length === 1 ? `${made[0]!.title} added` : `${made.length} documents added`);
}

/** The line above a page's text that names its file. */
export function DocumentLine({ store, id, document, children }: { store: Store; id: string; document: DocumentInfo; children?: ReactNode }) {
  return (
    <div className="docline">
      <span className="docmark">{documentMark(document)}</span>
      <span className="docname">{document.name}</span>
      <span className="sub">{fileSize(document.size)}</span>
      <button type="button" className="btn small" onClick={() => void downloadDocument(store, id, document)}>Download</button>
      {children}
    </div>
  );
}
