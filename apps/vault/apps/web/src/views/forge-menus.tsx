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

const NAMES = [["new", "New"], ["open", "Open"], ["export", "Export"], ["options", "More"]] as const;
type Opened = { id: string; x: number; y: number } | null;
const under = (id: string, element: HTMLElement): Opened => {
  const rect = element.getBoundingClientRect();
  return { id, x: Math.max(4, Math.min(rect.left, window.innerWidth - 300)), y: rect.bottom + 2 };
};

/** Assembly, Drawers, Labels, Dividers: what the work area shows. */
export function ForgeWorkArea({ editor, disabled, run }: { editor: EditorInterface | null; disabled: boolean; run: (command: string) => void }) {
  const items = (editor?.menus.find((menu) => menu.id === "work")?.items ?? []).filter((item) => item !== "-");
  if (!items.length) return null;
  return (
    <div className="seg" role="group" aria-label="Work area">
      {items.map((item) => <button key={item.id} type="button" className={item.on ? "on" : ""} aria-pressed={item.on} disabled={disabled} onClick={() => run(item.id)}>{item.label}</button>)}
    </div>
  );
}

/** The project's own commands, as buttons that open a list. The editor says which commands there are. */
export function ForgeMenus({ editor, disabled, run, openFile, collectionLabels }: {
  editor: EditorInterface | null;
  disabled: boolean;
  run: (command: string) => void;
  openFile: () => void;
  collectionLabels: () => void;
}) {
  const [open, setOpen] = useState<Opened>(null);
  const actions: Record<string, Action> = { collectionLabels: { label: "Labels from a collection...", icon: "", run: collectionLabels } };
  const items = (editor?.menus.find((menu) => menu.id === open?.id)?.items ?? []).flatMap((item) => {
    if (item === "-") return ["-"];
    // only this page can open a file window for a click made on this page
    actions[item.id] = { label: item.label, icon: "", key: item.key, on: item.on, disabled: item.disabled, run: item.id === "openProjectFile" ? openFile : () => run(item.id) };
    return item.id === "newLabel" ? [item.id, "collectionLabels"] : [item.id];
  });
  return (
    <span className="forgemenus" role="group" aria-label="Forge commands">
      {NAMES.map(([id, name]) => (
        <button key={id} type="button" className={open?.id === id ? "btn on" : "btn"} aria-label={name} aria-haspopup="menu" aria-expanded={open?.id === id} disabled={disabled || !editor}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => setOpen(open?.id === id ? null : under(id, event.currentTarget))}>{name} ▾</button>
      ))}
      {open && <DropDown open={{ ...open, items }} actions={actions} onClose={() => setOpen(null)} />}
    </span>
  );
}

/** The open project's name. It opens a list with the projects changed last, and the commands for the project itself. */
export function ProjectSwitcher({ name, id, disabled, recent, choose, create, rename, all }: {
  name: string;
  id: string | null;
  disabled: boolean;
  recent: () => Promise<Array<{ id: string; name: string }>>;
  choose: (id: string) => void;
  create: () => void;
  rename: () => void;
  all: () => void;
}) {
  const [open, setOpen] = useState<Opened>(null);
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const actions: Record<string, Action> = {
    create: { label: "New project...", icon: "", run: create },
    rename: { label: "Rename project...", icon: "", run: rename },
    all: { label: "All projects...", icon: "", run: all },
  };
  for (const item of projects) actions[`open:${item.id}`] = { label: item.id === id ? name : item.name, icon: "", on: item.id === id, run: () => { if (item.id !== id) choose(item.id); } };
  return (
    <>
      <button type="button" className="switcher" aria-haspopup="menu" aria-expanded={!!open} aria-label={`Project: ${name}`} disabled={disabled}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          if (open) return setOpen(null);
          setOpen(under("project", event.currentTarget));
          // without a connection the list still holds the commands
          recent().then(setProjects, () => undefined);
        }}>
        <span className="swname">{name}</span><span className="swcaret" aria-hidden="true">▾</span>
      </button>
      {open && <DropDown open={{ ...open, items: [...projects.map((item) => `open:${item.id}`), "-", "create", "rename", "all"] }} actions={actions} onClose={() => setOpen(null)} />}
    </>
  );
}
