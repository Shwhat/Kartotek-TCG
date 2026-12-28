// ---------- Forge: what an open project adds to the title bar, and the menus on its own row ----------
import { useState } from "react";
import type { Action } from "../actions";
import { DropDown } from "../components/MenuBar";
import type { EditorInterface } from "./forge-runtime";

/** What an open project tells the title bar and the status bar. */
export type ForgeBar = {
  docname: string;
  /** The project name alone, for the phone's top bar. */
  project: string;
  status: string[];
  warnings: string;
  undo: boolean;
  redo: boolean;
  run: (command: string | number) => void;
};

const PANEL_COMMAND = /^(panel\.|workspace\.(save|reset)$)/;

/** The Vault commands as they act in Forge: Undo and Redo belong to the open project, and the Vault panels are away. */
export function forgeActions(actions: Record<string, Action>, bar: ForgeBar | null): Record<string, Action> {
  const own: Record<string, Action> = {
    undo: { label: "Undo", icon: "undo", key: "Ctrl+Z", disabled: !bar?.undo, run: () => bar?.run("undo") },
    redo: { label: "Redo", icon: "redo", key: "Ctrl+Y", disabled: !bar?.redo, run: () => bar?.run("redo") },
  };
  for (const [id, action] of Object.entries(actions)) if (PANEL_COMMAND.test(id)) own[id] = { ...action, disabled: true };
  return own;
}

const NAMES = [["new", "New"], ["open", "Open"], ["export", "Export"], ["view", "View"], ["options", "Options"]] as const;

/** The project's own commands, as buttons that open a list. The editor says which commands there are. */
export function ForgeMenus({ editor, disabled, run, openFile }: {
  editor: EditorInterface | null;
  disabled: boolean;
  run: (command: string | number) => void;
  openFile: () => void;
}) {
  const [open, setOpen] = useState<{ id: string; x: number; y: number } | null>(null);
  const actions: Record<string, Action> = {};
  const items = (editor?.menus.find((menu) => menu.id === open?.id)?.items ?? []).map((item) => {
    if (item === "-") return "-";
    // only this page can open a file window for a click made on this page
    actions[item.id] = { label: item.label, icon: "", key: item.key, on: item.on, disabled: item.disabled, run: item.id === "openProjectFile" ? openFile : () => run(item.id) };
    return item.id;
  });
  if (open?.id === "view" && editor) {
    items.push("-", ...editor.workspaces.map((workspace, index) => {
      actions[`ws:${index}`] = { label: `${workspace.name} workspace`, icon: "", on: workspace.on, run: () => run(index) };
      return `ws:${index}`;
    }), "-");
    for (const [id, label] of [["workspaceSave", "Save workspace..."], ["workspaceManage", "Manage workspaces..."], ["resetDock", "Reset panels"]] as const) {
      actions[id] = { label, icon: "", run: () => run(id) };
      items.push(id);
    }
  }
  return (
    <span className="forgemenus" role="group" aria-label="Forge commands">
      {NAMES.map(([id, name]) => (
        <button key={id} type="button" className={open?.id === id ? "btn on" : "btn"} aria-haspopup="menu" aria-expanded={open?.id === id} disabled={disabled || !editor}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            if (open?.id === id) return setOpen(null);
            const rect = event.currentTarget.getBoundingClientRect();
            setOpen({ id, x: Math.max(4, Math.min(rect.left, window.innerWidth - 300)), y: rect.bottom + 2 });
          }}>{name}</button>
      ))}
      {open && <DropDown open={{ ...open, items }} actions={actions} onClose={() => setOpen(null)} />}
    </span>
  );
}
