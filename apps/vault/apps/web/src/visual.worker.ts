import { verify, search, type IndexManifest, type VisualIndex } from "./visual-index";

type Pack = { manifest: IndexManifest; buffer: ArrayBuffer };
let active: VisualIndex | undefined;
let scope = "";
function access(slot: string, update?: Pack): Promise<Pack | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("kartotek-visual", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("packs");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("packs", update ? "readwrite" : "readonly");
      const store = tx.objectStore("packs");
      const request = store.get(scope + slot);
      if (update) request.onsuccess = () => {
        if (request.result) store.put(request.result, scope + ":previous");
        store.put(update, scope + slot);
      };
      tx.oncomplete = () => { db.close(); resolve(request.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
self.onmessage = async ({ data }) => {
  if (data.pixels) {
    self.postMessage({ hit: active ? search(active, data.pixels) : null, seq: data.seq });
    return;
  }
  if (data.scope) {
    scope = data.scope;
    for (const slot of [":current", ":previous"]) {
      try {
        const saved = await access(slot);
        if (!saved) continue;
        active = await verify(saved.manifest, saved.buffer);
        self.postMessage({ ready: saved.manifest });
        return;
      } catch { /* Try the previous snapshot. */ }
    }
    self.postMessage({ ready: null });
    return;
  }
  try {
    const next = await verify(data.manifest, data.buffer);
    await access(":current", data);
    active = next;
    self.postMessage({ ready: data.manifest, installed: true });
  } catch { self.postMessage({ failed: true }); }
};
