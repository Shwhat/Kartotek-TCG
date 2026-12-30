// ---------- pictures in the Wiki: a picture file shown on its page, and a picture opened large ----------
import { useEffect, useState } from "react";
import { fetchFile } from "../api";
import { OfflineError } from "../android/errors";
import { type DocumentInfo, documentUrl } from "../notes-state";
import { customDialog } from "./Dialog";

const KINDS: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", svg: "image/svg+xml", bmp: "image/bmp" };
const kindOf = (document: DocumentInfo) => KINDS[/\.([a-z]+)$/i.exec(document.name)?.[1]?.toLowerCase() ?? ""];
/** Whether an uploaded file is a picture a browser can show. */
export const isPicture = (document: DocumentInfo | null | undefined) => !!document && !!kindOf(document);

/** Opens a picture large, in a window over the page. */
export function showPicture(src: string, name: string) {
  customDialog(name || "Picture", () => <img className="bigpic" src={src} alt={name} />, 1200);
}

export function PictureView({ id, document }: { id: string; document: DocumentInfo }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const type = kindOf(document);
  useEffect(() => {
    let live = true;
    let url: string | null = null;
    void (async () => {
      const response = await fetchFile(documentUrl(id));
      if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "The picture could not be loaded.");
      const bytes = await response.arrayBuffer();
      if (!live) return;
      // shown only as an img, where nothing inside an SVG file can run
      url = URL.createObjectURL(new Blob([bytes], { type }));
      setSrc(url);
    })().catch((reason: unknown) => {
      if (live) setFailed(reason instanceof OfflineError ? "Documents need a connection to the server." : reason instanceof Error ? reason.message : "The picture could not be loaded.");
    });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [id, type]);
  if (failed) return <p className="note pad">{failed}</p>;
  if (!src) return <p className="note pad">Loading the picture</p>;
  return <img className="docpic" src={src} alt={document.name} title="Click to see it larger" onClick={() => showPicture(src, document.name)} onError={() => setFailed("This picture could not be shown. Download it to try another program.")} />;
}
