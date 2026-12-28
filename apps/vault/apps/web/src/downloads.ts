// ---------- what the server downloads and updates in the background, as shown to admins ----------
import { bytes } from "./bytes";

type Update = { id: string; label: string; automatic: boolean };
export type RunningUpdate = Update & { step: string; done: number | null; total: number | null };
export type PictureStatus = {
  running: boolean; paused: boolean; size: PictureSize | null; done: number; total: number; failed: number; stoppedForSpace: boolean;
  waitingFor: "update" | "browsing" | null; lastError: string | null;
};
export type Downloads = { running: RunningUpdate | null; waiting: Update[]; pictures: PictureStatus | null };
export type PictureSize = "small" | "normal" | "large" | "png" | "art_crop" | "border_crop";

/** What a running update is doing and how far it is, such as "Downloading card data, 120 MB of 400 MB". */
export function updateProgress({ step, done, total }: RunningUpdate): string {
  if (!step) return "Starting";
  if (done === null) return step;
  // a saving step counts how much of the downloaded file is read, which means more as a percentage
  if (!step.startsWith("Downloading")) return total ? `${step}, ${Math.min(100, Math.floor((done / total) * 100))}%` : step;
  return `${step}, ${bytes(done)}${total ? ` of ${bytes(total)}` : ""}`;
}

/** Whether there are pictures left to download, now or after a pause. After a restart a paused download has not counted them yet. */
export const picturesLeft = (pictures: PictureStatus | null): pictures is PictureStatus =>
  !!pictures && (pictures.running || (pictures.paused && (pictures.total === 0 || pictures.done < pictures.total)));

/** The one line for the status bar, or null when nothing is going on. */
export function downloadsLine({ running, waiting, pictures }: Downloads): string | null {
  const left = picturesLeft(pictures);
  const others = waiting.length + (running && left && !pictures.paused ? 1 : 0);
  if (running) return `${running.label}: ${updateProgress(running)}${others ? ` (${others} waiting)` : ""}`;
  if (!left) return null;
  const count = pictures.total ? `: ${pictures.done.toLocaleString()} of ${pictures.total.toLocaleString()}` : "";
  return `${pictures.paused ? "Picture downloads paused" : "Downloading pictures"}${count}`;
}
