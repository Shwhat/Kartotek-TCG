/** Bounded SSE reader for Android; credentials are sent in headers only. */
export async function readDeviceEvents(url: string, token: string, signal: AbortSignal, emit: (kind: string, data: string) => void): Promise<void> {
  const response = await fetch(url, {headers: {Authorization: "Bearer " + token, Accept: "text/event-stream"}, credentials: "omit", redirect: "error", cache: "no-store", signal});
  if (!response.ok || !response.body || !response.headers.get("content-type")?.startsWith("text/event-stream")) throw new Error("Event stream unavailable");
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let buffer = "", kind = "", data: string[] = [], size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done || signal.aborted) return;
      buffer += decoder.decode(chunk.value, {stream:true});
      let newline: number;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).replace(/\r$/, "");
        buffer = buffer.slice(newline + 1);
        size += line.length + 1;
        if (size > 262144) throw new Error("Event stream message too large");
        if (!line) { if (data.length) emit(kind || "message", data.join("\n")); kind = ""; data = []; size = 0; }
        else if (line.startsWith("event:")) kind = line.slice(6).trim();
        else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      }
      if (buffer.length + size > 262144) throw new Error("Event stream message too large");
    }
  } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
}
