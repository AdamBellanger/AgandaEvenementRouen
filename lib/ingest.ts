import { and, eq } from "drizzle-orm";
import type { Db } from "./db/client";
import { eventDates, events, ingestRuns } from "./db/schema";
import { openAgendaSource } from "./sources/openagenda";
import type { NormalizedEvent, SourceAdapter } from "./sources/types";

export type IngestResult = { ok: boolean; inserted: number; updated: number; errors: string[] };

const DATE_CHUNK = 500;

/**
 * Insère ou met à jour les événements par (source, sourceId), en une transaction.
 * Ne touche jamais `hidden` ni `editorialNote`, ne supprime aucun événement.
 */
export async function upsertEvents(
  db: Db,
  batch: NormalizedEvent[],
  now: Date = new Date(),
): Promise<{ inserted: number; updated: number }> {
  const stamp = now.toISOString();
  let inserted = 0;
  let updated = 0;

  await db.transaction(async (tx) => {
    for (const ev of batch) {
      if (ev.dates.length === 0) continue;
      const firstDate = ev.dates.reduce((m, d) => (d.start < m ? d.start : m), ev.dates[0].start);
      const lastDate = ev.dates.reduce((m, d) => (d.end > m ? d.end : m), ev.dates[0].end);
      const fields = {
        title: ev.title,
        description: ev.description,
        imageUrl: ev.imageUrl,
        imageCredit: ev.imageCredit,
        venueName: ev.venueName,
        address: ev.address,
        city: ev.city,
        category: ev.category,
        priceText: ev.priceText,
        url: ev.url,
        firstDate,
        lastDate,
        updatedAt: stamp,
      };

      const [existing] = await tx
        .select({ id: events.id })
        .from(events)
        .where(and(eq(events.source, ev.source), eq(events.sourceId, ev.sourceId)));

      let eventId: number;
      if (existing) {
        eventId = existing.id;
        await tx.update(events).set(fields).where(eq(events.id, eventId));
        await tx.delete(eventDates).where(eq(eventDates.eventId, eventId));
        updated++;
      } else {
        const [row] = await tx
          .insert(events)
          .values({ ...fields, source: ev.source, sourceId: ev.sourceId, createdAt: stamp })
          .returning({ id: events.id });
        eventId = row.id;
        inserted++;
      }

      for (let i = 0; i < ev.dates.length; i += DATE_CHUNK) {
        await tx.insert(eventDates).values(
          ev.dates.slice(i, i + DATE_CHUNK).map((d) => ({ eventId, start: d.start, end: d.end })),
        );
      }
    }
  });

  return { inserted, updated };
}

/** Lance chaque source ; une source en échec n'empêche pas les autres. Journalise dans `ingest_runs`. */
export async function ingest(db: Db, sources: SourceAdapter[]): Promise<IngestResult> {
  const startedAt = new Date().toISOString();
  const result: IngestResult = { ok: true, inserted: 0, updated: 0, errors: [] };

  for (const source of sources) {
    try {
      const batch = await source.fetchUpcoming();
      const r = await upsertEvents(db, batch);
      result.inserted += r.inserted;
      result.updated += r.updated;
    } catch (e) {
      result.ok = false;
      result.errors.push(`${source.name} : ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  await db.transaction(async (tx) => {
    await tx.insert(ingestRuns).values({
      startedAt,
      finishedAt: new Date().toISOString(),
      ok: result.ok,
      inserted: result.inserted,
      updated: result.updated,
      error: result.errors.length ? result.errors.join("\n") : null,
    });
  });
  return result;
}

/** Sources configurées par l'environnement. */
export function defaultSources(env: Record<string, string | undefined> = process.env): SourceAdapter[] {
  const key = env.OPENAGENDA_KEY;
  const agendaUid = env.OPENAGENDA_AGENDA_UID;
  if (!key) throw new Error("OPENAGENDA_KEY manquant dans .env");
  if (!agendaUid) throw new Error("OPENAGENDA_AGENDA_UID manquant dans .env");
  return [openAgendaSource({ key, agendaUid })];
}

