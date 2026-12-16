import { and, asc, desc, eq, gte, sql, type SQL } from "drizzle-orm";
import type { Db } from "./db/client";
import { events, ingestRuns, weekSelections } from "./db/schema";
import { weekStart } from "./time";

export const SELECTION_MAX = 10;
export const NOTE_MAX = 280;

/** Masque ou réaffiche. Masquer retire l'événement des sélections de la semaine en cours et des suivantes. */
export async function setHidden(db: Db, eventId: number, hidden: boolean, now: Date = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(events).set({ hidden }).where(eq(events.id, eventId));
    if (hidden) {
      await tx
        .delete(weekSelections)
        .where(and(eq(weekSelections.eventId, eventId), gte(weekSelections.weekStart, weekStart(now))));
    }
  });
}

export async function addToSelection(db: Db, week: string, eventId: number): Promise<void> {
  await db.transaction(async (tx) => {
    const rows = await tx.select().from(weekSelections).where(eq(weekSelections.weekStart, week));
    if (rows.some((r) => r.eventId === eventId)) return;
    if (rows.length >= SELECTION_MAX) throw new Error(`La sélection est pleine (${SELECTION_MAX} maximum)`);
    const position = Math.max(0, ...rows.map((r) => r.position)) + 1;
    await tx.insert(weekSelections).values({ weekStart: week, eventId, position });
  });
}

export async function removeFromSelection(db: Db, week: string, eventId: number): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .delete(weekSelections)
      .where(and(eq(weekSelections.weekStart, week), eq(weekSelections.eventId, eventId)));
  });
}

/** Échange la position avec le voisin du dessus ou du dessous. */
export async function moveInSelection(db: Db, week: string, eventId: number, direction: "up" | "down"): Promise<void> {
  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(weekSelections)
      .where(eq(weekSelections.weekStart, week))
      .orderBy(asc(weekSelections.position));
    const i = rows.findIndex((r) => r.eventId === eventId);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i === -1 || j < 0 || j >= rows.length) return;
    const [a, b] = [rows[i], rows[j]];
    const at = (id: number) => and(eq(weekSelections.weekStart, week), eq(weekSelections.eventId, id));
    await tx.update(weekSelections).set({ position: b.position }).where(at(a.eventId));
    await tx.update(weekSelections).set({ position: a.position }).where(at(b.eventId));
  });
}

/** Note éditoriale : coupée à 280 caractères, vide → null. Jamais écrasée par la récupération. */
export async function setEditorialNote(db: Db, eventId: number, note: string | null): Promise<void> {
  const trimmed = note?.trim() ?? "";
  const value = trimmed ? Array.from(trimmed).slice(0, NOTE_MAX).join("") : null;
  await db.transaction(async (tx) => {
    await tx.update(events).set({ editorialNote: value }).where(eq(events.id, eventId));
  });
}

export async function lastIngestRun(db: Db) {
  const [run] = await db.select().from(ingestRuns).orderBy(desc(ingestRuns.id)).limit(1);
  return run ?? null;
}

/** Événements à venir pour l'admin, masqués compris. */
export async function listAdminEvents(db: Db, opts: { now: Date; q?: string; hiddenOnly?: boolean; limit?: number }) {
  const now = opts.now.toISOString();
  const where: SQL[] = [gte(events.lastDate, now)];
  if (opts.q?.trim()) where.push(sql`${events.title} like ${`%${opts.q.trim().replace(/[%_\\]/g, "\\$&")}%`} escape '\\'`);
  if (opts.hiddenOnly) where.push(eq(events.hidden, true));
  const nextStart = sql<string>`(select min(d.start) from event_dates d where d.event_id = "events"."id" and d.end >= ${now})`;
  const q = db
    .select({
      id: events.id,
      sourceId: events.sourceId,
      title: events.title,
      city: events.city,
      venueName: events.venueName,
      category: events.category,
      imageUrl: events.imageUrl,
      hidden: events.hidden,
      editorialNote: events.editorialNote,
      lastDate: events.lastDate,
      nextStart,
    })
    .from(events)
    .where(and(...where))
    .orderBy(asc(nextStart), asc(events.id));
  return opts.limit ? q.limit(opts.limit) : q;
}

export type AdminEvent = Awaited<ReturnType<typeof listAdminEvents>>[number];

