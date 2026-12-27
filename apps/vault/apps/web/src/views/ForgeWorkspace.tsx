import { StorageTools } from "./StorageTools";
import { type MouseEvent, type RefObject, useEffect, useRef, useState } from "react";
import type { Cursor, DesignDocument, DesignPage, DesignSummary } from "../../../../../../packages/shared-contracts/src/index";
import type { Action } from "../actions";
import { APP_NAME } from "../brand.js";
import { choiceDialog, confirmDialog } from "../components/Dialog";
import { ModeTabs, TitleBar, UndoButtons } from "../components/MenuBar";
import { PhoneMenu, PhoneTabs, Sheet } from "../components/Shell";
import { StatusBar } from "../components/StatusBar";
import { Icon } from "../icons";
import { RESET_TAB } from "../kept";
import { usePhone } from "../narrow";
import { FORGE_PROJECTS, type ForgeAddress, forgePath } from "../navigation";
import { useApp } from "../store";
import { forgeBar } from "./forge-bar";
import { type Editor, type EditorInterface, type HostedHost, type Library, loadLibrary, loadForge } from "./forge-runtime";

const NEW_PROJECT: ForgeAddress = { page: "editor", id: null };
const theme = () => document.documentElement.dataset.theme === "dark" ? "dark" : "light";

/**
 * The Forge tab: the projects list and the label, divider and drawer designer. It stays mounted while another tab is
 * shown, so an open project keeps its edits, its undo history and its view.
 */
export default function ForgeWorkspace({ shown, actions, leave }: {
  shown: boolean;
  actions: Record<string, Action>;
  /** Set while this is mounted: asks about unsaved edits, closes the project, then runs the next step. */
  leave: RefObject<((next: () => void) => void) | null>;
}) {
  const store = useApp();
  const { forgeTarget, recordForge } = store;
  // the page that is loaded; `address` also follows a new project once it is saved
  const [route, setRoute] = useState<ForgeAddress>(forgeTarget);
  const address = useRef<ForgeAddress>(route);
  const [handled, setHandled] = useState<ForgeAddress>(forgeTarget);
  const phone = usePhone();
  const [menu, setMenu] = useState(false);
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
  const currentName = useRef(name);
  const originalName = useRef(name);
  const [uploads,setUploads] = useState<Library["uploads"]>([]);
  const session = useRef<{transport:typeof fetch;host:HostedHost; signal:AbortSignal} | null>(null);
  const access = useRef<AbortController | null>(null);
  currentName.current = name;
  // a retry after the first save reopens the saved project
  const id = address.current.page === "editor" ? address.current.id : null;
  const list = route.page === "projects";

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
    setError("Access was lost. Forge closed the workspace and cleared private data.");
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
    try {
      if (handle && await handle.canLeave(async () => await choiceDialog<"save" | "discard">("Unsaved changes",
        <>Save the changes to {originalName.current} before closing it?</>,
        [["save", "Save", true], ["discard", "Discard changes"]]) ?? "cancel",
      currentName.current !== originalName.current, currentName.current.trim() || originalName.current) === "cancel") return false;
      if (editor.current !== handle) return false;
      editor.current = null;
      await handle?.dispose();
      next();
      return true;
    } catch (error) {
      if (!accessLost(error)) setError("Could not close the project safely. Check your connection and save again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** Opens the projects list, a new project or a saved one in this tab. */
  async function open(target: ForgeAddress) {
    const now = address.current;
    const again = forgePath(target) === forgePath(now) && forgePath(target) !== forgePath(NEW_PROJECT);
    if (!again) await closeThen(() => {
      address.current = target;
      setCursor(undefined);
      setRoute({ ...target });
    });
    recordForge(address.current);
  }
  const live = useRef({ open, closeThen });
  live.current = { open, closeThen };

  useEffect(() => {
    recordForge(address.current);
    leave.current = (next) => void live.current.closeThen(next);
    // pressing the Forge tab while it is shown goes back to its first screen, as in every tab
    const reset = (event: Event) => { if ((event as CustomEvent<string>).detail === "forge") void live.current.open(FORGE_PROJECTS); };
    window.addEventListener(RESET_TAB, reset);
    return () => { leave.current = null; window.removeEventListener(RESET_TAB, reset); };
  }, [leave, recordForge]);

  useEffect(() => {
    if (forgeTarget !== handled) void live.current.open(forgeTarget).then(() => setHandled(forgeTarget));
  }, [forgeTarget, handled]);

  /** A real link, so it can still be opened in a new browser tab. */
  const link = (target: ForgeAddress) => ({
    href: forgePath(target),
    onClick: (event: MouseEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      void open(target);
    },
  });

  async function setTheme(next: typeof store.prefs.theme) {
    const active = session.current;
    if (!active) return;
    try {
      await active.host.getPreferences(active.signal);
      if (!active.signal.aborted) store.setPrefs({theme:next});
    } catch (reason) {
      if (!active.signal.aborted && !accessLost(reason)) setError("Reconnect to change the theme.");
    }
  }

  function run(command: string | number) {
    editor.current?.command(command).catch(() => setError("The editor did not respond. Save the project, then reopen it."));
  }

  // The sandboxed editor cannot open a file window for a click made in this page's menu.
  function openFile() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try { await editor.current?.openProjectFile(file.name, await file.text()); }
      catch { setError("Could not open that file."); }
    };
    input.click();
  }

  async function updateSymbol(file?:File,id?:string) {
    const active = session.current;
    if (!active || busy) return;
    if (id && !await confirmDialog("Delete symbol", "Delete this private symbol? Projects using it will lose its geometry.", "Delete")) return;
    if (file && (!file.size || file.size>2097152 || !file.name.toLowerCase().endsWith(".svg"))) {
      setError("Choose a geometric SVG file up to 2 MiB.");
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
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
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
    setReady(false);
    setStatus("");
    if (id === null) {
      currentName.current = originalName.current = "New project";
      setName("New project");
    }
    const saved = (doc: DesignDocument) => {
      if (signal.aborted) return;
      currentName.current = originalName.current = doc.name;
      setName(doc.name);
      setStatus("Saved at " + new Date().toLocaleTimeString());
      address.current = { page: "editor", id: doc.id };
      recordForge(address.current, true);
    };
    async function load() {
      const runtime = await loadForge();
      if (signal.aborted) return;
      async function identity() {
        const result = await fetch("/api/v1/me",{signal,cache:"no-store",redirect:"error"});
        if (!result.ok) throw Object.assign(new Error("Sign in again"),{status:result.status});
        const {userId, displayName} = await result.json();
        if (displayName !== store.user.name || typeof userId !== "string" || !userId)
          throw Object.assign(new Error("Account changed"),{status:403});
        return userId as string;
      }
      const account = await identity();
      if (signal.aborted) return;
      const transport:typeof fetch = (url,options) => {
        const headers = new Headers(options?.headers);
        headers.set("x-kartotek-account",account);
        return fetch(url,{...options,headers});
      };
      const host = runtime.createHostedHost(transport);
      await host.getPreferences(signal);
      if (signal.aborted) return;
      const library = await loadLibrary(transport,signal,!list);
      if (signal.aborted) return;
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
        const handle = await runtime.mountForge({
          host, library, get name() { return currentName.current.trim(); }, root: root.current!, signal, theme: theme(), designId: id,
          navigate: () => undefined, onSave: saved,
          onInterface: state => { if (!signal.aborted) setEditorMenus(state); },
        });
        if (signal.aborted) return handle.dispose();
        editor.current = handle;
        handle.setTheme(theme());
      }
      if (!signal.aborted) setReady(true);
    }
    void load().catch(() => {
      if (!signal.aborted) setError(navigator.onLine
        ? "Forge is unavailable or you no longer have access to this project."
        : "Hosted projects require a connection. Reconnect and retry.");
    });
    return () => { stop(); window.removeEventListener("pageshow", restore); };
  }, [route, cursor, attempt, store.user.name, recordForge]);

  async function save() {
    const handle = editor.current;
    if (!handle || busy) return;
    setBusy(true);
    setError("");
    setStatus("Saving…");
    try {
      await handle.save(currentName.current.trim());
    } catch (error) {
      if (handle === editor.current && !accessLost(error)) {
        setStatus("");
        setError("Save failed. Check your connection and access. If another editor saved changes, reopen before editing again.");
      }
    } finally { setBusy(false); }
  }

  const bar = forgeBar(actions, editorMenus, {
    open: target => void open(target), setTheme: next => void setTheme(next),
    save: !list && ready && !busy && name.trim() ? () => void save() : null, openFile, run,
  }, list ? "" : `Project: ${name}`);
  const message = store.flashMsg?.text ?? (ready || error ? status : "Opening Forge…");

  return (
    <div id={shown ? "app" : undefined} className={shown ? phone ? "phone" : undefined : "forgeaway"} inert={!shown}>
      {!shown ? null : phone ? <div id="pbar">
        <img className="brand" src="/icon.svg" alt="" />
        <span className="ptitle">{list ? APP_NAME : name}</span>
        {!list && <UndoButtons bar={bar} phone />}
        <button type="button" className={menu ? "pbtn on" : "pbtn"} aria-label="Menu" onClick={() => setMenu(!menu)}><Icon name="menu" /></button>
      </div> : <div>
        <TitleBar bar={bar} />
        <ModeTabs actions={actions} />
      </div>}
      <main className="view" id="view-forge">
        {shown && <nav id="pagetabs" aria-label="Forge">
          <span className="phname">{list ? "Forge projects" : "Forge"}</span>
          {list && <a className="btn primary" {...link(NEW_PROJECT)}>New project</a>}
          {!list && <input className="search" disabled={!ready || busy} aria-label="Project name" value={name} maxLength={160} onChange={event => setName(event.target.value)} />}
          {!list && <button className="btn primary" disabled={busy || !ready || !name.trim()} onClick={() => void save()}>Save</button>}
          {!list && <button className="btn" disabled={busy} onClick={() => void open(FORGE_PROJECTS)}>Projects</button>}
          {!list && ready && handled === forgeTarget && editor.current && <StorageTools editor={editor.current} disabled={busy}/>}
          <span className={store.flashMsg?.kind === "err" ? "phpos err" : "phpos"} role="status">{message}</span>
        </nav>}
        {error && <div className="ctxbar" role="alert">{error} {!ready && <button className="btn small" onClick={() => retry(value => value + 1)}>Retry</button>}</div>}
        {list ? <div className="list homewrap">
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
            <h4>Private symbols</h4>
            {!uploads.length && <p className="note">No symbols yet</p>}
            {uploads.map(asset=><div className="wsrow" key={asset.id}>
              <span>{asset.name}</span>
              <button className="btn small" disabled={busy} onClick={()=>void updateSymbol(undefined,asset.id)}>Delete symbol</button>
            </div>)}
            <div className="btnrow">
              <button type="button" className="btn" disabled={busy} onClick={() => symbolInput.current?.click()}>Upload symbol...</button>
              <span className="note">Geometric SVG, 2 MiB maximum</span>
              <input ref={symbolInput} className="hidden" aria-label="Upload geometric SVG" type="file" accept=".svg" disabled={busy}
                onChange={event=>{const file=event.target.files?.[0]; event.target.value=""; if(file) void updateSymbol(file);}} />
            </div>
          </section>}
        </div> : <div ref={root} className="forgeframe" />}
      </main>
      {shown && !phone && list && <StatusBar actions={actions} />}
      {shown && phone && <PhoneTabs current={null} onOpen={view => { setMenu(false); store.pressTab(view); }}
        onScan={() => { setMenu(false); store.setView("home"); store.setScannerOpen(true); }} />}
      {shown && phone && menu && <Sheet title="Menu" onClose={() => setMenu(false)}><PhoneMenu bar={bar} close={() => setMenu(false)} /></Sheet>}
    </div>
  );
}
