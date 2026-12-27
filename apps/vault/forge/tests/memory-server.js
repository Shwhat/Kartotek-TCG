// A stand-in for the Forge part of the Kartotek server that keeps projects in the page's memory.
// Plain browser script: pass memoryServer() to Forge.createHostedHost.
function memoryServer() {
  const designs = new Map();
  return async (path, { method, body }) => {
    const id = decodeURIComponent(new URL(path, location.origin).pathname.split('/designs/')[1] ?? '');
    const current = designs.get(id);
    if (id && !current) return Response.json({}, { status: 404 });
    if (method === 'GET') return Response.json(current);
    const { design, expectedRevision } = JSON.parse(body);
    if (current && current.revision !== expectedRevision) return Response.json({}, { status: 409 });
    const saved = { ...design, id: id || crypto.randomUUID(), revision: crypto.randomUUID(), updatedAt: new Date().toISOString() };
    designs.set(saved.id, saved);
    return Response.json(saved);
  };
}
