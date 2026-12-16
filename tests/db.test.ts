import { beforeEach, describe, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { testDb } from "./helpers/db";
import { events, eventDates, weekSelections } from "@/lib/db/schema";
import type { Db } from "@/lib/db/client";

const now = "2026-12-16T12:00:00.000Z";
const base = {
  source: "openagenda",
  sourceId: "1",
  title: "Concert",
  firstDate: now,
  lastDate: now,
  createdAt: now,
  updatedAt: now,
};

describe("schéma", () => {
  let db: Db;
  beforeEach(async () => {
    db = await testDb();
  });

  test("refuse deux événements avec la même source et le même sourceId", async () => {
    await db.insert(events).values(base);
    await expect(db.insert(events).values({ ...base, title: "Autre" })).rejects.toThrow();
    expect(await db.select().from(events)).toHaveLength(1);
  });

  test("supprimer un événement supprime ses dates et sélections", async () => {
    const [ev] = await db.insert(events).values(base).returning();
    await db.insert(eventDates).values({ eventId: ev.id, start: now, end: now });
    await db.insert(weekSelections).values({ weekStart: "2026-12-14", eventId: ev.id, position: 1 });
    await db.delete(events).where(eq(events.id, ev.id));
    expect(await db.select().from(eventDates)).toHaveLength(0);
    expect(await db.select().from(weekSelections)).toHaveLength(0);
  });

  test("hidden vaut false par défaut", async () => {
    const [ev] = await db.insert(events).values(base).returning();
    expect(ev.hidden).toBe(false);
    expect(ev.editorialNote).toBeNull();
  });
});
