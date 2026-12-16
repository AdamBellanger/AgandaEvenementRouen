import { beforeEach, describe, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { testDb } from "./helpers/db";
import { fakeSource, nev } from "./helpers/events";
import { events, weekSelections } from "@/lib/db/schema";
import type { Db } from "@/lib/db/client";
import { ingest, upsertEvents } from "@/lib/ingest";
import {
  addToSelection,
  lastIngestRun,
  listAdminEvents,
  moveInSelection,
  removeFromSelection,
  setEditorialNote,
  setHidden,
} from "@/lib/admin";

const now = new Date("2026-12-16T12:00:00.000Z");
const WEEK = "2026-12-14";
let db: Db;
let ids: Record<string, number>;

beforeEach(async () => {
  db = await testDb();
  const lot = Array.from({ length: 12 }, (_, i) => nev(`e${i}`, { title: `Titre ${i}` }));
  await upsertEvents(db, lot);
  ids = Object.fromEntries((await db.select().from(events)).map((e) => [e.sourceId, e.id]));
});

const weekIds = async (week = WEEK) =>
  (await db.select().from(weekSelections).where(eq(weekSelections.weekStart, week)))
    .sort((a, b) => a.position - b.position)
    .map((r) => r.eventId);

describe("sélection", () => {
  test("ajout en fin de liste, 11e ajout → erreur", async () => {
    for (let i = 0; i < 10; i++) await addToSelection(db, WEEK, ids[`e${i}`]);
    expect(await weekIds()).toHaveLength(10);
    await expect(addToSelection(db, WEEK, ids.e10)).rejects.toThrow("La sélection est pleine (10 maximum)");
  });

  test("ajouter deux fois le même événement ne le duplique pas", async () => {
    await addToSelection(db, WEEK, ids.e0);
    await addToSelection(db, WEEK, ids.e0);
    expect(await weekIds()).toEqual([ids.e0]);
  });

  test("monter, descendre, retirer", async () => {
    for (const k of ["e0", "e1", "e2"]) await addToSelection(db, WEEK, ids[k]);
    await moveInSelection(db, WEEK, ids.e2, "up");
    expect(await weekIds()).toEqual([ids.e0, ids.e2, ids.e1]);
    await moveInSelection(db, WEEK, ids.e0, "down");
    expect(await weekIds()).toEqual([ids.e2, ids.e0, ids.e1]);
    await moveInSelection(db, WEEK, ids.e2, "up"); // déjà en tête : rien
    expect(await weekIds()).toEqual([ids.e2, ids.e0, ids.e1]);
    await removeFromSelection(db, WEEK, ids.e0);
    expect(await weekIds()).toEqual([ids.e2, ids.e1]);
  });
});

describe("masquage", () => {
  test("masquer un événement sélectionné le retire de la sélection courante et future, pas du passé", async () => {
    await addToSelection(db, "2026-12-07", ids.e0);
    await addToSelection(db, WEEK, ids.e0);
    await addToSelection(db, "2026-12-21", ids.e0);
    await setHidden(db, ids.e0, true, now);
    const [ev] = await db.select().from(events).where(eq(events.id, ids.e0));
    expect(ev.hidden).toBe(true);
    expect(await weekIds()).toEqual([]);
    expect(await weekIds("2026-12-21")).toEqual([]);
    expect(await weekIds("2026-12-07")).toEqual([ids.e0]);
  });

  test("réafficher", async () => {
    await setHidden(db, ids.e0, true, now);
    await setHidden(db, ids.e0, false, now);
    const [ev] = await db.select().from(events).where(eq(events.id, ids.e0));
    expect(ev.hidden).toBe(false);
  });
});

describe("note éditoriale", () => {
  const note = async () => (await db.select().from(events).where(eq(events.id, ids.e0)))[0].editorialNote;

  test("coupée à 280 caractères", async () => {
    await setEditorialNote(db, ids.e0, "a".repeat(300));
    expect(await note()).toHaveLength(280);
  });

  test("vide ou blanche → null", async () => {
    await setEditorialNote(db, ids.e0, "Bien");
    await setEditorialNote(db, ids.e0, "   ");
    expect(await note()).toBeNull();
    await setEditorialNote(db, ids.e0, null);
    expect(await note()).toBeNull();
  });

  test("une récupération après setEditorialNote conserve la note", async () => {
    await setEditorialNote(db, ids.e0, "Notre avis : à voir");
    await ingest(db, [fakeSource([nev("e0", { title: "Changé" })])]);
    expect(await note()).toBe("Notre avis : à voir");
  });
});

describe("liste admin et journal", () => {
  test("recherche par titre et filtre masqués", async () => {
    await setHidden(db, ids.e3, true, now);
    expect((await listAdminEvents(db, { now, q: "titre 1" })).map((e) => e.sourceId).sort()).toEqual(["e1", "e10", "e11"]);
    expect((await listAdminEvents(db, { now, hiddenOnly: true })).map((e) => e.sourceId)).toEqual(["e3"]);
    expect(await listAdminEvents(db, { now })).toHaveLength(12);
  });

  test("lastIngestRun renvoie la dernière récupération", async () => {
    expect(await lastIngestRun(db)).toBeNull();
    await ingest(db, [fakeSource([nev("x")])]);
    await ingest(db, [fakeSource(async () => { throw new Error("HTTP 500"); })]);
    const run = await lastIngestRun(db);
    expect(run?.ok).toBe(false);
    expect(run?.error).toContain("500");
  });
});

test("la recherche traite % et _ comme du texte", async () => {
  await upsertEvents(db, [nev("pct", { title: "100% rock" })]);
  expect((await listAdminEvents(db, { now, q: "100%" })).map((e) => e.sourceId)).toEqual(["pct"]);
  expect(await listAdminEvents(db, { now, q: "_" })).toHaveLength(0);
});
