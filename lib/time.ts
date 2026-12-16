export const TIME_ZONE = "Europe/Paris";

const parisParts = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
});

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Date du jour à Paris : `{ year, month, day, weekday }` (weekday 0 = lundi). */
export function parisDate(now: Date) {
  const p = Object.fromEntries(parisParts.formatToParts(now).map((x) => [x.type, x.value]));
  return { year: Number(p.year), month: Number(p.month), day: Number(p.day), weekday: WEEKDAYS.indexOf(p.weekday) };
}

/** Lundi de la semaine (lundi → dimanche, heure de Paris), au format `YYYY-MM-DD`. */
export function weekStart(now: Date): string {
  const { year, month, day, weekday } = parisDate(now);
  const monday = new Date(Date.UTC(year, month - 1, day - weekday));
  return monday.toISOString().slice(0, 10);
}
