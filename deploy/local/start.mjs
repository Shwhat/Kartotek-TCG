import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

process.umask(0o077);
const path = process.env.DATABASE_PATH;
const code = "/data/first-admin-code";
let setup = true;
if (existsSync(path)) {
  const db = new DatabaseSync(path, {readOnly:true});
  try {
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='users'").get()) {
      setup = !db.prepare("SELECT 1 FROM users LIMIT 1").get();
    }
  } finally { db.close(); }
}
if (setup) {
  if (!existsSync(code)) writeFileSync(code, randomBytes(24).toString("hex").toUpperCase(), {mode:0o600, flag:"wx"});
  process.env.KARTOTEK_BOOTSTRAP_TOKEN = readFileSync(code, "utf8");
} else {
  delete process.env.KARTOTEK_BOOTSTRAP_TOKEN;
}
await import("./apps/server/dist/index.js");
