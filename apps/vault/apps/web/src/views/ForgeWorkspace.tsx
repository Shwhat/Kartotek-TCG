import { StorageTools } from "./StorageTools";
import { useEffect, useRef, useState } from "react";
import type { Cursor, DesignDocument, DesignPage, DesignSummary } from "../../../../../../packages/shared-contracts/src/index";
import type { Action } from "../actions";
import { APP_NAME } from "../brand.js";
import { ModeTabs, TitleBar, UndoButtons } from "../components/MenuBar";
import { PhoneMenu, PhoneTabs, Sheet } from "../components/Shell";
import { Icon } from "../icons";
import { usePhone } from "../narrow";
import { appAddress, appPath, forgeAddress, type ForgeAddress } from "../navigation";
import { useApp } from "../store";
import { forgeBar } from "./forge-bar";
import { type Editor, type EditorInterface, type HostedHost, type Library, loadLibrary, loadForge } from "./forge-runtime";

const projects = "/app/forge/projects";
const theme = () => document.documentElement.dataset.theme === "dark" ? "dark" : "light";
const path = (id: string) => "/app/forge/design/" + encodeURIComponent(id);

export default function ForgeWorkspace({ route, actions }: { route: ForgeAddress; actions: Record<string, Action> }) {
  const store = useApp();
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
  const id = route.page === "editor" ? route.id : null;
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

  /** Closes the editor after asking about unsaved edits, then runs the next step. */
  async function closeThen(next: () => void) {
    const handle = editor.current;
    if (busy) return;
    setBusy(true);
    try {
      if (handle && currentName.current !== originalName.current) {
        if (confirm("Save the project name and edits before leaving?")) await handle.save(currentName.current.trim());
        else if (confirm("Discard the name change?")) {
          currentName.current = originalName.current;
          setName(originalName.current);
        } else return;
      }
      if (handle && await handle.canLeave() === "cancel") return;
      if (editor.current !== handle) return;
      editor.current = null;
      await handle?.dispose();
      next();
    } catch (error) {
      if (!accessLost(error)) setError("Could not leave safely. Check your connection and save again.");
    } finally {
      setBusy(false);
    }
  }

  async function leave(target: string) {
    if (target === "/about" || appAddress(target) || forgeAddress(target)) await closeThen(() => location.assign(target));
  }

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
    if (id && !confirm("Delete this private symbol? Projects using it will lose its geometry.")) return;
    if (file && (!file.size || file.size>2097152 || !file.name.toLowerCase().endsWith(".svg"))) {
      setError("Choose a geometric SVG file up to 2 MiB.");
      return;
    }
    if (file && !confirm("Do you have permission to store and use this SVG?")) return;
    setBusy(true);
    try {
      let body;
      if (file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
        const sha256 = Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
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
    if (!active || busy || !confirm("Delete " + item.name + "? This cannot be undone.")) return;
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
    const saved = (doc: DesignDocument) => {
      if (signal.aborted) return;
      currentName.current = originalName.current = doc.name;
      setName(doc.name);
      setStatus("Saved at " + new Date().toLocaleTimeString());
      history.replaceState(null, "", path(doc.id));
    };
    async function open() {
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
          mode: "hosted", host, library, get name() { return currentName.current.trim(); }, root: root.current!, signal, theme: theme(), designId: id,
          navigate: target => { if (!signal.aborted) void leave(target); }, onSave: saved,
          onInterface: state => { if (!signal.aborted) setEditorMenus(state); },
        });
        if (signal.aborted) return handle.dispose();
        editor.current = handle;
        handle.setTheme(theme());
      }
      if (!signal.aborted) setReady(true);
    }
    void open().catch(() => {
      if (!signal.aborted) setError(navigator.onLine
        ? "Forge is unavailable or you no longer have access to this project."
        : "Hosted projects require a connection. Reconnect and retry.");
    });
    return () => { stop(); window.removeEventListener("pageshow", restore); };
  }, [list, id, cursor, attempt, store.user.name]);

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
    leave: target => void leave(target), signOut: () => void closeThen(() => actions.signout?.run()),
    setTheme: next => void setTheme(next), save: !list && ready && !busy && name.trim() ? () => void save() : null, openFile, run,
  }, list ? "" : `Project: ${name}`);
  const message = store.flashMsg?.text ?? (ready || error ? status : "Opening Forge…");

  return (
    <div id="app" className={phone ? "phone" : undefined}>
      {phone ? <div id="pbar">
        <img className="brand" src="/icon.svg" alt="" />
        <span className="ptitle">{list ? APP_NAME : name}</span>
        {!list && <UndoButtons bar={bar} phone />}
        <button type="button" className={menu ? "pbtn on" : "pbtn"} aria-label="Menu" onClick={() => setMenu(!menu)}><Icon name="menu" /></button>
      </div> : <div>
        <TitleBar bar={bar} />
        <ModeTabs actions={actions} leave={target => void leave(target)} />
      </div>}
      <main className="view" id="view-forge">
        <nav id="pagetabs" aria-label="Forge">
          <span className="phname">{list ? "Forge projects" : "Forge"}</span>
          {list && <a className="btn primary" href="/app/forge/new">New project</a>}
          {!list && <input className="search" disabled={!ready || busy} aria-label="Project name" value={name} maxLength={160} onChange={event => setName(event.target.value)} />}
          {!list && <button className="btn primary" disabled={busy || !ready || !name.trim()} onClick={() => void save()}>Save</button>}
          {!list && <button className="btn" disabled={busy} onClick={() => void leave(projects)}>Projects</button>}
          {!list && ready && editor.current && <StorageTools editor={editor.current} disabled={busy}/>}
          <span className={store.flashMsg?.kind === "err" ? "phpos err" : "phpos"} role="status">{message}</span>
        </nav>
        {error && <div className="ctxbar" role="alert">{error} {!ready && <button className="btn small" onClick={() => retry(value => value + 1)}>Retry</button>}</div>}
        {list ? <div className="list homewrap">
          <section className="homesec">
            <h4>Projects</h4>
            {page?.items.length === 0 && <p className="note">No projects here. Start with New project.</p>}
            {page?.items.map(item => <div className="wsrow" key={item.id}>
              <span><a href={path(item.id)}>{item.name}</a> <span className="sub">{new Date(item.updatedAt).toLocaleDateString()}</span></span>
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
      {phone && <PhoneTabs current={null} onOpen={view => void leave(appPath(view))} />}
      {phone && menu && <Sheet title="Menu" onClose={() => setMenu(false)}><PhoneMenu bar={bar} close={() => setMenu(false)} /></Sheet>}
    </div>
  );
}
