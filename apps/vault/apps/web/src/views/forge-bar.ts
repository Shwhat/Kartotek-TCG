import type { Action } from "../actions";
import type { Bar } from "../components/MenuBar";
import type { EditorInterface } from "./forge-runtime";

/** What the Forge page itself does; everything else in the menus belongs to Vault or to the editor. */
export type ForgeCommands = {
  /** Opens an address after asking about unsaved edits. */
  leave: (path: string) => void;
  signOut: () => void;
  setTheme: (theme: "light" | "dark" | "system") => void;
  /** Null on the projects list and while the editor opens. */
  save: (() => void) | null;
  openFile: () => void;
  run: (command: string | number) => void;
};

const NAMES = [["file", "File"], ["edit", "Edit"], ["view", "View"], ["help", "Help"]] as const;

/** Merges the editor's commands with the Vault settings and account commands, in the order Vault uses. */
export function forgeBar(actions: Record<string, Action>, editor: EditorInterface | null, commands: ForgeCommands, docname: string): Bar {
  const { leave } = commands;
  const from = (id: string, run: () => void): Record<string, Action> => (actions[id] ? { [id]: { ...actions[id]!, run } } : {});
  const all: Record<string, Action> = {
    ...from("theme.light", () => commands.setTheme("light")),
    ...from("theme.dark", () => commands.setTheme("dark")),
    ...from("theme.system", () => commands.setTheme("system")),
    ...from("inbox", () => leave("/app/home")),
    ...from("admin", () => leave("/app/admin")),
    ...from("about", () => leave("/about")),
    ...from("signout", commands.signOut),
    ...(actions.password ? { password: actions.password } : {}),
    ...(actions.devices ? { devices: actions.devices } : {}),
    "forge.new": { label: "New project", icon: "newdeck", run: () => leave("/app/forge/new") },
    "forge.open": { label: "Open project...", icon: "opendeck", run: () => leave("/app/forge/projects") },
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
    file: ["forge.new", "forge.open", "forge.save", "-", ...own("file")],
    edit: own("edit"),
    view: ["theme.light", "theme.dark", "theme.system", "-", ...own("view")],
    help: [...own("help"), "about"],
  };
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
    all, docname, guide: false, undo: !!editor?.undo, redo: !!editor?.redo,
  };
}
