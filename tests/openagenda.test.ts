import { describe, expect, test } from "vitest";
import fixture from "./fixtures/openagenda-events.json";
import { mapOpenAgendaEvent, openAgendaSource } from "@/lib/sources/openagenda";

const raws = fixture.events as Record<string, unknown>[];
const one = (over: Record<string, unknown> = {}) => ({
  uid: 42,
  title: { fr: "Concert" },
  timings: [{ begin: "2026-12-20T20:00:00+01:00", end: "2026-12-20T22:00:00+01:00" }],
  ...over,
});

describe("mapOpenAgendaEvent", () => {
  test("chaque événement de la fixture donne un événement normalisé", () => {
    for (const raw of raws) {
      const ev = mapOpenAgendaEvent(raw);
      expect(ev).not.toBeNull();
      expect(ev!.source).toBe("openagenda");
      expect(ev!.sourceId).toBe(String(raw.uid));
      expect(ev!.title.length).toBeGreaterThan(0);
      expect(ev!.dates.length).toBeGreaterThanOrEqual(1);
    }
  });

  test("un événement à plusieurs dates garde toutes ses dates, triées, en UTC", () => {
    const raw = raws.find((r) => (r.timings as unknown[]).length > 10)!;
    const ev = mapOpenAgendaEvent(raw)!;
    expect(ev.dates).toHaveLength((raw.timings as unknown[]).length);
    const starts = ev.dates.map((d) => d.start);
    expect([...starts].sort()).toEqual(starts);
    expect(starts[0]).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.000Z$/);
  });

  test("dates non triées à la source → triées", () => {
    const ev = mapOpenAgendaEvent(
      one({
        timings: [
          { begin: "2026-12-22T20:00:00+01:00", end: "2026-12-22T22:00:00+01:00" },
          { begin: "2026-12-20T20:00:00+01:00", end: "2026-12-20T22:00:00+01:00" },
        ],
      }),
    )!;
    expect(ev.dates).toEqual([
      { start: "2026-12-20T19:00:00.000Z", end: "2026-12-20T21:00:00.000Z" },
      { start: "2026-12-22T19:00:00.000Z", end: "2026-12-22T21:00:00.000Z" },
    ]);
  });

  test("titre en anglais seul → pris tel quel", () => {
    expect(mapOpenAgendaEvent(one({ title: { en: "X" } }))!.title).toBe("X");
  });

  test("sans timings → null", () => {
    expect(mapOpenAgendaEvent(one({ timings: [] }))).toBeNull();
    expect(mapOpenAgendaEvent(one({ timings: undefined }))).toBeNull();
  });

  test("sans titre → null", () => {
    expect(mapOpenAgendaEvent(one({ title: {} }))).toBeNull();
  });

  test("champs : image, crédit, lieu, catégorie, prix, lien", () => {
    const ev = mapOpenAgendaEvent(
      one({
        longDescription: { fr: "Entrée&nbsp;libre &amp; **gratuite**" },
        description: { fr: "Court" },
        image: {
          base: "https://img.openagenda.com/main/",
          filename: "abc.base.image.jpg",
          variants: [{ type: "full", filename: "abc.full.image.jpg" }],
        },
        imageCredits: "Claire Lebreton",
        location: { name: "Le 106", address: "Quai Jean de Béthencourt, Rouen", city: "Rouen" },
        "categorie-devenement": 5,
        conditions: { fr: "12 €" },
        registration: [
          { type: "phone", value: "02 00 00 00 00" },
          { type: "link", value: "https://billetterie.example/x" },
        ],
        canonicalUrl: "https://openagenda.com/x/events/42",
      }),
    )!;
    expect(ev).toMatchObject({
      description: "Entrée\u00a0libre & **gratuite**",
      imageUrl: "https://img.openagenda.com/main/abc.full.image.jpg",
      imageCredit: "Claire Lebreton",
      venueName: "Le 106",
      address: "Quai Jean de Béthencourt, Rouen",
      city: "Rouen",
      category: "Musique",
      priceText: "12 €",
      url: "https://billetterie.example/x",
    });
  });

  test("sans lien d'inscription → lien OpenAgenda ; champs absents → null", () => {
    const ev = mapOpenAgendaEvent(one({ canonicalUrl: "https://openagenda.com/x/events/42", conditions: {} }))!;
    expect(ev.url).toBe("https://openagenda.com/x/events/42");
    expect(ev).toMatchObject({ imageUrl: null, priceText: null, category: null, city: null, description: null });
  });

  test("événement annulé (status 6) → titre préfixé", () => {
    expect(mapOpenAgendaEvent(one({ status: 6 }))!.title).toBe("Annulé : Concert");
  });
});

function page(events: unknown[], after: string[] | null) {
  return new Response(JSON.stringify({ total: 3, events, after, success: true }), { status: 200 });
}

describe("openAgendaSource", () => {
  test("suit la pagination et renvoie la somme des pages", async () => {
    const urls: string[] = [];
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (!url.includes("after")) return page([one({ uid: 1 }), one({ uid: 2 })], ["0", "abc"]);
      if (url.includes("after%5B%5D=abc")) return page([one({ uid: 3 })], ["0", "def"]);
      return page([], null);
    }) as typeof fetch;
    const src = openAgendaSource({ key: "k", agendaUid: "11362982", fetchImpl });
    const evs = await src.fetchUpcoming();
    expect(evs.map((e) => e.sourceId)).toEqual(["1", "2", "3"]);
    expect(urls[0]).toContain("/v2/agendas/11362982/events");
    expect(urls[0]).not.toContain("k&");
  });

  test("envoie la clé en en-tête, jamais dans l'URL", async () => {
    let seen: Headers | undefined;
    let url = "";
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      url = String(input);
      seen = new Headers(init?.headers);
      return page([], null);
    }) as typeof fetch;
    await openAgendaSource({ key: "secret-key", agendaUid: "1", fetchImpl }).fetchUpcoming();
    expect(seen?.get("key")).toBe("secret-key");
    expect(url).not.toContain("secret-key");
  });

  test("ignore les événements inexploitables", async () => {
    const fetchImpl = (async () => page([one({ uid: 1 }), one({ uid: 2, timings: [] })], null)) as typeof fetch;
    const evs = await openAgendaSource({ key: "k", agendaUid: "1", fetchImpl }).fetchUpcoming();
    expect(evs).toHaveLength(1);
  });

  test("une réponse 500 rejette avec le code HTTP", async () => {
    const fetchImpl = (async () => new Response("boom", { status: 500 })) as typeof fetch;
    await expect(openAgendaSource({ key: "k", agendaUid: "1", fetchImpl }).fetchUpcoming()).rejects.toThrow(/500/);
  });
});
