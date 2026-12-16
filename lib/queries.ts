import { and, asc, eq, getTableColumns, gte, sql, type SQL } from "drizzle-orm";
import type { Db } from "./db/client";
import { events, weekSelections } from "./db/schema";
import { weekStart } from "./time";
import type { EventDate } from "./sources/types";

export type EventListItem = Omit<typeof events.$inferSelect, "hidden"> & {
  nextDate: EventDate;
  dateCount: number;
};

export type SelectionItem = EventListItem & { auto: boolean };

export const SELECTION_MIN = 5;

const { hidden: _hidden, ...publicColumns } = getTableColumns(events);
void _hidden;

export async function listUpcoming(
  db: Db,
  opts: { now: Date; from?: Date; to?: Date; category?: string; city?: string },
): Promise<EventListItem[]> {
  const now = opts.now.toISOString();
  const where: SQL[] = [eq(events.hidden, false), gte(events.lastDate, now)];
  if (opts.category) where.push(eq(events.category, opts.category));
  if (opts.city) where.push(eq(events.city, opts.city));
  if (opts.from || opts.to) {
    const from = (opts.from ?? opts.now).toISOString();
    const to = opts.to?.toISOString() ?? "9999";
    where.push(
      sql`exists (select 1 from event_dates d where d.event_id = "events"."id" and d.end >= ${from} and d.start <= ${to})`,
    );
  }

  const nextStart = sql<string>`(select min(d.start) from event_dates d where d.event_id = "events"."id" and d.end >= ${now})`;
  const rows = await db
    .select({
      ...publicColumns,
      nextStart,
      nextEnd: sql<string>`(select d.end from event_dates d where d.event_id = "events"."id" and d.end >= ${now} order by d.start, d.end limit 1)`,
      dateCount: sql<number>`(select count(*) from event_dates d where d.event_id = "events"."id")`,
    })
    .from(events)
    .where(and(...where))
    .orderBy(asc(nextStart), asc(events.id));

  return rows
    .filter((r) => r.nextStart !== null)
    .map(({ nextStart: start, nextEnd: end, ...rest }) => ({ ...rest, nextDate: { start, end } }));
}

/**
 * Sélection de la semaine en cours : les choix encore à venir et non masqués, dans l'ordre,
 * complétés jusqu'à 5 par des événements à venir avec image (catégories nouvelles d'abord).
 */
export async function getWeekSelection(db: Db, now: Date): Promise<SelectionItem[]> {
  const upcoming = await listUpcoming(db, { now });
  const byId = new Map(upcoming.map((e) => [e.id, e]));

  const picks = await db
    .select({ eventId: weekSelections.eventId })
    .from(weekSelections)
    .where(eq(weekSelections.weekStart, weekStart(now)))
    .orderBy(asc(weekSelections.position));

  const selection: SelectionItem[] = [];
  for (const p of picks) {
    const ev = byId.get(p.eventId);
    if (ev) selection.push({ ...ev, auto: false });
  }

  const taken = new Set(selection.map((e) => e.id));
  const categories = new Set(selection.map((e) => e.category));
  const candidates = upcoming.filter((e) => e.imageUrl && !taken.has(e.id));
  while (selection.length < SELECTION_MIN && candidates.length > 0) {
    let i = candidates.findIndex((e) => e.category !== null && !categories.has(e.category));
    if (i === -1) i = 0;
    const [ev] = candidates.splice(i, 1);
    selection.push({ ...ev, auto: true });
    categories.add(ev.category);
  }
  return selection;
}

async function distinctUpcoming(db: Db, column: typeof events.city | typeof events.category, now: Date) {
  const rows = await db
    .selectDistinct({ value: column })
    .from(events)
    .where(and(eq(events.hidden, false), gte(events.lastDate, now.toISOString())));
  return rows.map((r) => r.value).filter((v): v is string => !!v);
}

const collator = new Intl.Collator("fr");

export async function listCategories(db: Db, now: Date = new Date()): Promise<string[]> {
  return (await distinctUpcoming(db, events.category, now)).sort(collator.compare);
}

/** Communes des événements à venir, Rouen en premier. */
export async function listCities(db: Db, now: Date = new Date()): Promise<string[]> {
  return (await distinctUpcoming(db, events.city, now)).sort((a, b) =>
    a === "Rouen" ? -1 : b === "Rouen" ? 1 : collator.compare(a, b),
  );
}
