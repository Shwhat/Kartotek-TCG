import { StorageTools } from "./StorageTools";
import { useEffect, useRef, useState } from "react";
import type { Cursor, DesignDocument, DesignPage, DesignSummary } from "../../../../../../packages/shared-contracts/src/index";
import { forgeAddress, type ForgeAddress } from "../navigation";
import { useApp } from "../store";
import { type Editor, type HostedHost, type Library, loadLibrary, loadForge } from "./forge-runtime";

const projects = "/app/forge/projects";
const theme = () => document.documentElement.dataset.theme === "dark" ? "dark" : "light";
const path = (id: string) => "/app/forge/design/" + encodeURIComponent(id);

export default function ForgeWorkspace({ route }: { route: ForgeAddress }) {
  const store = useApp();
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
    setReady(false);
    setStatus("");
    setName("New project");
    setError("Access was lost. Forge closed the workspace and cleared private data.");
    return true;
  }

  async function leave(target: string) {
    const handle = editor.current;
    if (busy || (target !== "/app/home" && !forgeAddress(target))) return;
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
      location.assign(target);
    } catch (error) {
      if (!accessLost(error)) setError("Could not leave safely. Check your connection and save again.");
    } finally {
      setBusy(false);
    }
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

  return (
    <main className="view" style={{ height: "100dvh", display: "flex", flexDirection: "column" }}>
      <nav className="btnrow" aria-label="Forge" style={{ padding: 8, flexWrap: "wrap" }}>
        <button className="btn" disabled={busy} onClick={() => void leave("/app/home")}>Vault home</button>
        {!list && <button className="btn" disabled={busy} onClick={() => void leave(projects)}>Projects</button>}
        {list && <a className="btn primary" href="/app/forge/new">New project</a>}
        {!list && <input disabled={!ready || busy} aria-label="Project name" value={name} style={{maxWidth:"100%",minWidth:0}} maxLength={160} onChange={event => setName(event.target.value)} />}
        {!list && <button className="btn primary" disabled={busy || !ready || !name.trim()} onClick={() => void save()}>Save</button>}
        {!list && ready && editor.current && <StorageTools editor={editor.current} disabled={busy}/>}
        <select disabled={!ready || busy} aria-label="Vault theme" value={store.prefs.theme}
          onChange={async event => {
            const active = session.current;
            if (!active) return;
            const next = event.target.value as typeof store.prefs.theme;
            try {
              await active.host.getPreferences(active.signal);
              if (!active.signal.aborted) store.setPrefs({theme:next});
            } catch (reason) {
              if (!active.signal.aborted && !accessLost(reason)) setError("Reconnect to change the theme.");
            }
          }}>
          <option value="system">System theme</option><option value="light">Light theme</option><option value="dark">Dark theme</option>
        </select>
        <span role="status">{ready || error ? status : "Opening Forge…"}</span>
      </nav>
      {error && <div role="alert">{error} {!ready && <button className="btn" onClick={() => retry(value => value + 1)}>Retry</button>}</div>}
      {list ? <div className="list homewrap">
        <section className="homesec">
          <h1>Forge projects</h1>
          {page?.items.length === 0 && <p>No projects here. Start with New project.</p>}
          {page?.items.map(item => <div className="wsrow" key={item.id}>
            <a style={{ overflowWrap: "anywhere" }} href={path(item.id)}>{item.name}</a>
            <span className="sub">{new Date(item.updatedAt).toLocaleDateString()}</span>
            <button className="btn" disabled={busy} onClick={()=>void remove(item)}>Delete</button>
          </div>)}
          {cursor && <button className="btn" onClick={() => setCursor(undefined)}>First page</button>}
          {page?.nextCursor && <button className="btn" onClick={() => setCursor(page.nextCursor!)}>Next page</button>}
        </section>
        {ready && <section className="homesec">
          <h2>Private symbols</h2>
          <label>Upload geometric SVG (2 MiB maximum) <input type="file" accept=".svg" disabled={busy}
            onChange={event=>{const file=event.target.files?.[0]; event.target.value=""; if(file) void updateSymbol(file);}} /></label>
          {uploads.map(asset=><div className="wsrow" key={asset.id}>
            <span style={{overflowWrap:"anywhere"}}>{asset.name}</span>
            <button className="btn" disabled={busy} onClick={()=>void updateSymbol(undefined,asset.id)}>Delete symbol</button>
          </div>)}
        </section>}
      </div> : <div ref={root} style={{ flex: 1, minHeight: 0, height: "100%" }} />}
    </main>
  );
}
