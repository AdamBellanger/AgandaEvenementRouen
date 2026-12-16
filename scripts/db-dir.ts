import fs from "node:fs";
import path from "node:path";

/** Crée le dossier d'un fichier SQLite `file:…` s'il n'existe pas. */
export function ensureDbDir(url: string): void {
  if (!url.startsWith("file:") || url.includes(":memory:")) return;
  fs.mkdirSync(path.dirname(url.slice("file:".length)), { recursive: true });
}
