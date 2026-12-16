import { beforeEach, describe, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { testDb } from "./helpers/db";
import { fakeSource, nev } from "./helpers/events";
import { events, eventDates, ingestRuns } from "@/lib/db/schema";
import type { Db } from "@/lib/db/client";
import { defaultSources, ingest, upsertEvents } from "@/lib/ingest";

let db: Db;
beforeEach(async () => {
  db = await testDb();
});

const byId = async (sourceId: string) => (await db.select().from(events).where(eq(events.sourceId, sourceId)))[0];

describe("upsertEvents", () => {
  test("relancer deux fois le même lot ne crée pas de doublon", async () => {
    const lot = [nev("a"), nev("b")];
    expect(await upsertEvents(db, lot)).toEqual({ inserted: 2, updated: 0 });
    expect(await upsertEvents(db, lot)).toEqual({ inserted: 0, updated: 2 });
    expect(await db.select().from(events)).toHaveLength(2);
    expect(await db.select().from(eventDates)).toHaveLength(2);
  });

  test("ne touche jamais hidden ni editorialNote", async () => {
    await upsertEvents(db, [nev("a")]);
    await db.update(events).set({ hidden: true, editorialNote: "Notre avis : génial" }).where(eq(events.sourceId, "a"));
    await upsertEvents(db, [nev("a", { title: "Nouveau titre" })]);
    const ev = await byId("a");
    expect(ev.title).toBe("Nouveau titre");
    expect(ev.hidden).toBe(true);
    expect(ev.editorialNote).toBe("Notre avis : génial");
  });

  test("dates modifiées à la source → anciennes dates remplacées, first/lastDate recalculées", async () => {
    await upsertEvents(db, [nev("a")]);
    const dates = [
      { start: "2027-01-10T19:00:00.000Z", end: "2027-01-10T21:00:00.000Z" },
      { start: "2027-01-12T19:00:00.000Z", end: "2027-01-12T23:00:00.000Z" },
    ];
    await upsertEvents(db, [nev("a", { dates })]);
    const ev = await byId("a");
    const rows = await db.select().from(eventDates).where(eq(eventDates.eventId, ev.id));
    expect(rows.map((r) => ({ start: r.start, end: r.end }))).toEqual(dates);
    expect(ev.firstDate).toBe("2027-01-10T19:00:00.000Z");
    expect(ev.lastDate).toBe("2027-01-12T23:00:00.000Z");
  });

  test("lastDate = la fin la plus tardive, même si ce n'est pas la dernière date de début", async () => {
    const dates = [
      { start: "2026-12-01T09:00:00.000Z", end: "2027-03-31T18:00:00.000Z" },
      { start: "2026-12-05T09:00:00.000Z", end: "2026-12-05T18:00:00.000Z" },
    ];
    await upsertEvents(db, [nev("a", { dates })]);
    expect((await byId("a")).lastDate).toBe("2027-03-31T18:00:00.000Z");
  });

  test("un événement absent du 2e lot reste en base", async () => {
    await upsertEvents(db, [nev("a"), nev("b")]);
    await upsertEvents(db, [nev("a")]);
    expect(await byId("b")).toBeDefined();
  });
});

describe("ingest", () => {
  test("une source qui rejette → ok: false, base intacte, ligne ingest_runs en échec", async () => {
    await upsertEvents(db, [nev("a")]);
    const broken = fakeSource(async () => {
      throw new Error("OpenAgenda : réponse HTTP 500");
    }, "openagenda");
    const res = await ingest(db, [broken]);
    expect(res.ok).toBe(false);
    expect(res.errors.join()).toContain("500");
    expect(await db.select().from(events)).toHaveLength(1);
    expect((await byId("a")).title).toBe("Événement a");
    const runs = await db.select().from(ingestRuns);
    expect(runs).toHaveLength(1);
    expect(runs[0].ok).toBe(false);
    expect(runs[0].error).toContain("500");
  });

  test("une source en panne n'empêche pas les autres", async () => {
    const broken = fakeSource(async () => {
      throw new Error("timeout");
    }, "panne");
    const res = await ingest(db, [broken, fakeSource([nev("x"), nev("y")])]);
    expect(res).toMatchObject({ ok: false, inserted: 2, updated: 0 });
    expect(await db.select().from(events)).toHaveLength(2);
  });

  test("succès → ok: true et une ligne ingest_runs", async () => {
    const res = await ingest(db, [fakeSource([nev("x")])]);
    expect(res).toEqual({ ok: true, inserted: 1, updated: 0, errors: [] });
    const [run] = await db.select().from(ingestRuns);
    expect(run).toMatchObject({ ok: true, inserted: 1, updated: 0, error: null });
  });
});

describe("defaultSources", () => {
  test("erreur claire si la clé ou l'UID manque", () => {
    expect(() => defaultSources({})).toThrow(/OPENAGENDA_KEY/);
    expect(() => defaultSources({ OPENAGENDA_KEY: "k" })).toThrow(/OPENAGENDA_AGENDA_UID/);
    expect(defaultSources({ OPENAGENDA_KEY: "k", OPENAGENDA_AGENDA_UID: "1" })).toHaveLength(1);
  });
});
