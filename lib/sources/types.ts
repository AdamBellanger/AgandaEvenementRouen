export type EventDate = { start: string; end: string };

export type NormalizedEvent = {
  source: string;
  sourceId: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  imageCredit: string | null;
  venueName: string | null;
  address: string | null;
  city: string | null;
  category: string | null;
  priceText: string | null;
  url: string | null;
  /** ISO UTC, triées par début. */
  dates: EventDate[];
};

export type SourceAdapter = {
  name: string;
  fetchUpcoming(): Promise<NormalizedEvent[]>;
};
