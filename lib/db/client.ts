import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/**
 * Base Drizzle sur libsql. libsql active `foreign_keys` sur chaque connexion,
 * ce qui fait fonctionner les suppressions en cascade.
 */
export function createDb(url: string) {
  const client = createClient({ url });
  return drizzle(client, { schema });
}

export type Db = ReturnType<typeof createDb>;

export const DEFAULT_DATABASE_URL = "file:data/agenda.db";

let defaultDb: Db | undefined;

/** Base par défaut (`DATABASE_URL`), créée à la première utilisation. */
export function getDb(): Db {
  defaultDb ??= createDb(process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL);
  return defaultDb;
}
