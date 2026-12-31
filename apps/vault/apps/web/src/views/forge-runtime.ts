import type { ForgePanelId } from "../dock";
export type EditorBox = {left:number;top:number;width:number;height:number};
import type { StorageSnapshot, AssetMetadata, DesignDocument, ForgeHost, LeaveDecision, MountContext, DisplayTheme, WorkspaceHandle } from "../../../../../../packages/shared-contracts/src/index";

export type EditorMenuItem = "-" | {id:string;label:string;key:string;on:boolean;disabled:boolean};
export type EditorInterface = {
  menus:{id:string;items:EditorMenuItem[]}[];
  /** The window or list that is open in the editor. */
  over:(EditorBox & {modal:boolean}) | null;
  undo:boolean; redo:boolean;
  /** What the status bar says about the open design. */
  status:string[];
  /** How many warnings the design has, in words; empty without any. */
  warnings:string;
};
export type ForgeLabel = {name:string;lines:string[]};
export type LeaveChoice = "save" | "discard" | "cancel";
export type Editor = Omit<WorkspaceHandle, "canLeave"> & {
  /** Asks only when there is something to lose. `renamed` counts a changed project name as an edit. */
  canLeave(ask: () => Promise<LeaveChoice>, renamed: boolean, name: string, store?: () => Promise<boolean>): Promise<LeaveDecision>;
  /** Hands the project to `write` as the text of a project file. A copy leaves unsaved edits counted as unsaved. */
  saveFile(name: string, write: (text: string) => Promise<void>, copy?: boolean): Promise<void>;
  command(command:string):Promise<void>;
  /** Places the work area and panels in the frame. Null lets the editor stack them itself. */
  arrange(parts:Record<string,EditorBox>|null):void;
  /** Closes the list that is open in the editor. */
  closeList():void;
  openProjectFile(name:string,text:string):Promise<void>; save(name?: string): Promise<DesignDocument>; isDirty(): boolean;
  appendStorageText(kind:"label"|"divider",text:string):Promise<void>;
  /** Makes one design of the project for each label, in place of the one a new project starts with, or next to the others with `append`. */
  addLabels(kind:"label"|"divider",items:ForgeLabel[],append?:boolean):Promise<void>;
  /** The project as it is in the editor now, saved or not. */
  contents():Promise<Record<string,unknown>>;
  /** A small picture of a label or divider, as a data URL. */
  labelPicture(document:Record<string,unknown>):Promise<string>;
  /** One print file with these labels, each as many times as asked. */
  exportLabels(items:{name:string;count:number;doc:Record<string,unknown>}[],options:{mode:string;plates:string;bed:string;palette:{name:string;color:string}[]}):Promise<{name:string;blob:Blob}>;
  /** Shows a card of the card database in the 3D preview. */
  previewCard(card:string,name:string):Promise<void>;
  exportStorage(format:"3mf"|"stl"):Promise<{blob:Blob;metadata:{designRevision:string;parts:string[];byteLength:number;sha256:string}}>;
};
export type HostedHost = ForgeHost;
export type SymbolEntry = {code:string;name:string;type:string;date:string;svg:string|null};
export type Library = {sets:SymbolEntry[];uploads:AssetMetadata[]};

export async function loadLibrary(transport:typeof fetch, signal:AbortSignal, includeSets:boolean):Promise<Library> {
  async function all<T>(path:string) {
    const rows:T[] = [];
    let cursor = "", bytes = 0;
    do {
      const response = await transport("/api/v1/"+path+(cursor?"?cursor="+encodeURIComponent(cursor):""),
        {signal,cache:"no-store",redirect:"error"});
      if (!response.ok) throw Object.assign(new Error("Library unavailable"),{status:response.status});
      const text = await response.text();
      bytes += text.length;
      if (bytes>32*1024*1024) throw new Error("Catalog exceeds display limits");
      const page = JSON.parse(text);
      rows.push(...page.items);
      cursor = page.nextCursor;
    } while(cursor);
    return rows;
  }
  const uploads = await all<AssetMetadata>("assets");
  // The editor still opens without catalog icons if the catalog is unavailable.
  const sets = includeSets ? await all<SymbolEntry>("catalog/symbols").catch(error=>{
    if (signal.aborted || error?.status === 401 || error?.status === 403) throw error;
    return [];
  }) : [];
  return {uploads,sets};
}

export type ReadProject = {kind:"settings"}|{kind:"project";name:string|null;parameters:DesignDocument["parameters"]};
export interface ForgeRuntime {
  /** Throws when the text is not a project or settings file. */
  readProjectFile(text: string): ReadProject;
  sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string>;
  suggestStorageText(page:StorageSnapshot,rowId:string,quantity:boolean,locationId?:string):{text:string};
  createHostedHost(transport: typeof fetch): HostedHost;
  mountForge(context: MountContext & {
    library: Library;
    name?: string;
    designId: string | null;
    project?: DesignDocument["parameters"] | null;
    theme: DisplayTheme;
    /** The project is a label set: only labels and dividers, saved by the page. */
    labelSet?: boolean;
    /** What an empty label set starts with. */
    start?: "label" | "divider";
    /** Save was chosen in the editor of a label set. */
    onSaveSet?(): void;
    onSave(doc: DesignDocument): void;
    onInterface(state: EditorInterface): void;
    onShortcuts(): void;
    /** The editor wants a card for its 3D preview. */
    onChooseCard(): void;
    /** The picture of a card as a data URL, or null when it cannot be had. */
    cardPicture(id: string): Promise<string | null>;
    /** The editor wants one of its panels shown, or closed. */
    onPanel(panel: ForgePanelId, close: boolean): void;
  }): Promise<Editor>;
}

// This same-origin entry is provided by the integration build.
export function loadForge(): Promise<ForgeRuntime> {
  const entry = "/forge/workspace.js";
  return import(/* @vite-ignore */ entry);
}
