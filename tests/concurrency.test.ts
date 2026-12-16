import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/lib/db/client";
import { migrateDb } from "@/lib/db/migrate";
import { events } from "@/lib/db/schema";
import { ingest, upsertEvents } from "@/lib/ingest";
import { addToSelection, removeFromSelection, setEditorialNote, setHidden } from "@/lib/admin";
import { fakeSource, nev } from "./helpers/events";

let dir: string;
let close: (() => void) | undefined;
afterEach(() => {
  close?.();
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows peut garder le fichier verrouillé un instant : dossier temporaire, sans gravité.
  }
});

test("une écriture admin pendant une récupération attend au lieu d'échouer (SQLITE_BUSY)", async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "agenda-"));
  const url = `file:${path.join(dir, "t.db").replace(/\\/g, "/")}`;
  const db = createDb(url);
  close = () => db.$client.close();
  await migrateDb(db);
  await upsertEvents(db, [nev("a")]);
  const [a] = await db.select().from(events);

  // Une transaction d'écriture longue, comme une récupération.
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  const ingesting = db.transaction(async (tx) => {
    await tx.update(events).set({ title: "En cours" }).where(eq(events.id, a.id));
    await held;
  });
  await new Promise((r) => setTimeout(r, 50));

  const hiding = setHidden(db, a.id, true);
  setTimeout(release, 300);
  await expect(hiding).resolves.toBeUndefined();
  await ingesting;
  const [after] = await db.select().from(events);
  expect(after.hidden).toBe(true);
}, 10_000);

test("note, retrait de sélection et journal de récupération attendent aussi", async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "agenda-"));
  const db = createDb(`file:${path.join(dir, "t.db").replace(/\\/g, "/")}`);
  close = () => db.$client.close();
  await migrateDb(db);
  await upsertEvents(db, [nev("a")]);
  const [a] = await db.select().from(events);
  await addToSelection(db, "2026-12-14", a.id);

  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  const ingesting = db.transaction(async (tx) => {
    await tx.update(events).set({ title: "En cours" }).where(eq(events.id, a.id));
    await held;
  });
  await new Promise((r) => setTimeout(r, 50));

  const writes = Promise.all([
    setEditorialNote(db, a.id, "Notre avis"),
    removeFromSelection(db, "2026-12-14", a.id),
    ingest(db, [fakeSource([])]),
  ]);
  setTimeout(release, 300);
  await expect(writes).resolves.toBeDefined();
  await ingesting;
}, 10_000);
