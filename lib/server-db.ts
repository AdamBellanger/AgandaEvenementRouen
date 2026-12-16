import "server-only";
import { getDb, type Db } from "./db/client";
import { migrateDb } from "./db/migrate";

let ready: Promise<Db> | undefined;

/** Base par défaut, migrée une fois par processus. */
export function getReadyDb(): Promise<Db> {
  ready ??= migrateDb(getDb())
    .then(getDb)
    .catch((e) => {
      ready = undefined;
      throw e;
    });
  return ready;
}
