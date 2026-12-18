import type { FastifyInstance } from "fastify";

// Kartotek has no release channel yet. Never fetch a legacy package or serve
// a cached APK from another product, even when the version strings coincide.
export function registerAppUpdateRoutes(app: FastifyInstance, version: string) {
  app.get("/api/app/latest", async () => ({ version, apk: null, url: null }));
  app.get("/api/app/apk", async (_request, reply) => {
    return reply.code(404).send({ error: "No Kartotek TCG Android release is available." });
  });
}
