import type { DatabaseSync } from "node:sqlite";
import { parseHostedIdentity, type HostedIdentity, type UserId } from "../../../../../packages/shared-contracts/dist/index.js";

/** Server-only principal; never construct it from request body or a user header. */
export type Principal = Readonly<{ accountId: number; identity: HostedIdentity; mustChange: boolean }>;
export function resolvePrincipal(database: DatabaseSync, accountId: number, authentication: "session" | "device"): Principal | null {
  const row = database.prepare("SELECT id, public_id, name, is_admin, disabled, must_change FROM users WHERE id = ?").get(accountId);
  if (!row || Number(row.disabled) !== 0 || typeof row.public_id !== "string") return null;
  return Object.freeze({ accountId: Number(row.id), identity: Object.freeze(parseHostedIdentity({
    userId: row.public_id, displayName: row.name, role: Number(row.is_admin) === 1 ? "admin" : "member", authentication,
  })), mustChange: Number(row.must_change) === 1 });
}

export type ResourceAction = "read" | "export" | "write" | "delete" | "share";
export type ResourceGrant = Readonly<{ userId: UserId; role: "viewer" | "editor" }>;
/** Resource metadata and grants MUST be obtained from the authoritative repository for the exact resource. */
export type ResourcePolicy = Readonly<{ ownerId: UserId | null; scope: "private" | "shared" | "standard"; grants: readonly ResourceGrant[] }>;
export function canAccessResource(principal: Principal | null, resource: ResourcePolicy | null, action: ResourceAction): boolean {
  if (!principal || principal.mustChange || !resource) return false;
  if (resource.scope === "standard") return action === "read" || action === "export";
  if (resource.scope !== "private" && resource.scope !== "shared") return false;
  if (!resource.ownerId) return false;
  if (resource.ownerId === principal.identity.userId) return ["read", "export", "write", "delete", "share"].includes(action);
  if (resource.scope !== "shared") return false;
  const grant = resource.grants.find(g => g.userId === principal.identity.userId);
  return !!grant && ((grant.role === "viewer" && (action === "read" || action === "export")) ||
    (grant.role === "editor" && (action === "read" || action === "export" || action === "write")));
}
