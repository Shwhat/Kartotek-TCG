// ---------- sign-in: accounts, sessions, rate limits and the request guard ----------
import { createHash, pbkdf2Sync, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

// PBKDF2-HMAC-SHA256 with the iteration count recommended by OWASP. The count is stored per user so it can be raised later.
export const DEFAULT_ITERATIONS = 600_000;
export const SESSION_DAYS = 30;
export const COOKIE_NAME = "mana_vault_session";
export const GUARD_HEADER = "x-mana-vault";

export type User = { id: number; name: string };
export type Account = User & { admin: boolean; mustChange: boolean };

export function initializeAuthTables(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      salt TEXT NOT NULL,
      hash TEXT NOT NULL,
      iterations INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_key TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS user_prefs (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      prefs TEXT NOT NULL
    );
  `);
  // 0.12.0: admins, disabled accounts, temporary passwords that must be changed, last sign-in
  const columns = new Set(database.prepare("PRAGMA table_info(users)").all().map((column) => String(column.name)));
  if (!columns.has("is_admin")) database.exec("ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0");
  if (!columns.has("disabled")) database.exec("ALTER TABLE users ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0");
  if (!columns.has("must_change")) database.exec("ALTER TABLE users ADD COLUMN must_change INTEGER NOT NULL DEFAULT 0");
  if (!columns.has("last_sign_in_at")) database.exec("ALTER TABLE users ADD COLUMN last_sign_in_at TEXT");
  // Stable public identifiers for fresh Kartotek accounts; numeric IDs remain internal to Vault.
  if (!columns.has("public_id")) database.exec("ALTER TABLE users ADD COLUMN public_id TEXT");
  const setPublic = database.prepare("UPDATE users SET public_id = ? WHERE id = ? AND public_id IS NULL");
  for (const row of database.prepare("SELECT id FROM users WHERE public_id IS NULL").all()) setPublic.run(randomUUID(), Number(row.id));
  database.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_public_id ON users(public_id)");
  // Never silently promote a member because an administrator is absent.
}

function derive(password: string, salt: Buffer, iterations: number): Buffer {
  return pbkdf2Sync(password, salt, iterations, 32, "sha256");
}

// The sessions table stores a hash of each token, so a copy of the data folder does not hold usable session tokens.
export function tokenKey(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/;
export const validName = (name: string) => NAME_PATTERN.test(name);
export const validPassword = (password: string, minimum = 8) => password.length >= minimum && password.length <= 200;

export class AuthStore {
  constructor(private readonly database: DatabaseSync, private readonly iterations = DEFAULT_ITERATIONS) {
    initializeAuthTables(database);
  }

  userCount(): number {
    return Number(this.database.prepare("SELECT COUNT(*) AS count FROM users").get()?.count ?? 0);
  }

  addUser(name: string, password: string): User | null {
    if (this.database.prepare("SELECT 1 FROM users WHERE name = ?").get(name)) return null;
    const salt = randomBytes(16);
    const hash = derive(password, salt, this.iterations);
    // First-account determination and insertion are atomic.
    const result = this.database.prepare("INSERT INTO users (name, salt, hash, iterations, is_admin, public_id) SELECT ?, ?, ?, ?, CASE WHEN EXISTS (SELECT 1 FROM users) THEN 0 ELSE 1 END, ? WHERE true ON CONFLICT(name) DO NOTHING")
      .run(name, salt.toString("hex"), hash.toString("hex"), this.iterations, randomUUID());
    return result.changes ? { id: Number(result.lastInsertRowid), name } : null;
  }

  checkPassword(name: string, password: string): User | null {
    const row = this.database.prepare("SELECT id, name, salt, hash, iterations FROM users WHERE name = ?").get(name);
    // a missing user still costs one derivation, so response times do not reveal which names exist
    const salt = Buffer.from(typeof row?.salt === "string" ? row.salt : "00".repeat(16), "hex");
    const expected = Buffer.from(typeof row?.hash === "string" ? row.hash : "00".repeat(32), "hex");
    const iterations = typeof row?.iterations === "number" ? row.iterations : this.iterations;
    const actual = derive(password, salt, iterations);
    if (!row || actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    return { id: Number(row.id), name: String(row.name) };
  }

  /** True when the account is turned off by an admin. */
  disabled(userId: number): boolean {
    return Number(this.database.prepare("SELECT disabled FROM users WHERE id = ?").get(userId)?.disabled ?? 0) === 1;
  }

  /** Sets a password; `temporary` makes the person choose a new one after signing in. */
  setPassword(userId: number, password: string, temporary = false): void {
    const salt = randomBytes(16);
    const hash = derive(password, salt, this.iterations);
    this.database.prepare("UPDATE users SET salt = ?, hash = ?, iterations = ?, must_change = ? WHERE id = ?")
      .run(salt.toString("hex"), hash.toString("hex"), this.iterations, temporary ? 1 : 0, userId);
    this.database.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
  }

  newSession(userId: number, days = SESSION_DAYS): string {
    const token = randomBytes(32).toString("hex");
    const expires = Date.now() + days * 86_400_000;
    this.database.prepare("UPDATE users SET last_sign_in_at = CURRENT_TIMESTAMP WHERE id = ?").run(userId);
    this.database.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now());
    this.database.prepare("INSERT INTO sessions (token_key, user_id, expires_at) VALUES (?, ?, ?)")
      .run(tokenKey(token), userId, expires);
    return token;
  }

  session(token: string): User | null {
    const row = this.database.prepare(
      `SELECT u.id, u.name, u.disabled, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_key = ?`,
    ).get(tokenKey(token));
    if (!row || Number(row.expires_at) <= Date.now() || Number(row.disabled) === 1) return null;
    return { id: Number(row.id), name: String(row.name) };
  }

  endSession(token: string): void {
    this.database.prepare("DELETE FROM sessions WHERE token_key = ?").run(tokenKey(token));
  }

  prefs(userId: number): unknown {
    const row = this.database.prepare("SELECT prefs FROM user_prefs WHERE user_id = ?").get(userId);
    if (typeof row?.prefs !== "string") return {};
    try {
      return JSON.parse(row.prefs);
    } catch {
      return {};
    }
  }

  savePrefs(userId: number, prefs: unknown): void {
    this.database.prepare(
      "INSERT INTO user_prefs (user_id, prefs) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET prefs = excluded.prefs",
    ).run(userId, JSON.stringify(prefs));
  }
}

// Limiter slows down password guessing: after `max` failures for a key, further tries wait until the window passes.
export class Limiter {
  private readonly hits = new Map<string, number[]>();
  constructor(public max: number, private readonly windowMs: number) {}

  private prune(key: string, now: number): number[] {
    const kept = (this.hits.get(key) ?? []).filter((time) => now - time <= this.windowMs);
    if (kept.length) this.hits.set(key, kept);
    else this.hits.delete(key);
    return kept;
  }

  blocked(key: string): boolean {
    const now = Date.now();
    if (this.hits.size >= 10000 && !this.hits.has(key)) {
      for (const existing of this.hits.keys()) this.prune(existing, now);
      if (this.hits.size >= 10000) return true;
    }
    return this.prune(key, now).length >= this.max;
  }

  hit(key: string): void {
    const now = Date.now();
    if (!this.hits.has(key) && this.hits.size >= 10000) return;
    const hits = this.prune(key, now);
    if (hits.length < this.max) this.hits.set(key, [...hits, now]);
  }

  reset(key: string): void {
    this.hits.delete(key);
  }
}

export function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  let token: string | null = null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index <= 0 || part.slice(0, index).trim() !== name) continue;
    if (token !== null) return null;
    try { token = decodeURIComponent(part.slice(index + 1).trim()); } catch { return null; }
    if (!/^[a-f0-9]{64}$/.test(token)) return null;
  }
  return token;
}

export function sessionCookie(token: string, maxAgeSeconds: number, secure: boolean): string {
  return [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}
