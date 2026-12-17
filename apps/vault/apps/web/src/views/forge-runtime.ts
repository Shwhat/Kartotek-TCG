import type { DesignDocument, ForgeHost, MountContext, Theme, WorkspaceHandle } from "../../../../../../packages/shared-contracts/src/index";

export type Editor = WorkspaceHandle & { save(name?: string): Promise<DesignDocument>; isDirty(): boolean };
export type HostedHost = ForgeHost & { readonly mode: "hosted" };
export interface ForgeRuntime {
  createHostedHost(transport: typeof fetch): HostedHost;
  mountForge(context: Extract<MountContext, { mode: "hosted" }> & {
    name?: string;
    designId: string | null;
    theme: Theme;
    onSave(doc: DesignDocument): void;
  }): Promise<Editor>;
}

// This same-origin entry is provided by the integration build.
export function loadForge(): Promise<ForgeRuntime> {
  const entry = "/forge/workspace.js";
  return import(/* @vite-ignore */ entry);
}
