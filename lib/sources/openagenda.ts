import type { EventDate, NormalizedEvent, SourceAdapter } from "./types";

const API = "https://api.openagenda.com/v2";
const PAGE_SIZE = 100;
const TIMEOUT_MS = 30_000;
const MAX_PAGES = 100;

/** Libellés du champ `categorie-devenement` de l'agenda de la Métropole (voir docs/openagenda.md). */
export const OPENAGENDA_CATEGORIES: Record<number, string> = {
  1: "Balades - Découverte - Visite",
  2: "Conférence - Rencontre - Débat",
  3: "Exposition",
  4: "Fête - Salon - Marché",
  5: "Musique",
  6: "Projection - Cinéma",
  7: "Spectacle",
  8: "Sport",
  9: "Stage - Atelier - Jeu",
  10: "Jeune public",
  11: "Concertation publique",
};

const CANCELLED = 6;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

function str(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t : null;
}

/** Texte multilingue OpenAgenda : `fr`, sinon la première langue non vide. */
function i18n(v: unknown): string | null {
  if (typeof v === "string") return str(v);
  if (!isObj(v)) return null;
  return str(v.fr) ?? Object.values(v).map(str).find((s) => s !== null) ?? null;
}

const ENTITIES: Record<string, string> = { nbsp: "\u00a0", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'" };
function decodeEntities(s: string): string {
  return s.replace(/&(nbsp|amp|lt|gt|quot|#39|apos);/g, (_, e: string) => ENTITIES[e]);
}

function toIso(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function mapDates(timings: unknown): EventDate[] {
  if (!Array.isArray(timings)) return [];
  const dates: EventDate[] = [];
  for (const t of timings) {
    if (!isObj(t)) continue;
    const start = toIso(t.begin);
    const end = toIso(t.end) ?? start;
    if (start && end) dates.push({ start, end });
  }
  return dates.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}

function imageUrl(image: unknown): string | null {
  if (!isObj(image)) return null;
  const base = str(image.base) ?? "";
  const variants = Array.isArray(image.variants) ? image.variants.filter(isObj) : [];
  const full = variants.find((v) => v.type === "full");
  const file = str(full?.filename) ?? str(image.filename);
  return file ? base + file : null;
}

function registrationLink(registration: unknown): string | null {
  if (!Array.isArray(registration)) return null;
  const link = registration.find((r) => isObj(r) && r.type === "link" && str(r.value));
  return link ? str((link as Obj).value) : null;
}

export function mapOpenAgendaEvent(raw: unknown): NormalizedEvent | null {
  if (!isObj(raw) || raw.uid === undefined || raw.uid === null) return null;
  const baseTitle = i18n(raw.title);
  const dates = mapDates(raw.timings);
  if (!baseTitle || dates.length === 0) return null;

  const location = isObj(raw.location) ? raw.location : {};
  const description = i18n(raw.longDescription) ?? i18n(raw.description);
  const cat = raw["categorie-devenement"];
  const catId = Array.isArray(cat) ? cat[0] : cat;

  return {
    source: "openagenda",
    sourceId: String(raw.uid),
    title: raw.status === CANCELLED ? `Annulé : ${baseTitle}` : baseTitle,
    description: description ? decodeEntities(description) : null,
    imageUrl: imageUrl(raw.image),
    imageCredit: str(raw.imageCredits),
    venueName: str(location.name),
    address: str(location.address),
    city: str(location.city),
    category: typeof catId === "number" ? (OPENAGENDA_CATEGORIES[catId] ?? null) : null,
    priceText: i18n(raw.conditions),
    url: registrationLink(raw.registration) ?? str(raw.canonicalUrl),
    dates,
  };
}

export function openAgendaSource(opts: {
  key: string;
  agendaUid: string;
  fetchImpl?: typeof fetch;
}): SourceAdapter {
  const fetchImpl = opts.fetchImpl ?? fetch;
  return {
    name: "openagenda",
    async fetchUpcoming() {
      const out: NormalizedEvent[] = [];
      let after: string[] | null = null;
      for (let page = 0; page < MAX_PAGES; page++) {
        const url = new URL(`${API}/agendas/${encodeURIComponent(opts.agendaUid)}/events`);
        url.searchParams.set("detailed", "1");
        url.searchParams.set("size", String(PAGE_SIZE));
        url.searchParams.append("relative[]", "current");
        url.searchParams.append("relative[]", "upcoming");
        for (const a of after ?? []) url.searchParams.append("after[]", a);

        const res = await fetchImpl(url.toString(), {
          headers: { key: opts.key },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) throw new Error(`OpenAgenda : réponse HTTP ${res.status}`);
        const body = (await res.json()) as { events?: unknown[]; after?: unknown };
        const events = Array.isArray(body.events) ? body.events : [];
        for (const raw of events) {
          const ev = mapOpenAgendaEvent(raw);
          if (ev) out.push(ev);
        }
        if (events.length === 0 || !Array.isArray(body.after)) return out;
        after = body.after.map(String);
      }
      throw new Error(`OpenAgenda : pagination interrompue après ${MAX_PAGES} pages`);
    },
  };
}
