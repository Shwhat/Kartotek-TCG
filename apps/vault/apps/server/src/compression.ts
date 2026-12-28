// ---------- compressed answers: a large collection is about a tenth of its size on the way to a phone ----------
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import type { FastifyInstance } from "fastify";

const compress = promisify(gzip);
/** Smaller answers fit in a packet or two, so compressing them gains nothing. */
const SMALLEST = 4 * 1024;
/** Backups and other very large files are sent as they are. */
const LARGEST = 32 * 1024 * 1024;

/** Compresses JSON answers for whoever accepts it. Register it after hooks that change the text of an answer. */
export function registerCompression(app: FastifyInstance): void {
  app.addHook("onSend", async (request, reply, payload) => {
    if (typeof payload !== "string" || payload.length < SMALLEST || payload.length > LARGEST) return payload;
    if (reply.hasHeader("content-encoding") || !String(reply.getHeader("content-type") ?? "").includes("json")) return payload;
    const vary = reply.getHeader("vary");
    reply.header("vary", vary ? `${String(vary)}, Accept-Encoding` : "Accept-Encoding");
    if (!/\bgzip\b(?!\s*;\s*q=0(?:\.0*)?(?:\s|,|$))/i.test(String(request.headers["accept-encoding"] ?? ""))) return payload;
    // a low level: nearly as small, and several times faster
    const body = await compress(payload, { level: 4 });
    reply.header("content-encoding", "gzip");
    reply.removeHeader("content-length");
    return body;
  });
}
