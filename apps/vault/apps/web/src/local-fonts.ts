/** Only the opaque font key travels with a design. Files stay in this browser. */
export type LocalFont = { key: string; name: string };
type RecordFont = LocalFont & { data: ArrayBuffer };
const limit = 8 * 1024 * 1024;
const active = new Map<string, FontFace>();
let owner = -1;
let pending: Promise<LocalFont[]> | undefined;

export function fontKey(name: string, bytes: Uint8Array): string {
  const signature = String.fromCharCode(...bytes.subarray(0, 4));
  if (!/\.(ttf|otf|woff2?)$/i.test(name) || bytes.length < 12 || bytes.length > limit ||
      !["\x00\x01\x00\x00", "true", "OTTO", "wOFF", "wOF2"].includes(signature)) {
    throw new Error("Choose a valid TTF, OTF, WOFF or WOFF2 font up to 8 MB.");
  }
  // Stable file identity even on LAN origins without SubtleCrypto. Never used for authorization.
  let a = 2166136261, b = 5381;
  for (const byte of bytes) {
    a = Math.imul(a ^ byte, 16777619);
    b = Math.imul(b, 33) ^ byte;
  }
  return "ktfont-" + (a >>> 0).toString(36) + "-" + (b >>> 0).toString(36);
}

function transaction<T>(user: number, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const request = indexedDB.open("kartotek.fonts." + user, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("fonts", { keyPath: "key" });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("fonts", mode);
      tx.onabort = () => { db.close(); reject(tx.error); };
      const action = run(tx.objectStore("fonts"));
      tx.oncomplete = () => { db.close(); resolve(action.result); };
    };
  });
}

export function localFamily(key: string | undefined, fallback: string) {
  return key && active.has(key) ? key + ", " + fallback : fallback;
}

function unregister(key: string) {
  const old = active.get(key);
  if (old) document.fonts.delete(old);
  active.delete(key);
}

function register(key: string, face: FontFace) {
  unregister(key);
  document.fonts.add(face);
  active.set(key, face);
}

export function loadLocalFonts(user: number): Promise<LocalFont[]> {
  if (user === owner && pending) return pending;
  for (const key of active.keys()) unregister(key);
  owner = user;
  const task = transaction<RecordFont[]>(user, "readonly", (s) => s.getAll()).then(async rows => {
    const result: LocalFont[] = [];
    for (const { key, name, data } of rows) {
      if (owner !== user || pending !== task) break;
      try {
        if (fontKey(name, new Uint8Array(data)) !== key) continue;
        const face = await new FontFace(key, data).load();
        if (owner === user && pending === task) {
          register(key, face);
          result.push({ key, name });
        }
      } catch { /* A font unsupported on this device must not block the others. */ }
    }
    return result;
  });
  pending = task;
  void task.catch(() => { if (pending === task) pending = undefined; });
  return task;
}

export async function addLocalFont(user: number, file: File) {
  if (file.size > limit) throw new Error("Choose a font up to 8 MB.");
  const data = await file.arrayBuffer();
  const key = fontKey(file.name, new Uint8Array(data));
  const fonts = await loadLocalFonts(user);
  if (fonts.length >= 24 && !active.has(key)) throw new Error("Remove a font before adding another. This browser holds 24.");
  const face = await new FontFace(key, data).load();
  if (owner !== user) throw new Error("Reopen the font manager.");
  const name = file.name.slice(-120);
  await transaction(user, "readwrite", s => s.put({ key, name, data }));
  if (owner === user) {
    register(key, face);
    pending = Promise.resolve([...fonts.filter(f => f.key !== key), { key, name }]);
  }
}

export async function removeLocalFont(user: number, key: string) {
  const fonts = await loadLocalFonts(user);
  await transaction(user, "readwrite", s => s.delete(key));
  if (owner === user) {
    unregister(key);
    pending = Promise.resolve(fonts.filter(f => f.key !== key));
  }
}
