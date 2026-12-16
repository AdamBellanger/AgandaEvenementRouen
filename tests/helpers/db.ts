import { createDb, type Db } from "@/lib/db/client";
import { migrateDb } from "@/lib/db/migrate";

/** Base SQLite en mémoire, migrée avec `drizzle/`. */
export async function testDb(): Promise<Db> {
  const db = createDb(":memory:");
  await migrateDb(db);
  return db;
}
