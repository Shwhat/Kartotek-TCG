// ---------- Forge projects kept as files on the computer that Kartotek is used from ----------
import { downloadBlob } from "../api";

/**
 * A file the person chose. Only some browsers, and only over https or on localhost, let a page write to a chosen file.
 * Without a handle every save is a download.
 */
export type ProjectFile = { name: string; handle: FileHandle | null };
type FileHandle = FileSystemFileHandle & { requestPermission?: (options: { mode: "readwrite" }) => Promise<PermissionState> };
type Pickers = {
  showOpenFilePicker?: (options: object) => Promise<FileHandle[]>;
  showSaveFilePicker?: (options: object) => Promise<FileHandle>;
};
const pickers = window as unknown as Pickers;
const TYPES = [{ description: "Forge project", accept: { "application/json": [".json"] } }];
const MAX_BYTES = 32 * 1024 * 1024;

export const canWriteFiles = () => window.isSecureContext && !!pickers.showSaveFilePicker;

const cancelled = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

/** The project name as a file name that Windows, macOS and Linux all accept. */
export function projectFileName(name: string): string {
  const safe = name.replace(/[\u0000-\u001f<>:"/\\|?*]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 100).replace(/[. ]+$/, "");
  return `${/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(safe) ? `${safe} project` : safe || "Forge project"}.forge.json`;
}

/** The file name without its ending and without the number a browser adds to a repeated download. */
export const nameOfFile = (file: string) => file.replace(/( ?\(\d+\))?(\.(forge|toplabel))?( ?\(\d+\))?\.json$/i, "").slice(0, 160) || "Forge project";

/** Lets the person choose a file. Null when they cancel. */
export async function chooseProjectFile(): Promise<{ file: ProjectFile; text: string } | null> {
  let chosen: File | undefined, handle: FileHandle | null = null;
  if (window.isSecureContext && pickers.showOpenFilePicker) {
    try {
      handle = (await pickers.showOpenFilePicker({ types: TYPES }))[0] ?? null;
    } catch (error) {
      if (cancelled(error)) return null;
      throw error;
    }
    chosen = await handle?.getFile();
  } else {
    chosen = await new Promise<File | undefined>((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".json,application/json";
      input.onchange = () => resolve(input.files?.[0]);
      input.oncancel = () => resolve(undefined);
      input.click();
    });
  }
  if (!chosen) return null;
  if (chosen.size > MAX_BYTES) throw new Error("The file is too large");
  return { file: { name: chosen.name, handle }, text: await chosen.text() };
}

/**
 * Where to save: the file the project came from, or one chosen now. Call it directly from a click, because browsers
 * only ask about files then. Null when the person cancels or does not allow the change.
 */
export async function projectFileToWrite(name: string, current: ProjectFile | null): Promise<ProjectFile | null> {
  if (current?.handle) return await (current.handle.requestPermission?.({ mode: "readwrite" }) ?? "granted") === "granted" ? current : null;
  if (!canWriteFiles()) return { name: projectFileName(name), handle: null };
  try {
    const handle = await pickers.showSaveFilePicker!({ suggestedName: projectFileName(name), types: TYPES });
    return { name: handle.name, handle };
  } catch (error) {
    if (cancelled(error)) return null;
    throw error;
  }
}

export async function writeProjectFile(file: ProjectFile, text: string) {
  if (!file.handle) return downloadBlob(file.name, new Blob([text], { type: "application/json" }));
  // the file on disk is only replaced once everything is written
  const writable = await file.handle.createWritable();
  try {
    await writable.write(text);
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => undefined);
    throw error;
  }
}
