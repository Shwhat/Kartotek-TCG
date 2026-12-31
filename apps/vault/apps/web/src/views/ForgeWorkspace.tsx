import { StorageTools } from "./StorageTools";
import { type MouseEvent, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Cursor, DesignDocument, DesignPage, DesignSummary } from "../../../../../../packages/shared-contracts/src/index";
import { ArtSearch } from "../components/CardMaker";
import { choiceDialog, confirmDialog, customDialog, dialog, type Values } from "../components/Dialog";
import { RESET_TAB, setKept } from "../kept";
import { filamentsOf, loadSetContent, projectOfSet, saveSetContent, setOfProject } from "../label-solids";
import { usePhone } from "../narrow";
import { FORGE_LABELS_PAGE, FORGE_PROJECTS, type ForgeAddress, forgePath } from "../navigation";
import { type ForgePanelId, removePanel } from "../dock";
import { useApp } from "../store";
import { chooseProjectFile, nameOfFile, type ProjectFile, projectFileToWrite, writeProjectFile } from "./forge-files";
import { type ForgeBar, ForgeMenus, ForgeWorkArea, ProjectSwitcher, SaveButtons } from "./forge-menus";
import { takeForgeLabels, takeSetRequest } from "./forge-labels";
import { openForgeSession, previewPicture } from "./forge-session";
import { addProjectLabels } from "./solid-sets";
import type { LabelUndo } from "./LabelSets";
import { LabelsView } from "./LabelsView";
import { uncovered } from "./uncovered";
import { type Editor, type EditorBox as Box, type EditorInterface, type HostedHost, type Library, loadForge } from "./forge-runtime";

/** Where the editor frame is, what of it shows, and where the editor puts its parts in it. */
type Frame = { box: Box | null; shown?: Box[]; parts?: Record<string, Box> };
const HOLES = "[data-forge]";
const rectOf = (element: Element): Box => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
};

function within(box: Box, bounds: Box): Box {
  const left = Math.max(box.left, bounds.left), top = Math.max(box.top, bounds.top);
  return { left, top, width: Math.min(box.left + box.width, bounds.left + bounds.width) - left, height: Math.min(box.top + box.height, bounds.top + bounds.height) - top };
}

/** The frame covers the page and shows only the work area and the panels, without what lies over them. */
function dockedFrame(space: HTMLElement): Frame {
  const windows = [...document.querySelectorAll(".dfloat")];
  // the handles that resize panels stay in reach where they cross the editor
  const handles = [...document.querySelectorAll("#main .dedge")].map(rectOf);
  for (const handle of document.querySelectorAll(".dfloat .drs")) handles.push(within(rectOf(handle), rectOf(handle.closest(".dfloat")!)));
  const parts: Record<string, Box> = {};
  const shown: Box[] = [];
  for (const element of [space, ...document.querySelectorAll<HTMLElement>(HOLES)]) {
    const box = rectOf(element);
    parts[element.dataset.forge ?? "work"] = box;
    const own = windows.indexOf(element.closest(".dfloat")!);
    shown.push(...uncovered(box, [...handles, ...windows.slice(own + 1).map(rectOf)]));
  }
  return { box: null, parts, shown };
}

const clip = (boxes: Box[]) => `path("${boxes.map(box => `M${box.left} ${box.top}h${box.width}v${box.height}h${-box.width}z`).join("") || "M0 0"}")`;

const NEW_PROJECT: ForgeAddress = { page: "editor", id: null };
/** A project that is kept in a file on this computer, not on the server. */
type LocalProject = { file: ProjectFile; name: string; parameters: DesignDocument["parameters"] };
type Place = "server" | "computer";
/** The 3D label set that is open: what the server has of it, to save only over that. */
type OpenSet = { id: string; revision: number; colors: string; /** By the id a label has in the editor. */ labels: Map<string, { id: string; doc: string; picture: string }> };
const FILE_FAILED = "Could not save the file. Check that it still exists and is not open in another program, then try again.";
const theme = () => {
  const { theme, style } = document.documentElement.dataset;
  const mode = theme === "dark" ? "dark" : "light";
  return style === "plain" ? `plain-${mode}` as const : mode;
};

/**
 * The Forge tab: the projects list and the label, divider and drawer designer. It stays mounted while another tab is
 * shown, so an open project keeps its edits, its undo history and its view.
 */
export default function ForgeWorkspace({ slot, leave, publish, shortcuts }: {
  /** Where the page shell shows this tab; null while another tab is shown. */
  slot: HTMLElement | null;
  /** Set while this is mounted: asks about unsaved edits, closes the project, then runs the next step. */
  leave: RefObject<((next: () => void) => void) | null>;
  publish: (bar: ForgeBar | null) => void;
  shortcuts: () => void;
}) {
  const store = useApp();
  const { forgeTarget, recordForge } = store;
  // the page that is loaded; `address` also follows a new project once it is saved
  const [route, setRoute] = useState<ForgeAddress>(forgeTarget);
  const address = useRef<ForgeAddress>(route);
  const [handled, setHandled] = useState<ForgeAddress>(forgeTarget);
  const [editorMenus, setEditorMenus] = useState<EditorInterface | null>(null);
  const symbolInput = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const editor = useRef<Editor | null>(null);
  const [page, setPage] = useState<DesignPage>();
  const [cursor, setCursor] = useState<Cursor>();
  const [attempt, retry] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [name, setName] = useState("New project");
  const [labelsOpen, setLabelsOpen] = useState(false);
  const currentName = useRef(name);
  const originalName = useRef(name);
  // the file the open project is kept in; null for a project on the server and for one never saved
  const local = useRef<LocalProject | null>(null);
  const labelSet = useRef<OpenSet | null>(null);
  const [uploads,setUploads] = useState<Library["uploads"]>([]);
  const phone = usePhone();
  const session = useRef<{transport:typeof fetch;host:HostedHost; signal:AbortSignal} | null>(null);
  const access = useRef<AbortController | null>(null);
  currentName.current = name;
  // a retry after the first save reopens the saved project
  const id = address.current.page === "editor" ? address.current.id : null;
  const list = route.page === "projects";
  const labelPage = route.page === "labels";
  const setPage3d = route.page === "set";
  const project3d = route.page === "editor" || setPage3d;
  const [labelUndo, setLabelUndo] = useState<LabelUndo | null>(null);

  function accessLost(error: unknown) {
    if (!(error instanceof Error && "status" in error && [401, 403, 404].includes(Number(error.status)))) return false;
    access.current?.abort();
    session.current = null;
    setPage(undefined);
    setUploads([]);
    const handle = editor.current;
    editor.current = null;
    void handle?.dispose();
    setEditorMenus(null);
    setReady(false);
    setStatus("");
    setName("New project");
    setError("You no longer have access, so this project was closed.");
    return true;
  }

  /** Closes the project after asking about unsaved edits, then runs the next step. False when it stays open. */
  async function closeThen(next: () => void): Promise<boolean> {
    const handle = editor.current;
    if (busy) {
      store.flash("Forge is still saving. Try again in a moment.", "err");
      return false;
    }
    setBusy(true);
    let place: Place = local.current ? "computer" : "server";
    try {
      if (handle && await handle.canLeave(async () => {
        const unplaced = address.current.page === "editor" && address.current.id === null && !local.current;
        const answer = await choiceDialog<Place | "save" | "discard">("Unsaved changes",
          <>Save the changes to {originalName.current} before closing it?</>,
          [...(unplaced ? [["server", "Save to the server", true], ["computer", "Save to this computer"]] as Array<[Place, string, boolean?]> : [["save", "Save", true]] as Array<["save", string, boolean]>),
            ["discard", "Discard changes"]]);
        if (answer === "server" || answer === "computer") place = answer;
        return answer === null ? "cancel" : answer === "discard" ? "discard" : "save";
      }, currentName.current !== originalName.current, currentName.current.trim() || originalName.current,
      () => labelSet.current ? saveSet(handle).then(() => true) : place === "computer" ? toFile(handle) : handle.save(currentName.current.trim() || originalName.current).then(() => true)) === "cancel") return false;
      if (editor.current !== handle) return false;
      editor.current = null;
      await handle?.dispose();
      next();
      return true;
    } catch (error) {
      if (!accessLost(error)) setError(labelSet.current ? setFailed(error) : place === "computer" ? FILE_FAILED : "Could not close the project safely. Check your connection and save again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** Opens the projects list, a new project, a saved one or one from a file in this tab. */
  async function open(target: ForgeAddress, from: LocalProject | null = null) {
    const now = address.current;
    const again = forgePath(target) === forgePath(now) && forgePath(target) !== forgePath(NEW_PROJECT);
    let opened = again;
    if (!again) opened = await closeThen(() => {
      address.current = target;
      local.current = from;
      setCursor(undefined);
      setRoute({ ...target });
    });
    recordForge(address.current);
    return opened;
  }
  /** Saves the label set with a picture of each label. Labels that did not change keep the picture they have. */
  async function saveSet(handle: Editor) {
    const set = labelSet.current;
    if (!set) return;
    const name = currentName.current.trim().slice(0, 100) || originalName.current;
    await handle.saveFile(name, async text => {
      const { kind: _kind, ...parameters } = (JSON.parse(text) as { project: Record<string, unknown> }).project;
      const { project, labels } = setOfProject(parameters);
      const colors = JSON.stringify(filamentsOf(project));
      const next = [];
      for (const { pid, name: label, doc } of labels) {
        const before = set.labels.get(pid), now = JSON.stringify(doc);
        const same = !!before?.picture && before.doc === now && set.colors === colors;
        next.push({ pid, now, id: before?.id, name: label, design: { doc, picture: same ? before.picture : await handle.labelPicture(doc).catch(() => "") } });
      }
      const saved = await saveSetContent(set.id, { name, revision: set.revision, project, labels: next.map(({ id, name, design }) => ({ ...(id ? { id } : {}), name, design })) });
      set.revision = saved.revision;
      set.colors = colors;
      set.labels = new Map(next.map(({ pid, now, design }, at) => [pid, { id: saved.ids[at]!, doc: now, picture: design.picture }]));
    });
    if (handle !== editor.current) return;
    originalName.current = name;
    if (!currentName.current.trim()) setName(name);
    setStatus("Saved at " + new Date().toLocaleTimeString());
  }
  const setFailed = (error: unknown) => `Could not save the label set. ${error instanceof Error ? error.message : "Check your connection and try again"}`.replace(/\.?$/, ".");
  /** Back to the label sets, with this one chosen. */
  function toSets() {
    if (labelSet.current) setKept("labels:set", labelSet.current.id);
    setKept("labels:tab", "sets");
    void open(FORGE_LABELS_PAGE);
  }
  // Saves to a file. False when the person cancelled choosing one.
  async function toFile(handle: Editor, copy = false, other = copy): Promise<boolean> {
    const name = currentName.current.trim() || originalName.current;
    // first, while the browser still counts this as part of the click
    const file = await projectFileToWrite(name, other ? null : local.current?.file ?? null);
    if (!file) return false;
    let written = "";
    await handle.saveFile(name, async text => { await writeProjectFile(file, text); written = text; }, copy);
    if (handle !== editor.current) return true;
    if (!copy) {
      const read = (await loadForge()).readProjectFile(written);
      if (read.kind === "project") local.current = { file, name, parameters: read.parameters };
      originalName.current = name;
      if (!currentName.current.trim()) setName(name);
    }
    const time = new Date().toLocaleTimeString();
    setStatus(file.handle ? `Saved to ${file.name} at ${time}` : `Downloaded ${file.name} at ${time}`);
    return true;
  }
  const live = useRef({ open, closeThen, run, shortcuts, showPanel, save });
  live.current = { open, closeThen, run, shortcuts, showPanel, save };

  useEffect(() => {
    recordForge(address.current);
    leave.current = (next) => void live.current.closeThen(next);
    // pressing the Forge tab while it is shown goes back to its first screen, as in every tab
    const reset = (event: Event) => { if ((event as CustomEvent<string>).detail === "forge") void live.current.open(FORGE_PROJECTS); };
    window.addEventListener(RESET_TAB, reset);
    return () => { leave.current = null; window.removeEventListener(RESET_TAB, reset); };
  }, [leave, recordForge]);

  useEffect(() => {
    if (forgeTarget !== handled) void live.current.open(forgeTarget).then(opened => {
      // the open project was kept: labels on their way to a new one do not go into it
      if (!opened) { takeForgeLabels(); takeSetRequest(); }
      setHandled(forgeTarget);
    });
  }, [forgeTarget, handled]);
  // labels sent from the Labels page become designs of the new project
  useEffect(() => {
    const handle = editor.current;
    if (!ready || handled !== forgeTarget || !handle) return;
    const sent = takeForgeLabels();
    if (!sent) return;
    setBusy(true);
    handle.addLabels(sent.kind, sent.items)
      .then(() => setStatus(`Added ${sent.items.length} ${sent.kind === "label" ? "labels" : "dividers"}`))
      .catch(() => setError("Could not add the labels. Go back to the Labels page and send them again."))
      .finally(() => setBusy(false));
  }, [ready, forgeTarget, handled]);

  /** A real link, so it can still be opened in a new browser tab. */
  const link = (target: ForgeAddress) => ({
    href: forgePath(target),
    onClick: (event: MouseEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      void open(target);
    },
  });

  function showPanel(panel: ForgePanelId, close: boolean) {
    if (close) store.setLayout(removePanel(store.dockLayout, panel));
    else store.showPanel(panel);
  }

  function rename() {
    const kind = setPage3d ? "label set" : "project";
    dialog(`Rename ${kind}`, [["name", setPage3d ? "Name" : "Project name", currentName.current]], values => {
      const next = String(values.name).slice(0, setPage3d ? 100 : 160);
      if (!next) return false;
      setName(next);
      if (next !== originalName.current) store.flash(`Save the ${kind} to keep the new name`);
    }, "Rename");
  }

  async function recentProjects() {
    const active = session.current;
    return active ? [...(await active.host.listDesigns({ limit: 10 }, active.signal)).items] : [];
  }

  function run(command: string) {
    editor.current?.command(command).catch(() => setError("The editor did not respond. Save the project, then reopen it."));
  }

  // The sandboxed editor cannot open a file window for a click made in this page's menu.
  async function openFile() {
    setError("");
    try {
      const chosen = await chooseProjectFile();
      if (!chosen) return;
      const { file, text } = chosen;
      const read = (await loadForge()).readProjectFile(text);
      if (read.kind === "project") await open(NEW_PROJECT, { file, name: read.name ?? nameOfFile(file.name), parameters: read.parameters });
      else if (editor.current) await editor.current.openProjectFile(file.name, text);
      else setError("This file holds the settings of one design. Open a project first, then choose Open, File on this computer.");
    } catch { setError("Could not open that file. Choose a project or settings file saved from Forge."); }
  }

  async function updateSymbol(file?:File,id?:string) {
    const active = session.current;
    if (!active || busy) return;
    if (id && !await confirmDialog("Delete symbol", "Delete this symbol? Projects that use it will lose the symbol.", "Delete")) return;
    if (file && (!file.size || file.size>2097152 || !file.name.toLowerCase().endsWith(".svg"))) {
      setError("Choose an SVG with shapes only, up to 2 MB.");
      return;
    }
    if (file && !await confirmDialog("Upload symbol", "Do you have permission to store and use this SVG?", "Upload")) return;
    if (active.signal.aborted) return;
    setBusy(true);
    try {
      let body;
      if (file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const sha256 = await (await loadForge()).sha256(bytes);
        let data = "";
        for(let i=0;i<bytes.length;i+=16384) data+=String.fromCharCode(...bytes.subarray(i,i+16384));
        body = JSON.stringify({metadata:{name:file.name,contentType:"image/svg+xml",size:file.size,sha256},
          base64:btoa(data),rights:"Uploader confirmed permission for private use"});
      }
      const response = await active.transport("/api/v1/assets"+(id?"/"+encodeURIComponent(id):""),{
        method:id?"DELETE":"POST",body,signal:active.signal,redirect:"error",
        headers:{"x-mana-vault":"1",...(file?{"content-type":"application/json"}:{})}});
      if (!response.ok) throw Object.assign(new Error(),{status:response.status});
      if (!active.signal.aborted) retry(value=>value+1);
    } catch (reason) {
      if (active.signal.aborted) return;
      // Another tab may already have removed it: refresh instead of closing the workspace.
      if (id && reason instanceof Error && "status" in reason && reason.status===404) retry(value=>value+1);
      else if (!accessLost(reason)) setError("Symbol change failed. Use static SVG shapes without scripts, styles or links.");
    } finally { setBusy(false); }
  }

  async function remove(item:DesignSummary) {
    const active = session.current;
    if (!active || busy || !await confirmDialog("Delete project", `Delete ${item.name}? This cannot be undone.`, "Delete") || active.signal.aborted) return;
    setBusy(true);
    try {
      await active.host.deleteDesign({id:item.id, expectedRevision:item.revision},active.signal);
      if (!active.signal.aborted) { setCursor(undefined); retry(value=>value+1); }
    } catch (reason) {
      if (!active.signal.aborted && !accessLost(reason)) setError("Could not delete. Refresh the list and try again.");
    } finally { setBusy(false); }
  }

  useEffect(() => {
    const controller = new AbortController();
    access.current = controller;
    const { signal } = controller;
    const observer = new MutationObserver(() => editor.current?.setTheme(theme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-style"] });
    const stop = () => {
      controller.abort();
      session.current = null;
      observer.disconnect();
      const handle = editor.current;
      editor.current = null;
      void handle?.dispose();
    };
    // Browser history traverses full documents. Never restore a cached private editor.
    window.addEventListener("pagehide", stop, { signal });
    const restore = (event: PageTransitionEvent) => { if (event.persisted) location.reload(); };
    window.addEventListener("pageshow", restore);
    window.addEventListener("beforeunload", event => {
      if (!editor.current || (!editor.current.isDirty() && currentName.current === originalName.current)) return;
      event.preventDefault();
      event.returnValue = true;
    }, { signal });
    setError("");
    setPage(undefined);
    setEditorMenus(null);
    // the Labels page needs no editor
    setReady(labelPage);
    setStatus("");
    labelSet.current = null;
    if (labelPage) return stop;
    const setId = address.current.page === "set" ? address.current.id : null;
    const fromFile = id === null && setId === null ? local.current : null;
    if (id === null) {
      currentName.current = originalName.current = fromFile?.name ?? "New project";
      setName(currentName.current);
      if (fromFile) setStatus(`Opened ${fromFile.file.name}`);
    }
    const saved = (doc: DesignDocument) => {
      if (signal.aborted) return;
      local.current = null;
      currentName.current = originalName.current = doc.name;
      setName(doc.name);
      setStatus("Saved at " + new Date().toLocaleTimeString());
      address.current = { page: "editor", id: doc.id };
      recordForge(address.current, true);
    };
    async function load() {
      const { runtime, transport, host, library } = await openForgeSession(store.user.name, signal, !list);
      setUploads(library.uploads);
      session.current = {transport,host,signal};
      const checkAccess = async () => {
        if (signal.aborted || document.hidden) return;
        try {
          await host.getPreferences(signal);
        } catch (reason) {
          if (!signal.aborted && !accessLost(reason)) setError("Unable to check access. Reconnect to save.");
        }
      };
      document.addEventListener("visibilitychange",checkAccess,{signal});
      window.addEventListener("focus",checkAccess,{signal});
      const timer = window.setInterval(checkAccess,60000);
      signal.addEventListener("abort",()=>{ observer.disconnect(); clearInterval(timer); },{once:true});
      if (list) {
        const result = await host.listDesigns(cursor ? { limit: 30, cursor } : { limit: 30 }, signal);
        if (!signal.aborted) setPage(result);
      } else {
        const read = host.getDesign.bind(host);
        host.getDesign = async (key,abort) => {
          const doc = await read(key,abort);
          if (!signal.aborted) {
            currentName.current = originalName.current = doc.name;
            setName(doc.name);
          }
          return doc;
        };
        const asked = setId === null ? null : takeSetRequest();
        const content = setId === null ? null : await loadSetContent(setId);
        if (signal.aborted) return;
        if (content && !content.canEdit) throw Object.assign(new Error(), { text: "Only the account that made this label set can change it. Go back to Labels to print from it." });
        if (content) {
          currentName.current = originalName.current = content.name;
          setName(content.name);
          labelSet.current = { id: content.id, revision: content.revision, colors: JSON.stringify(filamentsOf(content.project)),
            labels: new Map(content.labels.map(({ id, design }) => [id, { id, doc: JSON.stringify(design.doc), picture: design.picture }])) };
        }
        const handle = await runtime.mountForge({
          host, library, get name() { return currentName.current.trim(); }, root: root.current!, signal, theme: theme(), designId: id, project: content ? projectOfSet(content, asked?.label) as DesignDocument["parameters"] | null : fromFile?.parameters,
          labelSet: !!content, start: asked?.make ?? asked?.add?.kind, onSaveSet: () => live.current.save(),
          navigate: () => undefined, onSave: saved,
          onInterface: state => { if (!signal.aborted) setEditorMenus(state); },
          onPanel: (panel, close) => live.current.showPanel(panel, close),
          onShortcuts: () => live.current.shortcuts(),
          onChooseCard: choosePreviewCard,
          cardPicture: previewPicture,
        });
        if (signal.aborted) return handle.dispose();
        editor.current = handle;
        handle.setTheme(theme());
        const filled = !!content?.labels.length;
        if (asked?.add) {
          await handle.addLabels(asked.add.kind, asked.add.items, filled);
          if (!signal.aborted) setStatus(`Added ${asked.add.items.length} ${asked.add.kind === "label" ? "labels" : "dividers"}`);
        } else if (asked?.make && filled) await handle.command(asked.make === "label" ? "newLabel" : "newDivider");
      }
      if (!signal.aborted) setReady(true);
    }
    void load().catch((reason: unknown) => {
      if (!signal.aborted) setError(reason instanceof Error && "text" in reason ? String(reason.text) : !navigator.onLine
        ? "Forge needs a connection to the server. Reconnect and try again."
        : setId !== null ? "Could not open this label set. It may have been deleted."
        : "Forge is unavailable or you no longer have access to this project.");
    });
    return () => { stop(); window.removeEventListener("pageshow", restore); };
  }, [route, cursor, attempt, store.user.name, recordForge]);

  function choosePreviewCard() {
    customDialog("Card for the 3D preview", close => <ArtSearch onPick={card => {
      close();
      void editor.current?.previewCard(card.id, card.name).catch(() => store.flash("Could not show this card.", "err"));
    }} />, 720, "Cancel");
  }

  /** Saves the project where it is kept. The first time it asks for a name and a place. */
  function save() {
    if (labelSet.current) return void storeProject("server");
    if (id !== null) return void storeProject("server");
    if (local.current) return void storeProject("computer");
    dialog("Save project", [["name", "Project name", currentName.current],
      ["place", "Save to", "server", "select", [["server", "The Kartotek server"], ["computer", "This computer"]]]], values => named(values, values.place === "computer" ? "computer" : "server"), "Save");
  }
  /** Saves in a place chosen from the list beside Save. */
  function saveTo(place: Place) {
    if (id !== null || local.current || currentName.current !== "New project") return void storeProject(place, place === "computer" && id !== null, true);
    dialog("Save project", [["name", "Project name", currentName.current]], values => named(values, place), "Save");
  }
  function named(values: Values, place: Place) {
    const next = String(values.name).slice(0, 160);
    if (!next) return false;
    currentName.current = next;
    setName(next);
    void storeProject(place);
  }
  async function storeProject(place: Place, copy = false, other = copy) {
    const handle = editor.current;
    if (!handle || busy) return;
    const before = status;
    setBusy(true);
    setError("");
    setStatus("Saving…");
    try {
      if (labelSet.current) await saveSet(handle);
      else if (place === "server") await handle.save(currentName.current.trim());
      else if (!await toFile(handle, copy, other)) setStatus(before);
    } catch (error) {
      if (handle === editor.current && !accessLost(error)) {
        setStatus("");
        setError(labelSet.current ? setFailed(error) : place === "computer" ? FILE_FAILED : "Save failed. Check your connection and access. If another editor saved changes, reopen before editing again.");
      }
    } finally { setBusy(false); }
  }

  const docname = project3d ? `${setPage3d ? "Label set" : "Project"}: ${name}` : "";
  const project = project3d ? name : labelPage ? "Labels" : "";
  useEffect(() => {
    publish({ docname, project, status: editorMenus?.status ?? [], warnings: editorMenus?.warnings ?? "", undo: !!(labelPage ? labelUndo : editorMenus)?.undo, redo: !!(labelPage ? labelUndo : editorMenus)?.redo,
      run: command => { if (labelPage) labelUndo?.run(command); else live.current.run(command); } });
  }, [publish, docname, project, editorMenus, labelPage, labelUndo]);
  useEffect(() => () => publish(null), [publish]);

  // The editor sits over the spaces this page leaves for its work area and panels instead of inside them: moving a
  // frame in the page reloads it. On a phone it keeps its own column of panels, inside the work area.
  const [space, setSpace] = useState<HTMLElement | null>(null);
  const [frame, setFrame] = useState<Frame>({ box: null });
  const dock = !!space && !phone;
  const { dockLayout: layout } = store;
  useLayoutEffect(() => {
    if (!space) return;
    const measure = () => {
      // on another tab the parts stay as they were, ready for the way back
      if (!space.isConnected) return;
      const next = dock ? dockedFrame(space) : { box: rectOf(space) };
      setFrame(old => JSON.stringify(old) === JSON.stringify(next) ? old : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const element of [space, document.body, ...document.querySelectorAll(HOLES)]) observer.observe(element);
    return () => observer.disconnect();
    // a panel that moves without changing size is only seen through the layout
  }, [space, dock, layout, docname]);
  const { parts, shown } = frame;
  useEffect(() => { if (ready) editor.current?.arrange(parts ?? null); }, [ready, parts]);
  const over = editorMenus?.over;
  const listOpen = !!over && !over.modal;
  useEffect(() => {
    if (!listOpen) return;
    const close = () => editor.current?.closeList();
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [listOpen]);

  return <>
    {space && ready && shown && over?.modal && <div className="forgeveil" />}
    {project3d && <div ref={root} className={space && ready ? "forgeframe" : "forgeframe away"}
      style={{ ...(frame.box ?? { inset: 0 }), clipPath: shown && clip(over ? [...shown, over] : shown) }} inert={!space} />}
    {slot && createPortal(<main className="view" id="view-forge">
        <nav id="pagetabs" aria-label="Forge">
          {!project3d && <nav className="seg" aria-label="Forge pages">
            <a {...link(FORGE_PROJECTS)} className={list ? "on" : ""} aria-current={list ? "page" : undefined}>3D projects</a>
            <a {...link(FORGE_LABELS_PAGE)} className={labelPage ? "on" : ""} aria-current={labelPage ? "page" : undefined}>Labels</a>
          </nav>}
          {list && <a className="btn primary" {...link(NEW_PROJECT)}>New project</a>}
          {list && <button className="btn" disabled={busy} onClick={() => void openFile()}>Open from this computer...</button>}
          {setPage3d && <button type="button" className="btn" disabled={busy} onClick={toSets}>Label sets</button>}
          {setPage3d && <button type="button" className="switcher" title="Rename the label set" aria-label={`Label set: ${name}`} disabled={!ready || busy} onClick={rename}><span className="swname">{name}</span></button>}
          {project3d && !setPage3d && <ProjectSwitcher name={name} id={id} disabled={busy} recent={recentProjects} choose={next => void open({ page: "editor", id: next })}
            create={() => void open(NEW_PROJECT)} rename={rename} all={() => void open(FORGE_PROJECTS)} labels={() => void open(FORGE_LABELS_PAGE)} />}
          {project3d && <ForgeWorkArea editor={editorMenus} disabled={!ready || busy} run={run} />}
          <span className="phpos" role="status">{ready || error ? status : "Opening Forge…"}</span>
          {project3d && <span className="forgeacts">
            <ForgeMenus editor={editorMenus} disabled={!ready || busy} run={run} openFile={() => void openFile()} saveFile={() => saveTo("computer")} labelSet={setPage3d}
              collectionLabels={() => setLabelsOpen(true)} addToSet={() => { if (editor.current) void addProjectLabels(store, editor.current); }} />
            {setPage3d ? <button type="button" className="btn primary" disabled={busy || !ready} onClick={save}>Save</button> : <SaveButtons kept={id !== null ? "server" : local.current ? "computer" : null} disabled={busy || !ready} save={save} toServer={() => saveTo("server")} toComputer={() => saveTo("computer")} />}
          </span>}
          {project3d && ready && handled === forgeTarget && editor.current && <StorageTools editor={editor.current} disabled={busy} open={labelsOpen} setOpen={setLabelsOpen} />}
        </nav>
        {error && <div className="ctxbar" role="alert">{error} {!ready && <button className="btn small" onClick={() => retry(value => value + 1)}>Retry</button>}</div>}
        {labelPage ? <LabelsView undo={setLabelUndo} /> : list ? <div className="list homewrap">
          <section className="homesec">
            <h4>Projects</h4>
            {page?.items.length === 0 && <p className="note">No projects here. Start with New project.</p>}
            {page?.items.map(item => <div className="wsrow" key={item.id}>
              <span><a {...link({ page: "editor", id: item.id })}>{item.name}</a> <span className="sub">{new Date(item.updatedAt).toLocaleDateString()}</span></span>
              <button className="btn small" disabled={busy} onClick={()=>void remove(item)}>Delete</button>
            </div>)}
            <div className="btnrow">
              {cursor && <button className="btn small" onClick={() => setCursor(undefined)}>First page</button>}
              {page?.nextCursor && <button className="btn small" onClick={() => setCursor(page.nextCursor!)}>Next page</button>}
            </div>
          </section>
          {ready && <section className="homesec">
            <h4>Your symbols</h4>
            {!uploads.length && <p className="note">No symbols yet</p>}
            {uploads.map(asset=><div className="wsrow" key={asset.id}>
              <span>{asset.name}</span>
              <button className="btn small" disabled={busy} onClick={()=>void updateSymbol(undefined,asset.id)}>Delete symbol</button>
            </div>)}
            <div className="btnrow">
              <button type="button" className="btn" disabled={busy} onClick={() => symbolInput.current?.click()}>Upload symbol...</button>
              <span className="note">SVG with shapes only, up to 2 MB</span>
              <input ref={symbolInput} className="hidden" aria-label="Upload SVG symbol" type="file" accept=".svg" disabled={busy}
                onChange={event=>{const file=event.target.files?.[0]; event.target.value=""; if(file) void updateSymbol(file);}} />
            </div>
          </section>}
        </div> : <div ref={setSpace} className="forgework" />}
      </main>, slot)}
  </>;
}
