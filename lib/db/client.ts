import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/** Attente sur une base verrouillée par un AUTRE processus (ex. `npm run ingest` planifié). */
const BUSY_TIMEOUT_MS = 10_000;

/**
 * Base Drizzle sur libsql. libsql active `foreign_keys` sur chaque connexion, ce qui fait
 * fonctionner les suppressions en cascade.
 *
 * Le driver SQLite est synchrone : dans un même processus, une écriture qui attend un verrou
 * bloquerait la boucle d'événements et la transaction qui le tient ne finirait jamais. Les
 * transactions de cette base passent donc l'une après l'autre (file d'attente asynchrone).
 * Règle : toute écriture passe par `db.transaction`.
 */
export function createDb(url: string) {
  const db = drizzle(createClient({ url, timeout: BUSY_TIMEOUT_MS }), { schema });
  const transaction = db.transaction.bind(db);
  let queue: Promise<unknown> = Promise.resolve();
  db.transaction = ((...args: Parameters<typeof transaction>) => {
    const run = queue.then(() => transaction(...args));
    queue = run.catch(() => undefined);
    return run;
  }) as typeof db.transaction;
  return db;
}

export type Db = ReturnType<typeof createDb>;

export const DEFAULT_DATABASE_URL = "file:data/agenda.db";

let defaultDb: Db | undefined;

/** Base par défaut (`DATABASE_URL`), créée à la première utilisation. */
export function getDb(): Db {
  defaultDb ??= createDb(process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL);
  return defaultDb;
}
