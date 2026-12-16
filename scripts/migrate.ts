import "./env";
import { createDb, DEFAULT_DATABASE_URL } from "../lib/db/client";
import { migrateDb } from "../lib/db/migrate";
import { ensureDbDir } from "./db-dir";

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
