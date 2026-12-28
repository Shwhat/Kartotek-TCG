import type { StorageSnapshot, AssetMetadata, DesignDocument, ForgeHost, LeaveDecision, MountContext, Theme, WorkspaceHandle } from "../../../../../../packages/shared-contracts/src/index";

export type EditorMenuItem = "-" | {id:string;label:string;key:string;on:boolean;disabled:boolean};
export type EditorInterface = {
  menus:{id:string;items:EditorMenuItem[]}[];
  workspaces:{name:string;on:boolean}[];
  undo:boolean; redo:boolean;
  /** What the status bar says about the open design. */
  status:string[];
  /** How many warnings the design has, in words; empty without any. */
  warnings:string;
};
export type LeaveChoice = "save" | "discard" | "cancel";
export type Editor = Omit<WorkspaceHandle, "canLeave"> & {
  /** Asks only when there is something to lose. `renamed` counts a changed project name as an edit. */
  canLeave(ask: () => Promise<LeaveChoice>, renamed: boolean, name: string): Promise<LeaveDecision>;
  command(command:string|number):Promise<void>;
  openProjectFile(name:string,text:string):Promise<void>; save(name?: string): Promise<DesignDocument>; isDirty(): boolean;
  appendStorageText(kind:"label"|"divider",text:string):Promise<void>;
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

export interface ForgeRuntime {
  sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string>;
  suggestStorageText(page:StorageSnapshot,rowId:string,quantity:boolean,locationId?:string):{text:string};
  createHostedHost(transport: typeof fetch): HostedHost;
  mountForge(context: MountContext & {
    library: Library;
    name?: string;
    designId: string | null;
    theme: Theme;
    onSave(doc: DesignDocument): void;
    onInterface(state: EditorInterface): void;
    onShortcuts(): void;
  }): Promise<Editor>;
}

// This same-origin entry is provided by the integration build.
export function loadForge(): Promise<ForgeRuntime> {
  const entry = "/forge/workspace.js";
  return import(/* @vite-ignore */ entry);
}
