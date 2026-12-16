import { integer, primaryKey, sqliteTable, text, uniqueIndex, index } from "drizzle-orm/sqlite-core";

export const events = sqliteTable(
  "events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    source: text("source").notNull(),
    sourceId: text("source_id").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    imageUrl: text("image_url"),
    imageCredit: text("image_credit"),
    venueName: text("venue_name"),
    address: text("address"),
    city: text("city"),
    category: text("category"),
    priceText: text("price_text"),
    url: text("url"),
    firstDate: text("first_date").notNull(),
    lastDate: text("last_date").notNull(),
    hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
    editorialNote: text("editorial_note"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("events_source_source_id").on(t.source, t.sourceId),
    index("events_last_date").on(t.lastDate),
  ],
);

export const eventDates = sqliteTable(
  "event_dates",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    eventId: integer("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    start: text("start").notNull(),
    end: text("end").notNull(),
  },
  (t) => [index("event_dates_event_id").on(t.eventId)],
);

export const weekSelections = sqliteTable(
  "week_selections",
  {
    weekStart: text("week_start").notNull(),
    eventId: integer("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
  },
  (t) => [primaryKey({ columns: [t.weekStart, t.eventId] })],
);

export const ingestRuns = sqliteTable("ingest_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  startedAt: text("started_at").notNull(),
  finishedAt: text("finished_at").notNull(),
  ok: integer("ok", { mode: "boolean" }).notNull(),
  inserted: integer("inserted").notNull(),
  updated: integer("updated").notNull(),
  error: text("error"),
});

export type EventRow = typeof events.$inferSelect;
