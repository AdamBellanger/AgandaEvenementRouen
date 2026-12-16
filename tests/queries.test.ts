import { beforeEach, describe, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { testDb } from "./helpers/db";
import { nev } from "./helpers/events";
import { events, weekSelections } from "@/lib/db/schema";
import type { Db } from "@/lib/db/client";
import { upsertEvents } from "@/lib/ingest";
import { getWeekSelection, listCategories, listCities, listUpcoming } from "@/lib/queries";

const now = new Date("2026-12-16T12:00:00.000Z"); // mercredi, semaine du 2026-12-14
const WEEK = "2026-12-14";
let db: Db;

beforeEach(async () => {
  db = await testDb();
});

const day = (d: string, h = "19") => ({ start: `${d}T${h}:00:00.000Z`, end: `${d}T${h}:59:00.000Z` });
const idOf = async (sourceId: string) => (await db.select().from(events).where(eq(events.sourceId, sourceId)))[0].id;
const select = async (...sourceIds: string[]) => {
  let position = 1;
  for (const s of sourceIds) await db.insert(weekSelections).values({ weekStart: WEEK, eventId: await idOf(s), position: position++ });
};

describe("listUpcoming", () => {
  test("un événement masqué est absent", async () => {
    await upsertEvents(db, [nev("a"), nev("b")]);
    await db.update(events).set({ hidden: true }).where(eq(events.sourceId, "a"));
    expect((await listUpcoming(db, { now })).map((e) => e.sourceId)).toEqual(["b"]);
  });

  test("un événement terminé hier est absent", async () => {
    await upsertEvents(db, [nev("old", { dates: [day("2026-12-15")] }), nev("b")]);
    expect((await listUpcoming(db, { now })).map((e) => e.sourceId)).toEqual(["b"]);
  });

  test("une expo du 1/12 au 31/03 sort une fois pour un filtre sur cette semaine", async () => {
    const expo = nev("expo", { dates: [{ start: "2026-12-01T09:00:00.000Z", end: "2027-03-31T17:00:00.000Z" }] });
    await upsertEvents(db, [expo, nev("later", { dates: [day("2027-01-20")] })]);
    const res = await listUpcoming(db, {
      now,
      from: new Date("2026-12-13T23:00:00.000Z"),
      to: new Date("2026-12-20T22:59:59.999Z"),
    });
    expect(res.map((e) => e.sourceId)).toEqual(["expo"]);
    expect(res[0].dateCount).toBe(1);
  });

  test("spectacle à 3 dates dont une passée → nextDate = la 2e, dateCount = 3", async () => {
    await upsertEvents(db, [nev("s", { dates: [day("2026-12-15"), day("2026-12-18"), day("2026-12-19")] })]);
    const [s] = await listUpcoming(db, { now });
    expect(s.nextDate).toEqual(day("2026-12-18"));
    expect(s.dateCount).toBe(3);
  });

  test("tri par prochaine date", async () => {
    await upsertEvents(db, [nev("c", { dates: [day("2026-12-30")] }), nev("a", { dates: [day("2026-12-17")] }), nev("b", { dates: [day("2026-12-15"), day("2026-12-20")] })]);
    expect((await listUpcoming(db, { now })).map((e) => e.sourceId)).toEqual(["a", "b", "c"]);
  });

  test("filtres ville et catégorie", async () => {
    await upsertEvents(db, [
      nev("r", { city: "Rouen", category: "Musique" }),
      nev("e", { city: "Elbeuf", category: "Musique" }),
      nev("r2", { city: "Rouen", category: "Spectacle" }),
    ]);
    expect((await listUpcoming(db, { now, city: "Rouen" })).map((e) => e.sourceId).sort()).toEqual(["r", "r2"]);
    expect((await listUpcoming(db, { now, city: "Rouen", category: "Musique" })).map((e) => e.sourceId)).toEqual(["r"]);
  });

  test("hidden n'est pas exposé", async () => {
    await upsertEvents(db, [nev("a")]);
    const [a] = await listUpcoming(db, { now });
    expect(a).not.toHaveProperty("hidden");
  });
});

describe("getWeekSelection", () => {
  const img = (id: string, category: string, d: string, over = {}) =>
    nev(id, { imageUrl: `https://img/${id}.jpg`, category, dates: [day(d)], ...over });

  async function pool() {
    await upsertEvents(db, [
      img("m1", "Musique", "2026-12-17"),
      img("m2", "Musique", "2026-12-18"),
      img("m3", "Musique", "2026-12-19"),
      img("s1", "Spectacle", "2026-12-20"),
      img("e1", "Exposition", "2026-12-21"),
      img("x1", "Sport", "2026-12-22"),
      nev("noimg", { category: "Cinéma", dates: [day("2026-12-17")] }),
    ]);
  }

  test("2 choisis → 2 choisis + 3 auto avec image, catégories variées d'abord", async () => {
    await pool();
    await select("x1", "m2");
    const sel = await getWeekSelection(db, now);
    expect(sel.map((e) => [e.sourceId, e.auto])).toEqual([
      ["x1", false],
      ["m2", false],
      ["s1", true],
      ["e1", true],
      ["m1", true],
    ]);
    expect(sel.every((e) => e.imageUrl)).toBe(true);
  });

  test("un choix dont la date est passée disparaît et le complément en ajoute un autre", async () => {
    await pool();
    await upsertEvents(db, [img("past", "Spectacle", "2026-12-15")]);
    await select("past", "x1");
    const sel = await getWeekSelection(db, now);
    expect(sel).toHaveLength(5);
    expect(sel.map((e) => e.sourceId)).not.toContain("past");
    expect(sel.filter((e) => !e.auto).map((e) => e.sourceId)).toEqual(["x1"]);
  });

  test("7 choisis → 7, aucun auto, dans l'ordre", async () => {
    await pool();
    await select("m1", "m2", "m3", "s1", "e1", "x1", "noimg");
    const sel = await getWeekSelection(db, now);
    expect(sel.map((e) => e.sourceId)).toEqual(["m1", "m2", "m3", "s1", "e1", "x1", "noimg"]);
    expect(sel.some((e) => e.auto)).toBe(false);
  });

  test("un choix masqué n'apparaît pas", async () => {
    await pool();
    await select("m1", "s1");
    await db.update(events).set({ hidden: true }).where(eq(events.sourceId, "s1"));
    const sel = await getWeekSelection(db, now);
    expect(sel.map((e) => e.sourceId)).not.toContain("s1");
    expect(sel).toHaveLength(5);
  });

  test("les choix d'une autre semaine sont ignorés", async () => {
    await pool();
    await db.insert(weekSelections).values({ weekStart: "2026-12-07", eventId: await idOf("x1"), position: 1 });
    const sel = await getWeekSelection(db, now);
    expect(sel.every((e) => e.auto)).toBe(true);
  });

  test("base vide → sélection vide", async () => {
    expect(await getWeekSelection(db, now)).toEqual([]);
  });
});

describe("listes de filtres", () => {
  test("villes distinctes, Rouen en premier ; catégories distinctes", async () => {
    await upsertEvents(db, [
      nev("a", { city: "Elbeuf", category: "Musique" }),
      nev("b", { city: "Rouen", category: "Spectacle" }),
      nev("c", { city: "Darnétal", category: "Musique" }),
      nev("d", { city: "Bihorel", category: "Sport", dates: [day("2026-12-01")] }),
    ]);
    expect(await listCities(db, now)).toEqual(["Rouen", "Darnétal", "Elbeuf"]);
    expect(await listCategories(db, now)).toEqual(["Musique", "Spectacle"]);
  });
});
