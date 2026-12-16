import "./env";
import { createDb, DEFAULT_DATABASE_URL } from "../lib/db/client";
import { migrateDb } from "../lib/db/migrate";
import { defaultSources, ingest } from "../lib/ingest";
import { ensureDbDir } from "./db-dir";

async function main() {
  const url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  ensureDbDir(url);
  const db = createDb(url);
  await migrateDb(db);
  const res = await ingest(db, defaultSources());
  console.log(`Récupération ${res.ok ? "réussie" : "en échec"} : ${res.inserted} insérés, ${res.updated} mis à jour`);
  for (const e of res.errors) console.error(`  ${e}`);
  process.exit(res.ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
