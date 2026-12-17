import { useEffect, useRef, useState } from "react";
import type { Cursor, DesignDocument, DesignPage } from "../../../../../../packages/shared-contracts/src/index";
import { forgeAddress, type ForgeAddress } from "../navigation";
import { useApp } from "../store";
import { type Editor, loadForge } from "./forge-runtime";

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
  currentName.current = name;
  const id = route.page === "editor" ? route.id : null;
  const list = route.page === "projects";

  function accessLost(error: unknown) {
    if (!(error instanceof Error && "status" in error && [401, 403, 404].includes(Number(error.status)))) return false;
    const handle = editor.current;
    editor.current = null;
    void handle?.dispose();
    setReady(false);
    setStatus("");
    setName("New project");
    setError("Access was lost. Forge closed this editor and discarded unsaved changes.");
    return true;
  }

  async function leave(target: string) {
    const handle = editor.current;
    if (busy || (target !== "/app/home" && !forgeAddress(target))) return;
    setBusy(true);
    try {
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

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const observer = new MutationObserver(() => editor.current?.setTheme(theme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const stop = () => {
      controller.abort();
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
      if (!editor.current?.isDirty()) return;
      event.preventDefault();
      event.returnValue = true;
    }, { signal });
    setError("");
    setPage(undefined);
    setReady(false);
    const saved = (doc: DesignDocument) => {
      if (signal.aborted) return;
      setName(doc.name);
      setStatus("Saved at " + new Date().toLocaleTimeString());
      history.replaceState(null, "", path(doc.id));
    };
    async function open() {
      const runtime = await loadForge();
      if (signal.aborted) return;
      const host = runtime.createHostedHost();
      if (list) {
        const result = await host.listDesigns(cursor ? { limit: 30, cursor } : { limit: 30 }, signal);
        if (!signal.aborted) setPage(result);
      } else {
        const handle = await runtime.mountForge({
          mode: "hosted", host, get name() { return id ? undefined : currentName.current.trim(); }, root: root.current!, signal, theme: theme(), designId: id,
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
  }, [list, id, cursor, attempt]);

  async function save() {
    const handle = editor.current;
    if (!handle || busy) return;
    setBusy(true);
    setError("");
    setStatus("Saving…");
    try {
      await handle.save(id ? undefined : currentName.current.trim());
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
        {!list && !id && <input aria-label="Project name" value={name} maxLength={160} onChange={event => setName(event.target.value)} />}
        {!list && <button className="btn primary" disabled={busy || !ready || !name.trim()} onClick={() => void save()}>Save</button>}
        <select aria-label="Vault theme" value={store.prefs.theme}
          onChange={event => store.setPrefs({ theme: event.target.value as typeof store.prefs.theme })}>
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
          </div>)}
          {cursor && <button className="btn" onClick={() => setCursor(undefined)}>First page</button>}
          {page?.nextCursor && <button className="btn" onClick={() => setCursor(page.nextCursor!)}>Next page</button>}
        </section>
      </div> : <div ref={root} style={{ flex: 1, minHeight: 0, height: "100%" }} />}
    </main>
  );
}
