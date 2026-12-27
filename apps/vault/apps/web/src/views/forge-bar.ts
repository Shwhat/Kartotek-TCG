import type { Action } from "../actions";
import type { Bar } from "../components/MenuBar";
import type { ForgeAddress } from "../navigation";
import type { EditorInterface } from "./forge-runtime";

/** What the Forge view itself does; everything else in the menus is a Vault action or an editor command. */
export type ForgeCommands = {
  /** Opens a place in Forge after asking about unsaved edits. */
  open: (address: ForgeAddress) => void;
  setTheme: (theme: "light" | "dark" | "system") => void;
  /** Null on the projects list and while the editor opens. */
  save: (() => void) | null;
  openFile: () => void;
  run: (command: string | number) => void;
};

const NAMES = [["file", "File"], ["edit", "Edit"], ["view", "View"], ["help", "Help"]] as const;

/** Adds the open project's commands to the Vault actions, in the order Vault uses. */
export function forgeBar(actions: Record<string, Action>, editor: EditorInterface | null, commands: ForgeCommands, docname: string): Bar {
  const theme = (id: "light" | "dark" | "system"): Record<string, Action> => {
    const action = actions[`theme.${id}`];
    return action ? { [`theme.${id}`]: { ...action, run: () => commands.setTheme(id) } } : {};
  };
  const all: Record<string, Action> = {
    ...actions, ...theme("light"), ...theme("dark"), ...theme("system"),
    "forge.new": { label: "New project", icon: "newdeck", run: () => commands.open({ page: "editor", id: null }) },
    "forge.open": { label: "Open project...", icon: "opendeck", run: () => commands.open({ page: "projects" }) },
    "forge.save": { label: "Save project", icon: "backup", disabled: !commands.save, run: () => commands.save?.() },
    undo: { label: "Undo", icon: "undo", key: "Ctrl+Z", disabled: !editor?.undo, run: () => commands.run("undo") },
    redo: { label: "Redo", icon: "redo", key: "Ctrl+Y", disabled: !editor?.redo, run: () => commands.run("redo") },
  };
  const own = (id: string) => (editor?.menus.find((menu) => menu.id === id)?.items ?? []).map((item) => {
    if (item === "-") return "-";
    if (item.id === "undo" || item.id === "redo") return item.id;
    const name = `editor:${item.id}`;
    // only this page can open a file window for a click made on this page
    const run = item.id === "openProjectFile" ? commands.openFile : () => commands.run(item.id);
    all[name] = { label: item.label, icon: "", key: item.key, on: item.on, disabled: item.disabled, run };
    return name;
  });
  const items: Record<string, string[]> = {
    file: ["forge.new", "forge.open", "forge.save", "-", ...own("file"), "-", "signout"],
    edit: own("edit"),
    view: ["view.purchases", "view.wiki", "-", "theme.light", "theme.dark", "theme.system", "-", ...own("view"), "-", "view.library", "view.play"],
    help: [...own("help"), "-", "about"],
  };
  // the panels in an open project are the editor's, so the workspaces are too
  for (const id of ["workspace.save", "workspace.manage", "workspace.reset"]) delete all[id];
  const workspaces = (editor?.workspaces ?? []).map((workspace, index) => {
    const name = `workspace:${index}`;
    all[name] = { label: `${workspace.name} workspace`, icon: "panels", on: workspace.on, run: () => commands.run(index) };
    return name;
  });
  if (editor) {
    all["workspace.save"] = { label: "Save workspace...", icon: "workspace", run: () => commands.run("workspaceSave") };
    all["workspace.manage"] = { label: "Manage workspaces...", icon: "panels", run: () => commands.run("workspaceManage") };
    all["workspace.reset"] = { label: "Reset panels", icon: "panels", run: () => commands.run("resetDock") };
  }
  return {
    menus: NAMES.map(([id, name]) => ({ id, name, items: items[id]! })).filter((menu) => menu.items.length > 0),
    account: ["inbox", "password", "devices", "admin", "-", ...workspaces, "-", "workspace.save", "workspace.manage", "workspace.reset", "-", "signout"],
    all, docname, undo: !!editor?.undo, redo: !!editor?.redo,
  };
}
