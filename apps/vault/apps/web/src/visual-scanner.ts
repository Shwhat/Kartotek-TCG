import { installedVisual } from "./android/installed";
import { useEffect, useRef, useState } from "react";
import { appSettings } from "./android/platform";
import { fetchFile } from "./api";
import { compatible, type IndexManifest, type VisualHit } from "./visual-index";
import { drawPart, type Quad } from "./straighten";

export function sample(source: HTMLCanvasElement, corners: Quad) {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  const full = drawPart(source, corners, { x: 0, y: 0, width: 1, height: 1 }, 320);
  ctx.drawImage(full, 0, 0, 32, 32);
  ctx.drawImage(full, 32, full.height * .13, 256, full.height * .41, 0, 32, 32, 32);
  return ctx.getImageData(0, 0, 32, 64).data;
}

type Query = (pixels: Uint8ClampedArray) => Promise<VisualHit | null>;
export function useVisualScanner(user: unknown, enabled: boolean) {
  const scope = JSON.stringify([appSettings().server, user]);
  const query = useRef<Query | null>(null);
  const [status, setStatus] = useState("Checking for a visual index…");
  useEffect(() => {
    if (!enabled) return;
    let worker: Worker;
    const unavailable = "Visual index unavailable. Check the server connection and scanner configuration.";
    setStatus("Checking for a visual index…");
    try { worker = new Worker(new URL("./visual.worker.ts", import.meta.url), { type: "module" }); }
    catch { setStatus(unavailable); return; }
    let closed = false, seq = 0, busy = false;
    let current: IndexManifest | null = null;
    const pending = new Map<number, (hit: VisualHit | null) => void>();
    const ready = () => current ? current.rows.toLocaleString() + " card faces ready on this device." : unavailable;
    const failed = () => {
      busy = false;
      if (!closed) setStatus(current ? ready() + " Update unavailable." : unavailable);
    };
    async function refresh() {
      if (closed || busy) return;
      busy = true;
      try {
        if (!current) {
          const saved = await installedVisual(scope);
          if (closed) return;
          if (saved) { worker.postMessage(saved,[saved.buffer]); return; }
        }
        const response = await fetchFile("/api/scan/index");
        if (!response.ok) throw new Error();
        const next: IndexManifest = await response.json();
        if (!compatible(next)) throw new Error();
        if (closed || next.sha256 === current?.sha256) {
          busy = false;
          if (!closed) setStatus(ready());
          return;
        }
        setStatus("Updating visual index…");
        const file = await fetchFile("/api/scan/index/" + next.sha256);
        if (!file.ok) throw new Error();
        const buffer = await file.arrayBuffer();
        if (!closed) worker.postMessage({ manifest: next, buffer }, [buffer]);
      } catch { failed(); }
    }
    function stop() {
      closed = true;
      query.current = null;
      worker.terminate();
      pending.forEach(resolve => resolve(null));
      pending.clear();
    }
    worker.onerror = () => { stop(); setStatus(unavailable); };
    worker.onmessage = ({ data }) => {
      if (closed) return;
      if (data.seq) {
        pending.get(data.seq)?.(data.hit);
        pending.delete(data.seq);
        return;
      }
      if (data.failed) return failed();
      current = data.ready;
      if (current) {
        query.current = pixels => new Promise(resolve => {
          const id = ++seq;
          const timer = window.setTimeout(() => { pending.delete(id); resolve(null); }, 1200);
          pending.set(id, hit => { clearTimeout(timer); resolve(hit); });
          worker.postMessage({ pixels, seq: id }, [pixels.buffer]);
        });
        setStatus(ready());
      }
      if (data.installed) busy = false;
      else void refresh();
    };
    worker.postMessage({ scope });
    const timer = window.setInterval(refresh, 3600000);
    window.addEventListener("online", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", refresh);
      stop();
    };
  }, [scope, enabled]);
  return { query, status };
}
