import "./env";
import fs from "node:fs";
import path from "node:path";
import { createDb, DEFAULT_DATABASE_URL } from "../lib/db/client";
import { migrateDb } from "../lib/db/migrate";

/** Crée le dossier d'un fichier SQLite `file:…` s'il n'existe pas. */
export function ensureDbDir(url: string): void {
  if (!url.startsWith("file:") || url.includes(":memory:")) return;
  const dir = path.dirname(url.slice("file:".length));
  fs.mkdirSync(dir, { recursive: true });
}

async function main() {
  const url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  ensureDbDir(url);
  await migrateDb(createDb(url));
  console.log(`Base migrée : ${url}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
