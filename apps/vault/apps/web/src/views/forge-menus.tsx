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
  run: (command: string) => void;
};

/** The Vault commands as they act in Forge: Undo and Redo belong to the open project. */
export function forgeActions(bar: ForgeBar | null): Record<string, Action> {
  return {
    undo: { label: "Undo", icon: "undo", key: "Ctrl+Z", disabled: !bar?.undo, run: () => bar?.run("undo") },
    redo: { label: "Redo", icon: "redo", key: "Ctrl+Y", disabled: !bar?.redo, run: () => bar?.run("redo") },
  };
}

const NAMES = [["new", "New"], ["open", "Open"], ["export", "Export"], ["view", "View"], ["options", "Options"]] as const;

/** The project's own commands, as buttons that open a list. The editor says which commands there are. */
export function ForgeMenus({ editor, disabled, run, openFile }: {
  editor: EditorInterface | null;
  disabled: boolean;
  run: (command: string) => void;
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
