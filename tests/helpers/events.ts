import type { NormalizedEvent, SourceAdapter } from "@/lib/sources/types";

export function nev(sourceId: string, over: Partial<NormalizedEvent> = {}): NormalizedEvent {
  return {
    source: "test",
    sourceId,
    title: `Événement ${sourceId}`,
    description: null,
    imageUrl: null,
    imageCredit: null,
    venueName: null,
    address: null,
    city: "Rouen",
    category: null,
    priceText: null,
    url: null,
    dates: [{ start: "2026-12-20T19:00:00.000Z", end: "2026-12-20T21:00:00.000Z" }],
    ...over,
  };
}

export function fakeSource(events: NormalizedEvent[] | (() => Promise<NormalizedEvent[]>), name = "test"): SourceAdapter {
  return {
    name,
    fetchUpcoming: typeof events === "function" ? events : async () => events,
  };
}
